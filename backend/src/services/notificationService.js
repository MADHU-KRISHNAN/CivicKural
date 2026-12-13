const nodemailer = require('nodemailer');
const Notification = require('../models/Notification');
const User = require('../models/User');
const logger = require('../config/logger');

let cachedTransporter = null;

function getEmailTransporter() {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const hasAuth = Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
  if (!hasAuth && !process.env.SMTP_HOST) {
    return null;
  }

  try {
    if (process.env.SMTP_HOST) {
      cachedTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT, 10) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: hasAuth
          ? { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
          : undefined,
      });
    } else {
      cachedTransporter = nodemailer.createTransport({
        service: process.env.EMAIL_SERVICE || 'gmail',
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });
    }
    return cachedTransporter;
  } catch (err) {
    logger.warn(`Failed to configure nodemailer transporter: ${err.message}`);
    return null;
  }
}

class NotificationService {
  /**
   * Create an in-app Notification record (with optional deduplication)
   * and dispatch email via nodemailer when configured.
   */
  static async sendNotification({
    recipient,
    recipientId,
    report,
    type,
    title,
    message,
    escalationLevel = 0,
    dedupeKey,
  }) {
    try {
      const targetUser =
        recipient && recipient.email
          ? recipient
          : await User.findById(recipientId || recipient?._id || recipient).select('name email role staffTier');

      if (!targetUser) {
        return { created: false, reason: 'Recipient not found' };
      }

      if (dedupeKey) {
        const existing = await Notification.findOne({ dedupeKey });
        if (existing) {
          return { created: false, reason: 'Duplicate suppressed', notification: existing };
        }
      }

      const reportObjectId = report?._id || report?.id || null;
      const reportCode = report?.reportId || (reportObjectId ? String(reportObjectId) : null);

      let emailStatus = 'skipped';
      const transporter = getEmailTransporter();
      if (transporter && targetUser.email) {
        try {
          await transporter.sendMail({
            from: process.env.EMAIL_FROM || process.env.EMAIL_USER || 'noreply@civickural.gov.in',
            to: targetUser.email,
            subject: `[CivicKural] ${title}`,
            text: `${message}\n\nTicket: #${reportCode || 'N/A'}`,
          });
          emailStatus = 'sent';
        } catch (emailErr) {
          emailStatus = 'failed';
          logger.warn(`Email dispatch failed for ${targetUser.email}: ${emailErr.message}`);
        }
      }

      let notification;
      try {
        notification = await Notification.create({
          recipientId: targetUser._id,
          reportId: reportObjectId,
          reportCode,
          type,
          title,
          message,
          escalationLevel,
          emailStatus,
          dedupeKey: dedupeKey || undefined,
        });
      } catch (dbErr) {
        if (dbErr.code === 11000 && dedupeKey) {
          const existing = await Notification.findOne({ dedupeKey });
          return { created: false, reason: 'Duplicate suppressed', notification: existing };
        }
        throw dbErr;
      }

      logger.info(
        `🔔 Notification [${type}] -> ${targetUser.email} (Report #${reportCode || 'N/A'}, email=${emailStatus})`
      );

      return { created: true, notification };
    } catch (err) {
      logger.error(`NotificationService.sendNotification error: ${err.message}`);
      return { created: false, reason: err.message };
    }
  }

  /**
   * Notify assigned Tier-1 staff when a report is assigned.
   */
  static async notifyAssignment(report, staffUser) {
    if (!staffUser) return [];
    const reportCode = report.reportId || report._id;
    const res = await NotificationService.sendNotification({
      recipient: staffUser,
      report,
      type: 'ASSIGNED',
      title: `New Ticket Assigned (#${reportCode})`,
      message: `You have been assigned "${report.title}" (${report.priority} priority).`,
      escalationLevel: report.sla?.escalationLevel || 0,
    });
    return [res];
  }

