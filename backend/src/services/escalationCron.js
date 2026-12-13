const cron = require('node-cron');
const Report = require('../models/Report');
const User = require('../models/User');
const logger = require('../config/logger');
const NotificationService = require('./notificationService');
const HotspotService = require('./hotspotService');

/**
 * Escalation Cron Service
 *
 * Runs every 5 minutes to detect SLA breaches on unresolved reports
 * and execute multi-tier escalations:
 * - Level 0 -> Level 1 (Supervisor): immediately when expectedResolutionDate < now
 * - Level 1 -> Level 2 (Admin): after an additional grace window beyond breachedAt
 */

const TERMINAL_STATUSES = ['Resolved', 'Closed', 'Rejected'];

function mapReportToUserDepartment(report) {
  const tier2 = (report?.tier2 || '').toLowerCase();
  const category = report?.category || '';

  if (tier2.includes('sanitation') || tier2.includes('pollution') || tier2.includes('animal') || category === 'SANITATION_HYGIENE') {
    return 'sanitation';
  }
  if (tier2.includes('jal') || tier2.includes('water')) {
    return 'water';
  }
  if (tier2.includes('electr') || tier2.includes('light')) {
    return 'electrical';
  }
  if (tier2.includes('traffic')) {
    return 'traffic';
  }
  if (tier2.includes('works') || tier2.includes('pwd') || tier2.includes('road') || category === 'INFRASTRUCTURE_SAFETY' || category === 'POLICY_SYSTEMIC') {
    return 'public_works';
  }
  return 'general';
}

class EscalationCronService {
  static start() {
    // Run every 5 minutes: '*/5 * * * *'
    cron.schedule('*/5 * * * *', async () => {
      try {
        await EscalationCronService.checkForBreaches();
      } catch (error) {
        logger.error(`Escalation Cron Error: ${error.message}`);
      }
      try {
        await HotspotService.refreshHotspots({ windowDays: 30 });
      } catch (hotspotErr) {
        logger.error(`Scheduled Hotspot Refresh Error: ${hotspotErr.message}`);
      }
    });

    logger.info('⏰ SLA Escalation & Hotspot Cron started — checking every 5 minutes');
  }

  /**
   * Grace window (in ms) after Level 1 breach before escalating to Level 2 (Admin).
   * Configurable via SLA_ADMIN_ESCALATION_GRACE_HOURS (default: 4 hours).
   */
  static getAdminEscalationGraceMs() {
    const parsed = parseFloat(process.env.SLA_ADMIN_ESCALATION_GRACE_HOURS);
    const hours = Number.isFinite(parsed) && parsed >= 0 ? parsed : 4;
    return hours * 3600 * 1000;
  }

  /**
   * Resolve a direct supervisor or department/admin fallback for an escalated report.
   */
  static async resolveSupervisor(report) {
    // 1. Direct supervisor of assigned staff
    if (report.assignedStaffId?.supervisorId) {
      const directSupervisor = await User.findById(report.assignedStaffId.supervisorId).select('name email staffId department role staffTier');
      if (directSupervisor) {
        return directSupervisor;
      }
    }

    // 2. Existing supervisorId on the report
    if (report.supervisorId) {
      const existingSupervisor = await User.findById(report.supervisorId).select('name email staffId department role staffTier');
      if (existingSupervisor) {
        return existingSupervisor;
      }
    }

    // 3. Department-matched Tier-2 Supervisor
    const mappedDept = mapReportToUserDepartment(report);
    const deptSupervisor = await User.findOne({
      role: 'staff',
      staffTier: 2,
      department: mappedDept,
      isActive: { $ne: false },
    }).select('name email staffId department role staffTier');

    if (deptSupervisor) {
      return deptSupervisor;
    }

    // 4. Any active Tier-2 Supervisor fallback
    const anySupervisor = await User.findOne({
      role: 'staff',
      staffTier: 2,
      isActive: { $ne: false },
    }).select('name email staffId department role staffTier');

    if (anySupervisor) {
      return anySupervisor;
    }

    // 5. Active Admin fallback so breached tickets are never dropped
    const adminFallback = await User.findOne({
      role: 'admin',
      isActive: { $ne: false },
    }).select('name email staffId department role');

    return adminFallback || null;
  }

  /**
   * Query for unresolved reports whose SLA deadline has passed
   * and process Level 1 & Level 2 escalations.
   */
  static async checkForBreaches(referenceNow = new Date()) {
    const now = referenceNow instanceof Date ? referenceNow : new Date(referenceNow);

    const candidateReports = await Report.find({
      status: { $nin: TERMINAL_STATUSES },
      'sla.expectedResolutionDate': { $exists: true, $ne: null, $lt: now },
      $or: [
        { 'sla.escalationLevel': { $lt: 2 } },
        { 'sla.escalationLevel': { $exists: false } },
      ],
    })
      .populate('assignedStaffId', 'name email staffId supervisorId staffTier')
      .populate('citizenId', 'name email');

    if (candidateReports.length === 0) {
      return [];
    }

    const escalated = [];

    for (const report of candidateReports) {
      try {
        const result = await EscalationCronService.escalateReport(report, now);
        if (result?.escalated) {
          escalated.push(result);
        }
      } catch (err) {
        logger.error(`Failed to escalate report ${report.reportId}: ${err.message}`);
      }
    }

    if (escalated.length > 0) {
      logger.warn(`🚨 SLA ESCALATION SUMMARY: ${escalated.length} report(s) escalated`);
    }

    return escalated;
  }

