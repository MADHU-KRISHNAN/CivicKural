const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// ... (top of file remains the same, wait, I need to make sure I don't break the import)
const logger = require('../config/logger');

/**
 * SLA Engine Service
 * 
 * Reads sla_model_weights.json and computes expected resolution time
 * for new reports with dynamic modifiers based on Trust Score and community upvotes.
 */

const getCategoryBaseHours = (report) => {
  try {
    const payload = JSON.stringify({
      issue_category: report.category || 'unknown',
      latitude: report.location?.coordinates?.[1] || 0.0,
      longitude: report.location?.coordinates?.[0] || 0.0,
      ward: report.ward || 0,
      creation_date: report.createdAt ? report.createdAt.toISOString() : new Date().toISOString()
    });
    
    const scriptPath = path.join(__dirname, '../../../ml_project/src/predict.py');
    const output = execFileSync('python', [scriptPath, payload], { encoding: 'utf-8', timeout: 45000 }).trim();
    const result = JSON.parse(output);
    
    if (result && result.predicted_resolution_days !== undefined) {
      // Convert days to hours for legacy compatibility
      return result.predicted_resolution_days * 24.0;
    }
  } catch (err) {
    logger.warn(`ML Prediction failed: ${err.message}. Using fallback median.`);
  }
  return 24.0;
};

class SlaEngineService {
  /**
   * Calculate SLA forecast for a report.
   * 
   * @param {Object} report - The report document (must have category, createdAt, trustScore, upvotes)
   * @param {Object} user - The citizen user who submitted the report
   * @returns {{ forecastedHours: number, expectedResolutionDate: Date }}
   */
  static calculateSla(report, user) {
    // 1. Get base SLA hours directly from the NLP data-driven model
    const baseHours = getCategoryBaseHours(report);

    let adjustedHours = baseHours;

    // 2. Dynamic Modifier: Trust Score ≥ 80% → reduce by 15%
    const trustScore = report.trustScore || 0;
    // trustScore is stored as decimal (0-1) in the DB
    const trustPercent = trustScore <= 1 ? trustScore * 100 : trustScore;
    if (trustPercent >= 80) {
      adjustedHours *= 0.85;
      logger.info(`SLA: Trust Score ${trustPercent.toFixed(0)}% ≥ 80% → 15% reduction applied`);
    }

    // 3. Dynamic Modifier: Upvotes > 5 → reduce by additional 10%
    const upvotes = report.upvotes || 0;
    if (upvotes > 5) {
      adjustedHours *= 0.90;
      logger.info(`SLA: ${upvotes} upvotes > 5 → additional 10% reduction applied`);
    }

    // Round to 1 decimal place
    const forecastedHours = Math.round(adjustedHours * 10) / 10;

    // 4. Compute expected resolution date
    const createdAt = report.createdAt ? new Date(report.createdAt) : new Date();
    const expectedResolutionDate = new Date(
      createdAt.getTime() + (forecastedHours * 3600 * 1000)
    );

    logger.info(
      `SLA Forecast: Category="${report.category}", Base=${baseHours}h, Adjusted=${forecastedHours}h, ` +
      `Expected by ${expectedResolutionDate.toISOString()}`
    );

    return {
      forecastedHours,
      expectedResolutionDate
    };
  }

  /**
   * Get the base SLA hours for a category (useful for display)
   */
  static getBaseSlaHours(category) {
    // Legacy support for display purposes without full report text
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
      categoryMapping: 'Dynamic'
    };
  }
}

module.exports = SlaEngineService;