  /**
   * Notify staff, Tier-2 supervisor, and/or admins on SLA breach or manual escalation.
   * Uses deterministic dedupeKeys on cron breaches so repeated cron runs never duplicate alerts.
   */
  static async notifyEscalation(
    report,
    { level = 1, supervisor = null, adminUsers = [], manualReason = null, isCron = true }
  ) {
    const reportCode = report.reportId || report._id;
    const results = [];

    if (level === 1) {
      if (report.assignedStaffId) {
        const staffId = report.assignedStaffId._id || report.assignedStaffId;
        results.push(
          await NotificationService.sendNotification({
            recipientId: staffId,
            report,
            type: isCron ? 'SLA_BREACH_L1' : 'MANUAL_ESCALATION',
            title: isCron
              ? `URGENT: SLA Breached (#${reportCode})`
              : `Escalated to Supervisor (#${reportCode})`,
            message: isCron
              ? `Report "${report.title}" exceeded its SLA deadline and was escalated to Critical (Level 1).`
              : `Report "${report.title}" was escalated to your supervisor. Reason: ${manualReason || 'Field escalation'}`,
            escalationLevel: 1,
            dedupeKey: isCron ? `esc:${report._id}:L1:staff:${staffId}` : undefined,
          })
        );
      }

      if (supervisor) {
        const supId = supervisor._id || supervisor;
        results.push(
          await NotificationService.sendNotification({
            recipient: supervisor._id ? supervisor : undefined,
            recipientId: supId,
            report,
            type: isCron ? 'SLA_BREACH_L1' : 'MANUAL_ESCALATION',
            title: isCron
              ? `Supervisor Escalation L1 (#${reportCode})`
              : `Staff Escalation Request (#${reportCode})`,
            message: isCron
              ? `Report "${report.title}" breached its SLA deadline and requires Tier-2 supervisor intervention.`
              : `Field staff escalated "${report.title}" for supervisor action: ${manualReason || 'Support required'}`,
            escalationLevel: 1,
            dedupeKey: isCron ? `esc:${report._id}:L1:sup:${supId}` : undefined,
          })
        );
      }
    }

    if (level >= 2) {
      const admins =
        adminUsers && adminUsers.length > 0
          ? adminUsers
          : await User.find({ role: 'admin', isActive: { $ne: false } }).select('name email role');

      for (const admin of admins) {
        results.push(
          await NotificationService.sendNotification({
            recipient: admin,
            report,
            type: 'SLA_BREACH_L2',
            title: `ADMIN ESCALATION L2 (#${reportCode})`,
            message: `Report "${report.title}" remained unresolved past the Supervisor grace window and escalated to Municipal Admin oversight.`,
            escalationLevel: 2,
            dedupeKey: `esc:${report._id}:L2:admin:${admin._id}`,
          })
        );
      }

      if (supervisor) {
        const supId = supervisor._id || supervisor;
        results.push(
          await NotificationService.sendNotification({
            recipient: supervisor._id ? supervisor : undefined,
            recipientId: supId,
            report,
            type: 'SLA_BREACH_L2',
            title: `Escalated to Admin L2 (#${reportCode})`,
            message: `Report "${report.title}" missed the supervisor grace window and was escalated to Admin (Level 2).`,
            escalationLevel: 2,
            dedupeKey: `esc:${report._id}:L2:sup:${supId}`,
          })
        );
      }
    }

    return results;
  }

  /**
   * Notify supervisor and admins when field staff submits resolution proof.
   */
  static async notifyProofSubmitted(report, submittedByUser) {
    const reportCode = report.reportId || report._id;
    const results = [];
    const recipientIds = new Set();

    if (report.supervisorId) {
      recipientIds.add(String(report.supervisorId._id || report.supervisorId));
    }

    const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id name email');
    for (const admin of admins) {
      recipientIds.add(String(admin._id));
    }

    for (const recipientId of recipientIds) {
      results.push(
        await NotificationService.sendNotification({
          recipientId,
          report,
          type: 'PROOF_SUBMITTED',
          title: `Resolution Proof Submitted (#${reportCode})`,
          message: `${submittedByUser?.name || 'Field staff'} submitted resolution proof for "${report.title}". Pending verification.`,
          escalationLevel: report.sla?.escalationLevel || 0,
        })
      );
    }

    return results;
  }