  /**
   * Idempotently check and advance a single overdue report's escalation tier:
   * - Level 0 -> Level 1 (Supervisor)
   * - Level 1 -> Level 2 (Admin) once grace window has elapsed
   */
  static async escalateReport(report, referenceNow = new Date()) {
    const now = referenceNow instanceof Date ? referenceNow : new Date(referenceNow);

    if (TERMINAL_STATUSES.includes(report.status)) {
      return { escalated: false, reason: 'Terminal status' };
    }

    report.sla = report.sla || {};
    const expectedDate = report.sla.expectedResolutionDate
      ? new Date(report.sla.expectedResolutionDate)
      : null;

    if (!expectedDate || expectedDate >= now) {
      return { escalated: false, reason: 'Deadline not exceeded' };
    }

    const previousPriority = report.priority;
    const previousEscalationLevel = report.sla.escalationLevel || 0;
    const reportId = report.reportId || report._id;
    const staffName = report.assignedStaffId?.name || 'Unassigned';
    const staffEmail = report.assignedStaffId?.email || 'N/A';

    if (previousEscalationLevel >= 2) {
      return { escalated: false, reason: 'Already at max escalation level (2)' };
    }

    report.interactionHistory = report.interactionHistory || [];

    // --- Tier 1 Escalation (0 -> 1: Supervisor) ---
    if (previousEscalationLevel === 0) {
      report.sla.isBreached = true;
      report.sla.breachedAt = report.sla.breachedAt || now;
      report.sla.escalationLevel = 1;
      report.priority = 'Critical';

      const supervisor = await EscalationCronService.resolveSupervisor(report);
      if (supervisor && !report.supervisorId) {
        report.supervisorId = supervisor._id;
      }

      const alreadyLoggedLevel1 = report.interactionHistory.some(
        (h) => h.action === 'Escalated to Supervisor (Level 1)'
      );
      if (!alreadyLoggedLevel1) {
        report.interactionHistory.push({
          actorRole: 'system',
          actorName: 'SLA Escalation Engine',
          action: 'Escalated to Supervisor (Level 1)',
          message:
            `SLA deadline (${expectedDate.toISOString()}) breached. Priority escalated from ${previousPriority} to Critical.` +
            (supervisor ? ` Routed to ${supervisor.name} (${supervisor.email}).` : ''),
          timestamp: now,
        });
      }

      await report.save();

      await NotificationService.notifyEscalation(report, {
        level: 1,
        supervisor,
        isCron: true,
      });

      logger.warn(
        `📋 STAFF NOTIFICATION — URGENT: SLA breached for Report #${reportId}. ` +
          `Priority escalated from ${previousPriority} to Critical. ` +
          `Assigned Staff: ${staffName} (${staffEmail}).`
      );
      if (supervisor) {
        logger.warn(
          `🔔 SUPERVISOR ESCALATION (Level 1) — Report #${reportId} routed to ${supervisor.name} (${supervisor.email})`
        );
      }

      return {
        escalated: true,
        reportId,
        fromLevel: 0,
        toLevel: 1,
        supervisorId: report.supervisorId,
      };
    }

    // --- Tier 2 Escalation (1 -> 2: Admin) ---
    if (previousEscalationLevel === 1) {
      const breachedAt = report.sla.breachedAt ? new Date(report.sla.breachedAt) : expectedDate;
      const graceMs = EscalationCronService.getAdminEscalationGraceMs();

      // Backfill missing supervisorId even if grace window hasn't elapsed yet
      let backfilled = false;
      if (!report.supervisorId) {
        const supervisor = await EscalationCronService.resolveSupervisor(report);
        if (supervisor) {
          report.supervisorId = supervisor._id;
          backfilled = true;
        }
      }

      if (now.getTime() - breachedAt.getTime() < graceMs) {
        if (backfilled) {
          await report.save();
        }
        return { escalated: false, reason: 'Within Level 1 -> Level 2 grace window' };
      }

      report.sla.isBreached = true;
      report.sla.breachedAt = breachedAt;
      report.sla.escalationLevel = 2;
      report.priority = 'Critical';

      const adminUser = await User.findOne({
        role: 'admin',
        isActive: { $ne: false },
      }).select('name email');

      const alreadyLoggedLevel2 = report.interactionHistory.some(
        (h) => h.action === 'Escalated to Admin (Level 2)'
      );
      if (!alreadyLoggedLevel2) {
        report.interactionHistory.push({
          actorRole: 'system',
          actorName: 'SLA Escalation Engine',
          action: 'Escalated to Admin (Level 2)',
          message:
            `Ticket remained unresolved past Supervisor grace period (breached at ${breachedAt.toISOString()}). ` +
            `Escalated to Municipal Admin oversight.` +
            (adminUser ? ` Notified ${adminUser.name} (${adminUser.email}).` : ''),
          timestamp: now,
        });
      }

      await report.save();

      const resolvedSupervisor = report.supervisorId
        ? await User.findById(report.supervisorId).select('name email role staffTier')
        : null;
      await NotificationService.notifyEscalation(report, {
        level: 2,
        supervisor: resolvedSupervisor,
        adminUsers: adminUser ? [adminUser] : [],
        isCron: true,
      });

      logger.warn(
        `🚨 ADMIN ESCALATION (Level 2) — Report #${reportId} missed supervisor grace window. ` +
          `Escalated to Admin (${adminUser ? adminUser.email : 'Command Center'}).`
      );

      return {
        escalated: true,
        reportId,
        fromLevel: 1,
        toLevel: 2,
        supervisorId: report.supervisorId,
      };
    }

    return { escalated: false, reason: 'No escalation rule matched' };
  }
}

module.exports = EscalationCronService;
