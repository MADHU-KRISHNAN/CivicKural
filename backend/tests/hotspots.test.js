const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Report = require('../src/models/Report');
const User = require('../src/models/User');
const Notification = require('../src/models/Notification');
const HotspotCluster = require('../src/models/HotspotCluster');
const HotspotService = require('../src/services/hotspotService');
const reportRoutes = require('../src/routes/reports');
const errorHandler = require('../src/middleware/error');

describe('DBSCAN Spatial Hotspot Analysis & Proactive Supervisor Alerts', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      Report.deleteMany({}),
      User.deleteMany({}),
      Notification.deleteMany({}),
      HotspotCluster.deleteMany({}),
    ]);
  });

  test('detects spatial clusters across severities, filters noise, dedupes weekly supervisor alerts, and anonymizes citizen view', async () => {
    const citizen = await User.create({
      name: 'Citizen Seed',
      email: 'citizen_hs@civickural.in',
      password: 'Password123!',
      role: 'citizen',
    });

    const supSanitation = await User.create({
      name: 'Sanitation Supervisor',
      email: 'sup_hs@civickural.gov.in',
      password: 'Password123!',
      role: 'staff',
      department: 'sanitation',
      staffTier: 2,
    });

    const now = Date.now();
    const daysAgo = (d) => new Date(now - d * 24 * 3600 * 1000);

    // 5 dense sanitation reports (< 100m apart) with 2 SLA breaches => CRITICAL hotspot
    const docs = [
      {
        title: 'Sewage overflow 1',
        description: 'Overflowing drain near market street.',
        category: 'SANITATION_HYGIENE',
        tier2: 'Sanitation Board',
        priority: 'Critical',
        priorityScore: 88,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2341, 13.0418], address: 'Usman Rd, T. Nagar' },
        createdAt: daysAgo(2),
        sla: { isBreached: true, breachedAt: daysAgo(1), escalationLevel: 1 },
      },
      {
        title: 'Sewage overflow 2',
        description: 'Blocked drain junction.',
        category: 'SANITATION_HYGIENE',
        tier2: 'Sanitation Board',
        priority: 'Critical',
        priorityScore: 86,
        status: 'Assigned',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2344, 13.0421], address: 'Usman Rd, T. Nagar' },
        createdAt: daysAgo(2),
        sla: { isBreached: true, breachedAt: daysAgo(1), escalationLevel: 1 },
      },
      {
        title: 'Garbage spill 3',
        description: 'Overflowing bin near shop.',
        category: 'SANITATION_HYGIENE',
        tier2: 'Sanitation Board',
        priority: 'High',
        priorityScore: 82,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2338, 13.0415], address: 'Usman Rd, T. Nagar' },
        createdAt: daysAgo(1),
        sla: { isBreached: false },
      },
      {
        title: 'Waste heap 4',
        description: 'Rotting market waste.',
        category: 'SANITATION_HYGIENE',
        tier2: 'Sanitation Board',
        priority: 'High',
        priorityScore: 84,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2337, 13.0420], address: 'Anna Salai' },
        createdAt: daysAgo(1),
        sla: { isBreached: false },
      },
      {
        title: 'Clogged manhole 5',
        description: 'Greywater leak near school.',
        category: 'SANITATION_HYGIENE',
        tier2: 'Sanitation Board',
        priority: 'High',
        priorityScore: 85,
        status: 'In Progress',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2345, 13.0416], address: 'Usman Rd, T. Nagar' },
        createdAt: daysAgo(1),
        sla: { isBreached: false },
      },
      // 3 moderate streetlight reports (< 100m apart) => MODERATE hotspot (below alert threshold)
      {
        title: 'Light out 1',
        description: 'Streetlight pole 1 off.',
        category: 'SERVICE_DELIVERY',
        tier2: 'Electrical & Lighting Cell',
        priority: 'Medium',
        priorityScore: 45,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2565, 13.0067], address: 'LB Road, Adyar' },
        createdAt: daysAgo(1),
        sla: { isBreached: false },
      },
      {
        title: 'Light out 2',
        description: 'Streetlight pole 2 off.',
        category: 'SERVICE_DELIVERY',
        tier2: 'Electrical & Lighting Cell',
        priority: 'Medium',
        priorityScore: 47,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2568, 13.0070], address: 'LB Road, Adyar' },
        createdAt: daysAgo(1),
        sla: { isBreached: false },
      },
      {
        title: 'Light out 3',
        description: 'Streetlight pole 3 off.',
        category: 'SERVICE_DELIVERY',
        tier2: 'Electrical & Lighting Cell',
        priority: 'Medium',
        priorityScore: 44,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.2562, 13.0064], address: 'LB Road, Adyar' },
        createdAt: daysAgo(1),
        sla: { isBreached: false },
      },
      // Isolated outlier >5km away -> noise
      {
        title: 'Isolated outlier complaint',
        description: 'Single garbage bag far away.',
        category: 'SANITATION_HYGIENE',
        priority: 'Low',
        priorityScore: 30,
        status: 'Submitted',
        citizenId: citizen._id,
        location: { type: 'Point', coordinates: [80.1548, 13.1143], address: 'Ambattur' },
        createdAt: daysAgo(1),
      },
    ];

    await Report.insertMany(docs);

    const run1 = await HotspotService.refreshHotspots({ windowDays: 30, epsMeters: 150, minSamples: 3 });
    expect(run1.clusters).toHaveLength(2);
    expect(run1.clusters[0].severity).toBe('CRITICAL');
    expect(run1.clusters[0].reportCount).toBe(5);
    expect(run1.clusters[0].breachedCount).toBe(2);
    expect(run1.clusters[0].radiusMeters).toBeGreaterThanOrEqual(75);
    expect(run1.clusters[1].severity).toBe('MODERATE');
    expect(run1.clusters[1].reportCount).toBe(3);

    // Proactive HOTSPOT_ALERT dispatched to Sanitation supervisor for CRITICAL cluster only
    expect(run1.alertsCreated).toBe(1);
    const alerts1 = await Notification.find({ type: 'HOTSPOT_ALERT' });
    expect(alerts1).toHaveLength(1);
    expect(String(alerts1[0].recipientId)).toBe(String(supSanitation._id));

    // Repeated cron refresh within same week must NOT duplicate supervisor alert
    const run2 = await HotspotService.refreshHotspots({ windowDays: 30, epsMeters: 150, minSamples: 3 });
    expect(run2.alertsCreated).toBe(0);
    const alerts2 = await Notification.find({ type: 'HOTSPOT_ALERT' });
    expect(alerts2).toHaveLength(1);

    // Role-shaped API outputs
    const staffView = await HotspotService.getHotspots({ windowDays: 30, userRole: 'staff' });
    expect(staffView.clusters[0].reportIds).toHaveLength(5);

    const citizenView = await HotspotService.getHotspots({ windowDays: 30, userRole: 'citizen' });
    expect(citizenView.clusters[0].reportIds).toBeUndefined();
    expect(citizenView.clusters[0].centroid).toBeDefined();
    expect(citizenView.clusters[0].riskScore).toBeGreaterThanOrEqual(75);

    // HTTP route contract check (/api/reports/hotspots registered before /:id, RBAC on refresh)
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-hotspot-jwt-secret';
    const app = express();
    app.use(express.json());
    app.use('/api/reports', reportRoutes);
    app.use(errorHandler);

    const citizenToken = jwt.sign({ id: citizen._id }, process.env.JWT_SECRET);
    const supToken = jwt.sign({ id: supSanitation._id }, process.env.JWT_SECRET);

    const httpCitizenGet = await request(app)
      .get('/api/reports/hotspots?windowDays=30')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(httpCitizenGet.status).toBe(200);
    expect(httpCitizenGet.body.success).toBe(true);
    expect(httpCitizenGet.body.clusters).toHaveLength(2);
    expect(httpCitizenGet.body.clusters[0].reportIds).toBeUndefined();

    const httpStaffGet = await request(app)
      .get('/api/reports/hotspots?windowDays=30')
      .set('Authorization', `Bearer ${supToken}`);
    expect(httpStaffGet.status).toBe(200);
    expect(httpStaffGet.body.clusters[0].reportIds).toHaveLength(5);

    const httpCitizenRefresh = await request(app)
      .post('/api/reports/hotspots/refresh')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(httpCitizenRefresh.status).toBe(403);

    const httpStaffRefresh = await request(app)
      .post('/api/reports/hotspots/refresh')
      .set('Authorization', `Bearer ${supToken}`)
      .send({ windowDays: 30 });
    expect(httpStaffRefresh.status).toBe(200);
    expect(httpStaffRefresh.body.success).toBe(true);
    expect(httpStaffRefresh.body.clusters).toHaveLength(2);
  }, 25000);
});
