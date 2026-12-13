const Report = require('../models/Report');
const AiCategorizationService = require('./AiCategorizationService');

const EDITING_SOFTWARE_REGEX = /(photoshop|gimp|canva|lightroom|midjourney|dall-?e|stable\s*diffusion|snapseed|picsart)/i;

class TrustScoreService {
  /**
   * Compute historical reputation metrics for a citizen from existing MongoDB reports.
   */
  static async getCitizenReputation(reqUser) {
    const citizenId = reqUser ? (reqUser.id || reqUser._id) : null;
    if (!citizenId) {
      return { isAuthenticated: false, userSubmissionCount: 0, userResolutionRatio: 0.5 };
    }

    try {
      const [totalCount, rejectedCount] = await Promise.all([
        Report.countDocuments({ citizenId }),
        Report.countDocuments({ citizenId, status: 'Rejected' }),
      ]);

      if (totalCount === 0) {
        return { isAuthenticated: true, userSubmissionCount: 0, userResolutionRatio: 0.8 };
      }

      const validRatio = (totalCount - rejectedCount) / totalCount;
      return {
        isAuthenticated: true,
        userSubmissionCount: totalCount,
        userResolutionRatio: parseFloat(validRatio.toFixed(2)),
      };
    } catch {
      return { isAuthenticated: true, userSubmissionCount: 0, userResolutionRatio: 0.8 };
    }
  }

  /**
   * Calculates the base trust score using:
   * - Real extracted EXIF metadata (from upload.js via exifr)
   * - Real citizen account reputation
   * - Geolocation & multimodal consistency
   * - Explicit forensic/test flags clearly separated from real signals
   */
  static async calculateBaseTrustScore(newReport, reqUser) {
    const reputation = await TrustScoreService.getCitizenReputation(reqUser);

    const photoExif = newReport.photoExif || null;
    const hasPhoto = Boolean(newReport.hasPhoto);
    const hasExifData = Boolean(photoExif && photoExif.hasExifData);
    const exifTimestamp = photoExif?.exifTimestamp || null;
    const exifLat = typeof photoExif?.exifLat === 'number' ? photoExif.exifLat : null;
    const exifLng = typeof photoExif?.exifLng === 'number' ? photoExif.exifLng : null;
    const cameraModel = photoExif?.cameraModel || null;
    const software = photoExif?.software || null;
    const extractionSource = photoExif?.extractionSource || 'none';

    // 1. Unified 4-pillar Trust Score (0 - 100)
    const trustResult = AiCategorizationService.calculateTrustScore({
      hasExifData,
      exifTimestamp,
      submissionTimestamp: new Date(),
      deviceLat: parseFloat(newReport.latitude) || 0,
      deviceLng: parseFloat(newReport.longitude) || 0,
      exifLat,
      exifLng,
      isAuthenticated: reputation.isAuthenticated,
      userSubmissionCount: reputation.userSubmissionCount,
      userResolutionRatio: reputation.userResolutionRatio,
      hasVoiceNote: Boolean(newReport.hasVoice),
      title: newReport.title || '',
      description: newReport.description || '',
    });

    let finalTrustScore = trustResult.trustScore;
    let isSuspiciousImage = false;
    const authenticityFlags = [];
    let authenticityScore = 100;

    // 2. Real EXIF Forensic Signals
    if (hasPhoto && hasExifData) {
      authenticityFlags.push('EXIF_VERIFIED');
      if (trustResult.exifGeoDistanceMeters !== null) {
        if (trustResult.exifGeoDistanceMeters <= 500) {
          authenticityFlags.push('EXIF_GPS_MATCH');
        } else {
          authenticityFlags.push('EXIF_GPS_MISMATCH');
          finalTrustScore -= 10;
          authenticityScore -= 25;
        }
      }
    } else if (hasPhoto && !hasExifData) {
      authenticityFlags.push('METADATA_MISSING');
      finalTrustScore -= 5;
      authenticityScore -= 15;
    } else {
      authenticityFlags.push('NO_PHOTO_ATTACHED');
      authenticityScore = 50;
    }

    if (software && EDITING_SOFTWARE_REGEX.test(software)) {
      isSuspiciousImage = true;
      authenticityFlags.push('SOFTWARE_EDITED');
      finalTrustScore -= 15;
      authenticityScore -= 25;
    }

    // 3. Explicit Test / Mock Forensic Flags (isolated from real EXIF extraction)
    const isAiGenerated = Boolean(newReport.mockAiGenerated);
    const isWebDuplicate = Boolean(newReport.mockStockPhoto);

    if (isAiGenerated) {
      isSuspiciousImage = true;
      authenticityFlags.push('AI_SYNTHETIC_FLAG');
      finalTrustScore -= 40;
      authenticityScore -= 80;
    } else if (isWebDuplicate) {
      isSuspiciousImage = true;
      authenticityFlags.push('WEB_DUPLICATE_FLAG');
      finalTrustScore -= 35;
      authenticityScore -= 70;
    }

    if (newReport.mockImageToTextMatch) {
      authenticityFlags.push('IMAGE_TEXT_MATCH');
      finalTrustScore += 10;
    }

    // Apply Caps for suspicious/synthetic imagery
    if (isAiGenerated) {
      finalTrustScore = Math.min(finalTrustScore, 20.0);
    } else if (isWebDuplicate || isSuspiciousImage) {
      finalTrustScore = Math.min(finalTrustScore, 30.0);
    }

    // Clamp to [0, 100]
    finalTrustScore = Math.max(0, Math.min(100, Math.round(finalTrustScore)));
    const trustScoreDecimal = parseFloat((finalTrustScore / 100.0).toFixed(2));

    let trustTier = 'STANDARD';
    if (finalTrustScore >= 80.0) {
      trustTier = 'HIGH_INTEGRITY';
    } else if (finalTrustScore < 50.0) {
      trustTier = 'LOW_TRUST_SPAM';
    }

    const imageAuthenticity = {
      hasExifData,
      isAiGenerated,
      isWebDuplicate,
      authenticityScore: Math.max(0, Math.min(100, authenticityScore)),
      flags: authenticityFlags,
      cameraModel: cameraModel || undefined,
      extractionSource,
    };

    return {
      trustScore: finalTrustScore,
      trustScoreDecimal,
      trustTier,
      breakdown: trustResult.breakdown,
      isSuspiciousImage,
      imageAuthenticity,
    };
  }
}

module.exports = TrustScoreService;
