const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Report = require('../src/models/Report');
const User = require('../src/models/User');
const SlaEngineService = require('../src/services/slaEngineService');
const EscalationCronService = require('../src/services/escalationCron');
const ReportService = require('../src/services/ReportService');

describe('SLA Engine & Multi-Tier Escalation', () => {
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
    await Report.deleteMany({});
    await User.deleteMany({});
  });

  test('SlaEngineService.recalculateSla updates SLA on upvotes/priority and locks Resolved/Closed tickets', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const report = new Report({
      title: 'Broken street drain cover on 5th Ave',
      description: 'Open drain cover creating severe pedestrian danger near bus stop.',
      category: 'SANITATION_HYGIENE',
      priority: 'Medium',
      location: { type: 'Point', coordinates: [77.209, 28.6139], address: '5th Ave' },
      citizenId: new mongoose.Types.ObjectId(),
      trustScore: 0.7,
      upvotes: 2,
      createdAt,
      sla: {
        baseHours: 40,
        forecastedHours: 40,
        expectedResolutionDate: new Date(createdAt.getTime() + 40 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    });

    // Boost trust >= 80% and upvotes > 5 -> 40 * 0.85 * 0.90 = 30.6h
    report.trustScore = 0.85;
    report.upvotes = 6;
    const res1 = SlaEngineService.recalculateSla(report, {
      reason: 'Community Upvote',
      actorRole: 'system',
      actorName: 'SLA Engine',
    });

    expect(res1.updated).toBe(true);
    expect(report.sla.forecastedHours).toBe(30.6);
    expect(report.sla.expectedResolutionDate.getTime()).toBe(
      createdAt.getTime() + 30.6 * 3600 * 1000
    );
    expect(report.interactionHistory.some((h) => h.action === 'SLA Deadline Recalculated')).toBe(true);

    // Admin priority override -> Critical (x0.70) => 30.6 * 0.70 = 21.4h
    report.priority = 'Critical';
    const res2 = SlaEngineService.recalculateSla(report, {
      reason: 'Admin Override',
      actorRole: 'admin',
      actorName: 'Admin',
      applyPriorityModifier: true,
    });
    expect(res2.updated).toBe(true);
    expect(report.sla.forecastedHours).toBe(21.4);

    // Lock SLA once Resolved or Closed
    const lockedDate = new Date(report.sla.expectedResolutionDate);
    report.status = 'Resolved';
    report.upvotes = 50;
    const resLocked = SlaEngineService.recalculateSla(report, {
      reason: 'Post-Resolution Upvote',
    });
    expect(resLocked.updated).toBe(false);
    expect(report.sla.expectedResolutionDate.getTime()).toBe(lockedDate.getTime());

    report.status = 'Closed';
    const resClosed = SlaEngineService.recalculateSla(report, {
      reason: 'Post-Close Override',
    });
    expect(resClosed.updated).toBe(false);
    expect(report.sla.expectedResolutionDate.getTime()).toBe(lockedDate.getTime());
  });

  test('EscalationCronService escalates 0 -> 1 -> 2 with supervisor fallback and no duplicate history spam', async () => {
    const citizen = await User.create({
      name: 'Citizen Test',
      email: 'citizen_esc@example.com',
      password: 'password123',
      role: 'citizen',
    });

    const deptSupervisor = await User.create({
      name: 'Sanitation Supervisor',
      email: 'sup.san@civickural.gov.in',
      password: 'password123',
      role: 'staff',
      department: 'sanitation',
      staffTier: 2,
    });

    const adminUser = await User.create({
      name: 'City Admin',
      email: 'admin_esc@civickural.gov.in',
      password: 'password123',
      role: 'admin',
      department: 'general',
    });

    const t0 = new Date('2026-01-01T00:00:00.000Z');
    const overdueDate = new Date('2026-01-01T10:00:00.000Z');
    const futureDate = new Date('2026-01-05T10:00:00.000Z');

    // Overdue unassigned report (should resolve deptSupervisor via fallback)
    const overdueReport = await Report.create({
      title: 'Overflowing sewer line in Sector 9',
      description: 'Severe sewage overflow blocking main street for two days.',
      category: 'SANITATION_HYGIENE',
      tier2: 'Sanitation Board',
      priority: 'Medium',
      status: 'Submitted',
      location: { type: 'Point', coordinates: [77.209, 28.6139], address: 'Sector 9' },
      citizenId: citizen._id,
      createdAt: t0,
      sla: {
        baseHours: 10,
        forecastedHours: 10,
        expectedResolutionDate: overdueDate,
        isBreached: false,
        escalationLevel: 0,
      },
    });

    // Non-overdue report (must NOT be touched!)
    const activeReport = await Report.create({
      title: 'Future deadline pothole',
      description: 'Recent pothole reported near school intersection.',
      category: 'INFRASTRUCTURE_SAFETY',
      priority: 'Low',
      status: 'Submitted',
      location: { type: 'Point', coordinates: [77.21, 28.615], address: 'School Rd' },
      citizenId: citizen._id,
      createdAt: t0,
      sla: {
        baseHours: 96,
        forecastedHours: 96,
        expectedResolutionDate: futureDate,
        isBreached: false,
        escalationLevel: 0,
      },
    });

    // 1. First breach check at t = 11:00 -> Level 0 -> 1
    const tFirstBreach = new Date('2026-01-01T11:00:00.000Z');
    await EscalationCronService.checkForBreaches(tFirstBreach);

    const afterL1 = await Report.findById(overdueReport._id);
    const activeAfter = await Report.findById(activeReport._id);

    expect(activeAfter.sla.isBreached).toBe(false);
    expect(activeAfter.sla.escalationLevel).toBe(0);

    expect(afterL1.sla.isBreached).toBe(true);
    expect(afterL1.sla.escalationLevel).toBe(1);
    expect(afterL1.priority).toBe('Critical');
    expect(afterL1.supervisorId.toString()).toBe(deptSupervisor._id.toString());
    expect(afterL1.interactionHistory.filter((h) => h.action.includes('Level 1'))).toHaveLength(1);

    // 2. Cron re-run 10 minutes later (within 4h grace window) -> stays Level 1, no duplicate log
    await EscalationCronService.checkForBreaches(new Date('2026-01-01T11:10:00.000Z'));
    const withinGrace = await Report.findById(overdueReport._id);
    expect(withinGrace.sla.escalationLevel).toBe(1);
    expect(withinGrace.interactionHistory).toHaveLength(1);

    // 3. Cron run 5 hours after breachedAt -> advances Level 1 -> 2 (Admin)
    await EscalationCronService.checkForBreaches(new Date('2026-01-01T16:00:00.000Z'));
    const afterL2 = await Report.findById(overdueReport._id);
    expect(afterL2.sla.escalationLevel).toBe(2);
    expect(afterL2.priority).toBe('Critical');
    expect(afterL2.interactionHistory.filter((h) => h.action.includes('Level 2'))).toHaveLength(1);
    expect(afterL2.interactionHistory).toHaveLength(2);

    // 4. Subsequent cron run -> idempotent no-op
    await EscalationCronService.checkForBreaches(new Date('2026-01-01T17:00:00.000Z'));
    const afterRepeat = await Report.findById(overdueReport._id);
    expect(afterRepeat.sla.escalationLevel).toBe(2);
    expect(afterRepeat.interactionHistory).toHaveLength(2);
    expect(adminUser).toBeTruthy();
  });

  test('ReportService cluster merge recalculates SLA and boosts trustScore without crashing when Python ML is unavailable', async () => {
    const c1 = await User.create({
      name: 'Reporter One',
      email: 'rep1@example.com',
      password: 'password123',
      role: 'citizen',
    });
    const c2 = await User.create({
      name: 'Reporter Two',
      email: 'rep2@example.com',
      password: 'password123',
      role: 'citizen',
    });

    const primary = await Report.create({
      title: 'Garbage pile blocking lane 3',
      description: 'Large uncollected garbage dump rotting outside apartments.',
      category: 'SANITATION_HYGIENE',
      priority: 'Medium',
      status: 'Submitted',
      location: { type: 'Point', coordinates: [77.209, 28.6139], address: 'Lane 3' },
      citizenId: c1._id,
      trustScore: 0.75,
      upvotes: 1,
      sla: {
        baseHours: 48,
        forecastedHours: 48,
        expectedResolutionDate: new Date(Date.now() + 48 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    });

    const mergeResult = await ReportService.processReportSubmission(
      {
        title: 'Overflowing trash in lane 3',
        description: 'Same garbage heap still uncollected in lane 3.',
        category: 'SANITATION_HYGIENE',
        location: { type: 'Point', coordinates: [77.20905, 28.61392], address: 'Lane 3' },
      },
      { id: c2._id.toString(), _id: c2._id, name: c2.name }
    );

    expect(mergeResult.isMerged).toBe(true);
    // 0.75 + 0.07 = 0.82 (>= 80%), triggering 15% SLA reduction: 48 * 0.85 = 40.8h
    expect(mergeResult.report.trustScore).toBe(0.82);
    expect(mergeResult.report.sla.forecastedHours).toBe(40.8);
    expect(mergeResult.primaryReportId.toString()).toBe(primary._id.toString());
  });
});
