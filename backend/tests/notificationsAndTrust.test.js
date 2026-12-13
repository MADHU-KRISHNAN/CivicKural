const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Report = require('../src/models/Report');
const User = require('../src/models/User');
const Notification = require('../src/models/Notification');
const NotificationService = require('../src/services/notificationService');
const EscalationCronService = require('../src/services/escalationCron');
const TrustScoreService = require('../src/services/TrustScoreService');
const AiCategorizationService = require('../src/services/AiCategorizationService');
const ReportService = require('../src/services/ReportService');
const { extractImageExif } = require('../src/middleware/upload');

describe('Notifications & Unified Trust Score / EXIF Verification', () => {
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
    ]);
  });

  test('NotificationService creates assignment, proof, verification notifications and suppresses duplicate cron escalation alerts', async () => {
    const citizen = await User.create({
      name: 'Citizen One',
      email: 'citizen1@civickural.in',
      password: 'Password123!',
      role: 'citizen',
    });

    const supervisor = await User.create({
      name: 'Supervisor One',
      email: 'sup1@civickural.in',
      password: 'Password123!',
      role: 'staff',
      staffTier: 2,
      department: 'sanitation',
    });

    const staff = await User.create({
      name: 'Staff One',
      email: 'staff1@civickural.in',
      password: 'Password123!',
      role: 'staff',
      staffTier: 1,
      department: 'sanitation',
      supervisorId: supervisor._id,
    });

    const admin = await User.create({
      name: 'Admin One',
      email: 'admin1@civickural.in',
      password: 'Password123!',
      role: 'admin',
    });

    const createdAt = new Date(Date.now() - 48 * 3600 * 1000);
    const report = await Report.create({
      title: 'Blocked storm drain near market',
      description: 'Severe flooding after light rain due to clogged municipal storm drain.',
      category: 'SANITATION_HYGIENE',
      priority: 'High',
      status: 'Assigned',
      location: { type: 'Point', coordinates: [80.2707, 13.0827], address: 'Market Rd' },
      citizenId: citizen._id,
      assignedStaffId: staff._id,
      supervisorId: supervisor._id,
      createdAt,
      sla: {
        baseHours: 12,
        forecastedHours: 12,
        expectedResolutionDate: new Date(createdAt.getTime() + 12 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    });

    // 1. Assignment notification
    const assignRes = await NotificationService.notifyAssignment(report, staff);
    expect(assignRes).toHaveLength(1);
    expect(assignRes[0].created).toBe(true);
    expect(assignRes[0].notification.type).toBe('ASSIGNED');

    // 2. Cron L1 breach notification -> should notify staff + supervisor once even if checkForBreaches runs twice
    await EscalationCronService.checkForBreaches();
    await EscalationCronService.checkForBreaches();

    const l1Alerts = await Notification.find({ reportId: report._id, type: 'SLA_BREACH_L1' });
    expect(l1Alerts).toHaveLength(2); // 1 for staff, 1 for supervisor

    // Attempting duplicate cron L1 call directly is suppressed by dedupeKey
    const dupRes = await NotificationService.notifyEscalation(report, {
      level: 1,
      supervisor,
      isCron: true,
    });
    expect(dupRes.every((r) => r.created === false)).toBe(true);

    // 3. Move breachedAt back 25h so cron escalates L1 -> L2 and notifies supervisor + admin once
    await Report.updateOne(
      { _id: report._id },
      { $set: { 'sla.breachedAt': new Date(Date.now() - 25 * 3600 * 1000) } }
    );
    await EscalationCronService.checkForBreaches();
    await EscalationCronService.checkForBreaches();

    const l2Alerts = await Notification.find({ reportId: report._id, type: 'SLA_BREACH_L2' });
    expect(l2Alerts).toHaveLength(2); // 1 for admin, 1 for supervisor
    expect(new Set(l2Alerts.map((n) => String(n.recipientId)))).toEqual(
      new Set([String(admin._id), String(supervisor._id)])
    );

    // 4. Proof submitted & resolution verified notifications
    const proofRes = await NotificationService.notifyProofSubmitted(report, staff);
    expect(proofRes.length).toBeGreaterThanOrEqual(2); // supervisor + admin

    const verifyRes = await NotificationService.notifyResolutionVerified(
      report,
      'Verified',
      supervisor,
      'Work inspected and approved.'
    );
    expect(verifyRes).toHaveLength(2); // staff + citizen
    expect(verifyRes.every((r) => r.notification.type === 'RESOLUTION_VERIFIED')).toBe(true);
  });

  test('extractImageExif safely handles empty and non-EXIF buffers', async () => {
    const emptyResult = await extractImageExif(Buffer.alloc(0));
    expect(emptyResult).toEqual({
      hasExifData: false,
      extractionSource: 'none',
      cameraModel: null,
      exifTimestamp: null,
      exifLat: null,
      exifLng: null,
      software: null,
    });

    const plainBytesResult = await extractImageExif(Buffer.from('not-an-exif-image'));
    expect(plainBytesResult.hasExifData).toBe(false);
    expect(plainBytesResult.extractionSource).toBe('none');
  });

  test('TrustScoreService computes consistent 4-pillar scores from real EXIF vs missing metadata vs AI-synthetic flags', async () => {
    const citizen = await User.create({
      name: 'Trusted Citizen',
      email: 'trusted@civickural.in',
      password: 'Password123!',
      role: 'citizen',
    });

    // High-integrity report with real extracted EXIF matching GPS and recent timestamp
    const nowIso = new Date().toISOString();
    const highTrust = await TrustScoreService.calculateBaseTrustScore(
      {
        title: 'Large pothole damaging axle near Anna Salai bus stop',
        description:
          'Deep crater approximately 2 feet wide across the northbound lane causing traffic hazard for two-wheelers.',
        latitude: 13.0827,
        longitude: 80.2707,
        hasPhoto: true,
        hasVoice: true,
        photoExif: {
          hasExifData: true,
          extractionSource: 'exifr',
          cameraModel: 'Pixel 8',
          exifTimestamp: nowIso,
          exifLat: 13.08275,
          exifLng: 80.27072,
          software: null,
        },
      },
      citizen
    );

    expect(highTrust.trustScore).toBeGreaterThanOrEqual(80);
    expect(highTrust.trustScoreDecimal).toBeCloseTo(highTrust.trustScore / 100, 2);
    expect(highTrust.trustTier).toBe('HIGH_INTEGRITY');
    expect(highTrust.imageAuthenticity.hasExifData).toBe(true);
    expect(highTrust.imageAuthenticity.extractionSource).toBe('exifr');
    expect(highTrust.imageAuthenticity.flags).toContain('EXIF_VERIFIED');
    expect(highTrust.imageAuthenticity.flags).toContain('EXIF_GPS_MATCH');
    expect(highTrust.breakdown).toMatchObject({
      exifScore: 30,
      geoScore: 25,
    });

    // Photo without EXIF must NOT fabricate camera metadata or timestamps
    const missingExif = await TrustScoreService.calculateBaseTrustScore(
      {
        title: 'Streetlight outage on 2nd Main Road',
        description: 'Three consecutive LED poles have not turned on since Tuesday evening.',
        latitude: 13.0827,
        longitude: 80.2707,
        hasPhoto: true,
        hasVoice: false,
        photoExif: {
          hasExifData: false,
          extractionSource: 'none',
          cameraModel: null,
          exifTimestamp: null,
          exifLat: null,
          exifLng: null,
          software: null,
        },
      },
      citizen
    );

    expect(missingExif.imageAuthenticity.hasExifData).toBe(false);
    expect(missingExif.imageAuthenticity.flags).toContain('METADATA_MISSING');
    expect(missingExif.trustScore).toBeLessThan(highTrust.trustScore);
    expect(missingExif.breakdown.exifScore).toBe(0);

    // Explicit mockAiGenerated flag yields LOW_TRUST_SPAM and ReportService marks submission Rejected
    const rejectedSubmit = await ReportService.processReportSubmission(
      {
        title: 'Fake sinkhole report test',
        description: 'Testing low trust spam rejection workflow with synthetic flag enabled.',
        category: 'INFRASTRUCTURE_SAFETY',
        location: { type: 'Point', coordinates: [80.2707, 13.0827], address: 'Anna Salai' },
        photos: [{ url: '/uploads/fake.webp' }],
        mockAiGenerated: true,
      },
      citizen
    );

    expect(rejectedSubmit.isMerged).toBe(false);
    expect(rejectedSubmit.report.status).toBe('Rejected');
    expect(rejectedSubmit.report.trustTier).toBe('LOW_TRUST_SPAM');
    expect(rejectedSubmit.report.trustScore).toBeLessThanOrEqual(0.2);

    // Verify AiCategorizationService returns consistent normalized decimal
    const direct = AiCategorizationService.calculateTrustScore({
      hasExifData: true,
      exifTimestamp: nowIso,
      submissionTimestamp: nowIso,
      deviceLat: 13.0827,
      deviceLng: 80.2707,
      exifLat: 13.0827,
      exifLng: 80.2707,
      isAuthenticated: true,
      userSubmissionCount: 0,
      hasVoiceNote: true,
      title: 'Broken water pipe flooding street',
      description: 'Continuous potable water leak near junction for more than four hours today.',
    });
    expect(direct.trustScoreDecimal).toBeCloseTo(direct.trustScore / 100, 2);
  }, 20000);
});
