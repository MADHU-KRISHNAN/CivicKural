const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const logger = require('../config/logger');

/**
 * SLA Engine Service
 *
 * Predicts base resolution time using the Chicago 311 Random Forest model
 * (via ml_project/src/predict.py) with graceful fallback to sla_model_weights.json,
 * and applies dynamic modifiers based on Trust Score, community upvotes, and priority overrides.
 */

const WEIGHTS_PATH = path.join(__dirname, '../../../sla_model_weights.json');
const PREDICT_SCRIPT_PATH = path.join(__dirname, '../../../ml_project/src/predict.py');
const TERMINAL_STATUSES = ['Resolved', 'Closed'];

const PRIORITY_MODIFIERS = {
  Critical: 0.70,
  High: 0.85,
  Medium: 1.0,
  Low: 1.15,
};

function getFallbackBaseHours(category) {
  try {
    if (fs.existsSync(WEIGHTS_PATH)) {
      const weights = JSON.parse(fs.readFileSync(WEIGHTS_PATH, 'utf-8'));
      const catMap = weights.category_base_sla_hours || {};
      const legacyNameMap = {
        SANITATION_HYGIENE: 'Sanitary & Public Hygiene',
        SERVICE_DELIVERY: 'Service Delivery Deficiencies',
        INFRASTRUCTURE_SAFETY: 'Service Delivery Deficiencies',
        ADMINISTRATIVE: 'Administrative Delays and Maladministration',
        CORRUPTION_ABUSE: 'Abuse of Power or Corruption',
        POLICY_SYSTEMIC: 'Systemic and Policy Issues',
      };
      const mappedKey = legacyNameMap[category] || category;
      if (typeof catMap[mappedKey] === 'number' && Number.isFinite(catMap[mappedKey])) {
        return Math.max(1.0, catMap[mappedKey] * 8); // Scale legacy demo hours into realistic operational baseline
      }
      if (typeof weights.overall_median_hours === 'number' && Number.isFinite(weights.overall_median_hours)) {
        return Math.max(1.0, weights.overall_median_hours * 8);
      }
    }
  } catch (err) {
    logger.warn(`Could not read fallback SLA weights: ${err.message}`);
  }
  return 24.0;
}

function getCategoryBaseHours(report = {}) {
  try {
    if (!fs.existsSync(PREDICT_SCRIPT_PATH)) {
      logger.warn(`ML predict script not found at ${PREDICT_SCRIPT_PATH}. Using fallback SLA weights.`);
      return getFallbackBaseHours(report.category);
    }

    const createdAtIso = report.createdAt ? new Date(report.createdAt).toISOString() : new Date().toISOString();
    const payload = JSON.stringify({
      issue_category: report.category || 'unknown',
      latitude: Number(report.location?.coordinates?.[1]) || 0.0,
      longitude: Number(report.location?.coordinates?.[0]) || 0.0,
      ward: Number(report.ward) || 0,
      creation_date: createdAtIso,
    });

    const timeoutMs = parseInt(process.env.SLA_ML_TIMEOUT_MS, 10) || 15000;
    const stdout = execFileSync('python', [PREDICT_SCRIPT_PATH, payload], {
      encoding: 'utf-8',
      timeout: timeoutMs,
      maxBuffer: 5 * 1024 * 1024,
    });

    const trimmed = (stdout || '').trim();
    if (!trimmed) {
      throw new Error('Empty output from predict.py');
    }

    const result = JSON.parse(trimmed);
    if (result.error) {
      throw new Error(result.error);
    }

    const days = Number(result.predicted_resolution_days);
    if (Number.isFinite(days) && days > 0) {
      return Math.round(days * 24.0 * 10) / 10;
    }
  } catch (err) {
    logger.warn(`ML Prediction failed (${err.message}). Using fallback SLA baseline.`);
  }
  return getFallbackBaseHours(report.category);
}

