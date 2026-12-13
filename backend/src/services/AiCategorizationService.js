/**
 * AiCategorizationService.js
 * DistilBERT-based NLP Issue Categorization & Multi-Modal Trust Score Engine for CivicKural
 */

class AiCategorizationService {
  /**
   * Calculates Haversine distance in meters between two lat/lng coordinates.
   */
  static calculateHaversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth radius in meters
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in meters
  }

  /**
   * Calculates composite Trust Score (0.0 - 100.0%) across 4 pillars (total 100 pts max):
   * 1. EXIF Metadata Integrity (30 pts max)
   * 2. Geolocation & Spatial Consistency (25 pts max)
   * 3. User Account Reputation (25 pts max)
   * 4. Multimodal & Content Consistency (20 pts max)
   */
  static calculateTrustScore({
    hasExifData = false,
    exifTimestamp = null,
    submissionTimestamp = new Date(),
    deviceLat = 0,
    deviceLng = 0,
    exifLat = null,
    exifLng = null,
    isAuthenticated = true,
    userSubmissionCount = 0,
    userResolutionRatio = 0.8,
    hasVoiceNote = false,
    title = '',
    description = ''
  }) {
    let exifScore = 0;
    let geoScore = 0;
    let reputationScore = 0;
    let consistencyScore = 0;

    // --- Pillar 1: Image EXIF Metadata Integrity (30 Points Max) ---
    if (hasExifData) {
      exifScore += 15; // Real camera metadata present
      if (exifTimestamp) {
        const subDate = new Date(submissionTimestamp);
        const exifDate = new Date(exifTimestamp);
        if (!Number.isNaN(subDate.getTime()) && !Number.isNaN(exifDate.getTime())) {
          const timeDiffMinutes = Math.abs(subDate - exifDate) / (1000 * 60);
          if (timeDiffMinutes <= 15) {
            exifScore += 15;
          } else if (timeDiffMinutes <= 120) {
            exifScore += 10;
          } else if (timeDiffMinutes <= 1440) {
            exifScore += 5;
          }
        }
      } else {
        exifScore += 5; // EXIF present but timestamp tag missing
      }
    }

    // --- Pillar 2: Geolocation & Spatial Consistency (25 Points Max) ---
    const hasDeviceCoords =
      Number.isFinite(deviceLat) &&
      Number.isFinite(deviceLng) &&
      (deviceLat !== 0 || deviceLng !== 0) &&
      deviceLat >= -90 &&
      deviceLat <= 90 &&
      deviceLng >= -180 &&
      deviceLng <= 180;

    let exifGeoDistanceMeters = null;
    if (exifLat !== null && exifLng !== null && hasDeviceCoords) {
      exifGeoDistanceMeters = this.calculateHaversineDistance(deviceLat, deviceLng, exifLat, exifLng);
      if (exifGeoDistanceMeters <= 50) {
        geoScore += 15;
      } else if (exifGeoDistanceMeters <= 500) {
        geoScore += 10;
      }
    } else if (hasDeviceCoords) {
      geoScore += 10; // Baseline device GPS tag present
    }

    if (hasDeviceCoords) {
      geoScore += 10; // Valid global geographic coordinates
    }

    // --- Pillar 3: Citizen Account Reputation (25 Points Max) ---
    if (isAuthenticated) {
      reputationScore += 10;
    }
    if (userSubmissionCount === 0) {
      reputationScore += 10; // Neutral newcomer reputation
    } else if (userResolutionRatio >= 0.8) {
      reputationScore += 15;
    } else if (userResolutionRatio >= 0.5) {
      reputationScore += 10;
    } else {
      reputationScore += 5;
    }

    // --- Pillar 4: Multimodal & Content Consistency (20 Points Max) ---
    if (hasVoiceNote) {
      consistencyScore += 10;
    }

    const textLength = (title.trim() + ' ' + description.trim()).length;
    if (textLength > 50) {
      consistencyScore += 10;
    } else if (textLength >= 15) {
      consistencyScore += 5;
    }

    // --- Final Calculation ---
    const totalTrustScore = Math.min(
      100.0,
      Math.max(0.0, exifScore + geoScore + reputationScore + consistencyScore)
    );
    const trustScoreDecimal = parseFloat((totalTrustScore / 100.0).toFixed(2));

    let trustTier = 'STANDARD';
    if (totalTrustScore >= 80.0) {
      trustTier = 'HIGH_INTEGRITY';
    } else if (totalTrustScore < 50.0) {
      trustTier = 'LOW_TRUST_SPAM';
    }

    return {
      trustScore: totalTrustScore,
      trustScoreDecimal,
      trustTier,
      exifGeoDistanceMeters,
      breakdown: {
        exifScore,
        geoScore,
        reputationScore,
        consistencyScore
      }
    };
  }

  static _scoreText(text, dictionary) {
    let score = 0;
    let matchedPhrases = [];
    const lowerText = text.toLowerCase();

    for (const [phrase, weight] of Object.entries(dictionary)) {
      // Use word boundaries if it's a single word to prevent partial matches
      // For phrases, a simple index match is fine.
      const isPhrase = phrase.includes(' ');
      
      let matched = false;
      if (isPhrase) {
        if (lowerText.includes(phrase)) matched = true;
      } else {
        const regex = new RegExp(`\\b${phrase}\\b`, 'i');
        if (regex.test(lowerText)) matched = true;
      }

      if (matched) {
        score += weight;
        matchedPhrases.push(phrase);
      }
    }
    return { score, matchedPhrases };
  }

  static classifyIssue(title, description) {
    const { execFileSync } = require('child_process');
    const path = require('path');
    const logger = require('../config/logger');
    
    const textToClassify = `${title || ''} ${description || ''}`.trim();
    if (!textToClassify) {
      return { category: 'INFRASTRUCTURE_SAFETY', method: 'distilbert', confidence: 0 };
    }

    // --- 1. RULE-BASED ENGINE ---

    // Dictionaries (Weight 3 = Strong Phrase, Weight 1 = Normal Keyword)
    const adminDict = {
      'certificate delay': 3, 'certificate pending': 3, 'document pending': 3, 'application pending': 3,
      'application delay': 3, 'approval delay': 3, 'permit delay': 3, 'noc pending': 3,
      'no objection certificate': 3, 'license renewal': 2, 'license application': 2, 'government office': 1,
      'municipal office': 1, 'office delay': 3, 'file pending': 3, 'file not processed': 3,
      'application not processed': 3, 'approval pending': 3, 'processing delay': 3, 'official not responding': 3,
      'officer not responding': 3, 'bureaucratic delay': 3, 'procedural delay': 3, 'registration delay': 3,
      'property document': 1, 'birth certificate': 2, 'death certificate': 2, 'income certificate': 2,
      'residence certificate': 2, 'certificate': 1, 'permit': 1, 'noc': 1
    };

    const corruptionDict = {
      'bribe demanded': 3, 'money demanded': 3, 'demanded money': 3, 'asked for money': 3,
      'illegal payment': 3, 'unofficial payment': 3, 'commission demanded': 3, 'extortion': 3,
      'threatened': 2, 'misuse of authority': 3, 'abuse of power': 3, 'corrupt officer': 3,
      'officer demanded money': 3, 'official demanded money': 3, 'asked for bribe': 3,
      'demanding bribe': 3, 'kickback': 3, 'illegal fee': 3, 'extra money demanded': 3,
      'harassment by officer': 3, 'authority abuse': 3, 'bribe': 3, 'bribery': 3,
      'pay money': 1, 'commission': 1, 'threat': 1, 'corruption': 2
    };

    const policyDict = {
      'no accessibility': 3, 'accessibility problem': 3, 'wheelchair access': 3, 'wheelchair ramp': 3,
      'no ramp': 3, 'lack of ramp': 3, 'urban planning': 3, 'planning issue': 3,
      'policy issue': 3, 'policy failure': 3, 'policy loophole': 3, 'systemic problem': 3,
      'systemic issue': 3, 'city planning': 2, 'poor planning': 3, 'infrastructure planning': 2,
      'zoning issue': 3, 'zoning problem': 3, 'unsafe urban design': 3, 'lack of accessibility': 3,
      'public accessibility': 2, 'civic planning': 2, 'planning failure': 3,
      'lack of pedestrian infrastructure': 3, 'missing pedestrian crossing': 3,
      'missing accessibility facility': 3, 'barrier-free access': 3, 'universal access': 2
    };

    const corruptionResult = this._scoreText(textToClassify, corruptionDict);
    const adminResult = this._scoreText(textToClassify, adminDict);
    const policyResult = this._scoreText(textToClassify, policyDict);

    // Rule threshold is 2 points (either a strong phrase or multiple weak keywords)
    const threshold = 2;
    let selectedCategory = null;
    let maxScore = 0;
    let finalMatched = [];

    // Evaluate in priority order: CORRUPTION > ADMIN > POLICY
    if (corruptionResult.score >= threshold) {
      selectedCategory = 'CORRUPTION_ABUSE';
      maxScore = corruptionResult.score;
      finalMatched = corruptionResult.matchedPhrases;
    } else if (adminResult.score >= threshold) {
      selectedCategory = 'ADMINISTRATIVE';
      maxScore = adminResult.score;
      finalMatched = adminResult.matchedPhrases;
    } else if (policyResult.score >= threshold) {
      selectedCategory = 'POLICY_SYSTEMIC';
      maxScore = policyResult.score;
      finalMatched = policyResult.matchedPhrases;
    }

    if (selectedCategory) {
      logger.info(`HybridRouter: Classified as ${selectedCategory} (Score: ${maxScore}) via keyword_rule. Matched: [${finalMatched.join(', ')}]`);
      return {
        category: selectedCategory,
        method: 'keyword_rule',
        confidence: null
      };
    }

    // --- 2. DISTILBERT FALLBACK ---
    try {
      const pythonScript = path.join(__dirname, '../../../ml_project/src/classify_grievance.py');
      
      const stdout = execFileSync('python', [pythonScript, textToClassify], {
        encoding: 'utf-8',
        maxBuffer: 10 * 1024 * 1024
      });
      
      const result = JSON.parse(stdout.trim());
      
      if (result.error) {
        logger.error(`Python ML Error: ${result.error}`);
        return { category: 'INFRASTRUCTURE_SAFETY', method: 'distilbert', confidence: 0 };
      }

      // Map Chicago 311 ML forecasting categories to CivicKural categories
      const categoryMapping = {
        'tree_trims': 'INFRASTRUCTURE_SAFETY',
        'pot_holes_reported': 'INFRASTRUCTURE_SAFETY',
        'street_lights_all_out': 'INFRASTRUCTURE_SAFETY',
        'abandoned_vehicles': 'SERVICE_DELIVERY',
        'graffiti_removal': 'SERVICE_DELIVERY',
        'rodent_baiting': 'SANITATION_HYGIENE',
        'garbage_carts': 'SANITATION_HYGIENE',
        'sanitation_code_violations': 'SANITATION_HYGIENE',
        'street_cut_complaints': 'INFRASTRUCTURE_SAFETY',
        'alley_light_out': 'INFRASTRUCTURE_SAFETY'
      };
      
      const mappedCategory = categoryMapping[result.category] || 'SERVICE_DELIVERY';
      logger.info(`HybridRouter: Classified as ${result.category} (Mapped to: ${mappedCategory}) (Confidence: ${result.confidence}) via distilbert.`);
      result.category = mappedCategory;
      
      return result;
      
    } catch (error) {
      logger.error(`Error calling ML Categorization: ${error.message}`);
      return { category: 'INFRASTRUCTURE_SAFETY', method: 'distilbert', confidence: 0 };
    }
  }
}

module.exports = AiCategorizationService;
