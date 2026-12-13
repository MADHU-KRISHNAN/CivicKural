const Report = require('../models/Report');
const TrustScoreService = require('./TrustScoreService');
const aiPipeline = require('./aiPipeline');
const SlaEngineService = require('./slaEngineService');

class ReportService {
  /**
   * Processes a new report submission, applying multi-citizen clustering
   * and updating Trust Scores, Priority Scores, and SLAs accordingly.
   */
  static async processReportSubmission(reportData, reqUser) {
    const citizenId = reqUser ? (reqUser.id || reqUser._id) : null;

    // 1. Check for nearby identical complaints (within 50 meters, same category, not resolved)
    if (reportData.location && reportData.location.coordinates && reportData.location.coordinates.length === 2 && citizenId) {
      const longitude = reportData.location.coordinates[0];
      const latitude = reportData.location.coordinates[1];

      const seventyTwoHoursAgo = new Date(Date.now() - 72 * 60 * 60 * 1000);

      const nearbyCluster = await Report.findOne({
        createdAt: { $gte: seventyTwoHoursAgo },
        location: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [parseFloat(longitude), parseFloat(latitude)],
            },
            $maxDistance: 50, // meters
          },
        },
        category: reportData.category,
        status: { $nin: ['Resolved', 'Closed', 'Rejected'] },
      });

      if (nearbyCluster && nearbyCluster.citizenId && nearbyCluster.citizenId.toString() !== citizenId.toString()) {
        // Multi-citizen validation triggered!
        const isSecondSubmission = (nearbyCluster.multiCitizenConfirmations || 0) === 0;
        const boost = isSecondSubmission ? 0.07 : 0.06;
        const updatedTrustScore = Math.min(1.0, (nearbyCluster.trustScore || 0.5) + boost);

        nearbyCluster.trustScore = parseFloat(updatedTrustScore.toFixed(2));
        nearbyCluster.multiCitizenConfirmations = (nearbyCluster.multiCitizenConfirmations || 0) + 1;
        nearbyCluster.upvotes = (nearbyCluster.upvotes || 0) + 1;
        nearbyCluster.secondaryReporters = nearbyCluster.secondaryReporters || [];
        nearbyCluster.secondaryReporters.push(citizenId);

        // Recalculate dynamic Priority Score
        const updatedScores = aiPipeline.calculatePriorityScore({
          title: nearbyCluster.title,
          description: nearbyCluster.description,
          category: nearbyCluster.category,
          upvotes: nearbyCluster.upvotes,
          latitude: nearbyCluster.location?.coordinates ? nearbyCluster.location.coordinates[1] : 0,
          longitude: nearbyCluster.location?.coordinates ? nearbyCluster.location.coordinates[0] : 0,
        });
        nearbyCluster.priorityScore = updatedScores.priorityScore;
        if (!nearbyCluster.sla?.isBreached && updatedScores.suggestedPriority) {
          nearbyCluster.priority = updatedScores.suggestedPriority;
        }

        nearbyCluster.interactionHistory = nearbyCluster.interactionHistory || [];
        nearbyCluster.interactionHistory.push({
          actorRole: 'citizen',
          actorId: citizenId,
          actorName: reqUser?.name || 'Citizen',
          action: 'Multi-Citizen Confirmation Merged',
          message: `Nearby duplicate report merged. Trust Score boosted to ${Math.round(nearbyCluster.trustScore * 100)}%.`,
          timestamp: new Date(),
        });

        // Dynamically recalculate SLA on Trust/Upvote boost
        try {
          SlaEngineService.recalculateSla(nearbyCluster, {
            reason: 'Multi-Citizen Cluster Merge',
            actorRole: 'system',
            actorName: 'SLA Engine',
          });
        } catch (slaErr) {
          console.warn('Cluster merge SLA recalculation failed:', slaErr.message);
        }

        await nearbyCluster.save();
        await nearbyCluster.populate('citizenId', 'name email');

        return {
          isMerged: true,
          message: 'Report merged with existing issue cluster. Trust Score boosted!',
          primaryReportId: nearbyCluster._id,
          newTrustScore: nearbyCluster.trustScore,
          report: nearbyCluster,
        };
      }
    }

    // 2. Otherwise, calculate single-reporter base Trust Score
    const trustResult = await TrustScoreService.calculateBaseTrustScore(
      {
        hasPhoto: reportData.photos && reportData.photos.length > 0,
        photoExif: reportData.photoExif || null,
        hasVoice: Boolean(
          reportData.audioTranscript ||
            (reportData.description && reportData.description.includes('[🎤 Voice Note Attached]'))
        ),
        latitude: reportData.location?.coordinates?.[1],
        longitude: reportData.location?.coordinates?.[0],
        title: reportData.title,
        description: reportData.description,
        mockAiGenerated: reportData.mockAiGenerated,
        mockStockPhoto: reportData.mockStockPhoto,
        mockImageToTextMatch: reportData.mockImageToTextMatch,
      },
      reqUser
    );

    reportData.trustScore = trustResult.trustScoreDecimal;
    reportData.trustTier = trustResult.trustTier;
    reportData.trustPillarBreakdown = trustResult.breakdown;
    reportData.isSuspiciousImage = trustResult.isSuspiciousImage;
    reportData.imageAuthenticity = trustResult.imageAuthenticity;
    if (trustResult.trustTier === 'LOW_TRUST_SPAM') {
      reportData.status = 'Rejected';
    } else {
      reportData.status = 'Submitted';
    }

    reportData.citizenId = citizenId;

    // Process through AI Pipeline
    let nearbyReports = [];
    try {
      if (reportData.location && reportData.location.coordinates) {
        nearbyReports = await Report.findNearby(
          reportData.location.coordinates[0],
          reportData.location.coordinates[1],
          200
        ).select('+vectorEmbedding');
      }
    } catch (e) {
      nearbyReports = await Report.find().limit(20).select('+vectorEmbedding');
    }

    const aiResult = aiPipeline.processReport(
      {
        title: reportData.title,
        description: reportData.description,
        category: reportData.category,
        photos: reportData.photos || [],
        location: reportData.location,
      },
      nearbyReports
    );

    reportData.tier1 = aiResult.tier1 || reportData.tier1;
    reportData.tier2 = aiResult.tier2 || reportData.tier2;
    reportData.tier3 = aiResult.tier3 || reportData.tier3;
    reportData.priorityScore = aiResult.priorityScore || reportData.priorityScore;
    reportData.vectorEmbedding = aiResult.vectorEmbedding;
    reportData.isDuplicate = aiResult.isDuplicate;
    reportData.masterTicketId = aiResult.masterTicketId;
    reportData.aiSuggestions = aiResult.aiSuggestions;

    if (aiResult.aiSuggestions?.suggestedPriority) {
      reportData.priority = aiResult.aiSuggestions.suggestedPriority;
    }

    const report = await Report.create(reportData);

    // === SLA Forecast Calculation ===
    try {
      const slaResult = SlaEngineService.calculateSla(report, reqUser);
      report.sla = {
        baseHours: slaResult.baseHours,
        forecastedHours: slaResult.forecastedHours,
        expectedResolutionDate: slaResult.expectedResolutionDate,
        isBreached: false,
        escalationLevel: 0,
      };
      await report.save();
    } catch (slaErr) {
      console.warn('SLA calculation failed, using defaults:', slaErr.message);
    }

    // If aiPipeline duplicate detected, increment upvotes on master ticket and recalculate priority + SLA
    if (aiResult.isDuplicate && aiResult.masterTicketId) {
      const masterTicket = await Report.findById(aiResult.masterTicketId);
      if (masterTicket) {
        masterTicket.upvotes = (masterTicket.upvotes || 0) + 1;

        const updatedScores = aiPipeline.calculatePriorityScore({
          title: masterTicket.title,
          description: masterTicket.description,
          category: masterTicket.category,
          upvotes: masterTicket.upvotes,
          latitude: masterTicket.location?.coordinates ? masterTicket.location.coordinates[1] : 0,
          longitude: masterTicket.location?.coordinates ? masterTicket.location.coordinates[0] : 0,
        });

        masterTicket.priorityScore = updatedScores.priorityScore;
        if (!masterTicket.sla?.isBreached && updatedScores.suggestedPriority) {
          masterTicket.priority = updatedScores.suggestedPriority;
        }

        try {
          SlaEngineService.recalculateSla(masterTicket, {
            reason: 'Semantic Duplicate Linked',
            actorRole: 'system',
            actorName: 'SLA Engine',
          });
        } catch (slaErr) {
          console.warn('Master ticket SLA recalculation failed:', slaErr.message);
        }

        await masterTicket.save();
      }
    }

    await report.populate('citizenId', 'name email');

    return {
      isMerged: false,
      message: 'New report created successfully',
      report,
    };
  }
}

module.exports = ReportService;