class SlaEngineService {
  /**
   * Calculate SLA forecast for a report.
   *
   * @param {Object} report - Report document or plain object
   * @param {Object} user - Submitting citizen user (optional)
   * @param {Object} options - Optional overrides ({ baseHoursOverride, applyPriorityModifier })
   * @returns {{ baseHours: number, forecastedHours: number, expectedResolutionDate: Date }}
   */
  static calculateSla(report, user = null, options = {}) {
    const baseHours =
      typeof options.baseHoursOverride === 'number' && Number.isFinite(options.baseHoursOverride) && options.baseHoursOverride > 0
        ? options.baseHoursOverride
        : getCategoryBaseHours(report);

    let adjustedHours = baseHours;

    // Dynamic Modifier 1: Trust Score >= 80% -> reduce by 15%
    const trustScore = Number(report.trustScore) || 0;
    const trustPercent = trustScore <= 1 ? trustScore * 100 : trustScore;
    if (trustPercent >= 80) {
      adjustedHours *= 0.85;
      logger.info(`SLA: Trust Score ${trustPercent.toFixed(0)}% >= 80% -> 15% reduction applied`);
    }

    // Dynamic Modifier 2: Upvotes > 5 -> reduce by additional 10%
    const upvotes = Number(report.upvotes) || 0;
    if (upvotes > 5) {
      adjustedHours *= 0.90;
      logger.info(`SLA: ${upvotes} upvotes > 5 -> additional 10% reduction applied`);
    }

    // Dynamic Modifier 3: Explicit Priority Modifier (when admin overrides priority)
    if (options.applyPriorityModifier && report.priority && PRIORITY_MODIFIERS[report.priority]) {
      adjustedHours *= PRIORITY_MODIFIERS[report.priority];
      logger.info(`SLA: Priority modifier (${report.priority} = x${PRIORITY_MODIFIERS[report.priority]}) applied`);
    }

    // Round to 1 decimal place and enforce sensible minimum (1 hour)
    const forecastedHours = Math.max(1.0, Math.round(adjustedHours * 10) / 10);

    const createdAt = report.createdAt ? new Date(report.createdAt) : new Date();
    const expectedResolutionDate = new Date(createdAt.getTime() + forecastedHours * 3600 * 1000);

    logger.info(
      `SLA Forecast: Category="${report.category}", Base=${baseHours}h, Adjusted=${forecastedHours}h, ` +
        `Expected by ${expectedResolutionDate.toISOString()}`
    );

    return {
      baseHours,
      forecastedHours,
      expectedResolutionDate,
    };
  }

  /**
   * Recompute SLA for an existing report when trustScore, upvotes, priority, or department changes.
   * Never overwrites expectedResolutionDate once a ticket is Resolved or Closed.
   *
   * @param {Object} report - Mongoose Report document
   * @param {Object} context - { reason, actorRole, actorId, actorName, forceMlRefresh, applyPriorityModifier }
   * @returns {{ updated: boolean, reason?: string, previousHours?: number, forecastedHours?: number, expectedResolutionDate?: Date }}
   */
  static recalculateSla(report, context = {}) {
    if (!report) {
      return { updated: false, reason: 'Missing report' };
    }

    if (TERMINAL_STATUSES.includes(report.status)) {
      return { updated: false, reason: `Ticket is already ${report.status}; SLA locked` };
    }

    const previousHours = report.sla?.forecastedHours;
    const previousDate = report.sla?.expectedResolutionDate
      ? new Date(report.sla.expectedResolutionDate)
      : null;

    // Reuse persisted baseHours unless an explicit ML refresh is requested (e.g. department/category change)
    const existingBaseHours = !context.forceMlRefresh ? report.sla?.baseHours : undefined;
    const result = SlaEngineService.calculateSla(report, null, {
      baseHoursOverride: existingBaseHours,
      applyPriorityModifier: Boolean(context.applyPriorityModifier),
    });

    const hoursChanged =
      previousHours === undefined || Math.abs(previousHours - result.forecastedHours) >= 0.1;
    const dateChanged =
      !previousDate || Math.abs(previousDate.getTime() - result.expectedResolutionDate.getTime()) >= 60000;

    report.sla = report.sla || {};
    report.sla.baseHours = result.baseHours;
    report.sla.forecastedHours = result.forecastedHours;
    report.sla.expectedResolutionDate = result.expectedResolutionDate;

    if (hoursChanged || dateChanged) {
      const triggerReason = context.reason || 'Dynamic SLA update';
      if (Array.isArray(report.interactionHistory)) {
        report.interactionHistory.push({
          actorRole: context.actorRole || 'system',
          actorId: context.actorId || undefined,
          actorName: context.actorName || 'SLA Engine',
          action: 'SLA Deadline Recalculated',
          message:
            `${triggerReason}: SLA updated from ${previousHours ?? 'N/A'}h to ${result.forecastedHours}h ` +
            `(expected by ${result.expectedResolutionDate.toISOString()}).`,
          timestamp: new Date(),
        });
      }
    }

    return {
      updated: hoursChanged || dateChanged,
      previousHours,
      forecastedHours: result.forecastedHours,
      expectedResolutionDate: result.expectedResolutionDate,
    };
  }

  /**
   * Get the base SLA hours for a category (useful for display)
   */
  static getBaseSlaHours(category) {
    return getCategoryBaseHours({ category });
  }

  /**
   * Return model info for API
   */
  static getModelInfo() {
    return {
      modelType: 'Random Forest Regressor (Chicago 311 Dataset)',
      optimizedMaeDays: 23.65,
      overallMedianDays: 4.0,
      categoryMapping: 'Dynamic',
    };
  }
}

module.exports = SlaEngineService;