  /**
   * Notify assigned staff (and citizen if verified) when proof is Verified or Rejected.
   */
  static async notifyResolutionVerified(report, verificationStatus, verifierUser, comments = '') {
    const reportCode = report.reportId || report._id;
    const results = [];
    const isVerified = verificationStatus === 'Verified';

    if (report.assignedStaffId) {
      results.push(
        await NotificationService.sendNotification({
          recipientId: report.assignedStaffId._id || report.assignedStaffId,
          report,
          type: isVerified ? 'RESOLUTION_VERIFIED' : 'RESOLUTION_REJECTED',
          title: isVerified
            ? `Resolution Approved (#${reportCode})`
            : `Rework Required: Proof Rejected (#${reportCode})`,
          message: isVerified
            ? `Your resolution proof for "${report.title}" was verified by ${verifierUser?.name || 'Reviewer'}.`
            : `Proof for "${report.title}" was rejected by ${verifierUser?.name || 'Reviewer'}${comments ? `: ${comments}` : '. Please rework.'}`,
          escalationLevel: report.sla?.escalationLevel || 0,
        })
      );
    }

    if (isVerified && report.citizenId && String(report.citizenId._id || report.citizenId) !== String(verifierUser?._id || verifierUser?.id)) {
      results.push(
        await NotificationService.sendNotification({
          recipientId: report.citizenId._id || report.citizenId,
          report,
          type: 'RESOLUTION_VERIFIED',
          title: `Grievance Resolved (#${reportCode})`,
          message: `Your reported issue "${report.title}" has been verified as resolved.`,
          escalationLevel: report.sla?.escalationLevel || 0,
        })
      );
    }

    return results;
  }

  /**
   * Compute ISO year-week key e.g. '2026-W50' for weekly hotspot alert deduplication.
   */
  static getIsoWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  /**
   * Dispatch a proactive Tier-2 supervisor (or admin fallback) alert for a high-risk DBSCAN hotspot.
   * Uses a weekly dedupeKey (`hotspot:<category>:<lat>_<lng>:<YYYY-Www>`) to avoid cron spam.
   */
  static async notifyHotspotAlert(cluster, supervisor, referenceDate = new Date()) {
    if (!supervisor || !cluster) return [];

    const roundedLat = Number(cluster.centroid?.latitude || 0).toFixed(3);
    const roundedLng = Number(cluster.centroid?.longitude || 0).toFixed(3);
    const weekKey = NotificationService.getIsoWeekKey(referenceDate);
    const dedupeKey = `hotspot:${cluster.category}:${roundedLat}_${roundedLng}:${weekKey}`;

    const firstReportId =
      Array.isArray(cluster.reportIds) && cluster.reportIds.length > 0 ? cluster.reportIds[0] : null;
    const isValidObjectId = firstReportId && /^[a-f\d]{24}$/i.test(String(firstReportId));

    const res = await NotificationService.sendNotification({
      recipient: supervisor._id ? supervisor : undefined,
      recipientId: supervisor._id || supervisor,
      report: isValidObjectId
        ? { _id: firstReportId, reportId: cluster.clusterId }
        : { reportId: cluster.clusterId },
      type: 'HOTSPOT_ALERT',
      title: `${cluster.severity} Hotspot Detected: ${cluster.addressLabel || cluster.category}`,
      message:
        `DBSCAN spatial analysis detected ${cluster.reportCount} ${cluster.category} reports ` +
        `within ${Math.round(cluster.radiusMeters || 150)}m (${cluster.breachedCount || 0} SLA breached, ` +
        `Risk Score ${cluster.riskScore}/100). Department: ${cluster.tier2}.`,
      escalationLevel: cluster.severity === 'CRITICAL' ? 2 : 1,
      dedupeKey,
    });

    return [res];
  }
}

module.exports = NotificationService;
