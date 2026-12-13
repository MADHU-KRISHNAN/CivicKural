const path = require('path');
const { execFileSync } = require('child_process');
const Report = require('../models/Report');
const HotspotCluster = require('../models/HotspotCluster');
const NotificationService = require('./notificationService');
const AiCategorizationService = require('./AiCategorizationService');
const logger = require('../config/logger');

const HOTSPOT_SCRIPT_PATH = path.join(__dirname, '../../../ml_project/src/hotspot_clustering.py');
const TERMINAL_STATUSES = new Set(['Resolved', 'Closed', 'Rejected']);
const VALID_WINDOWS = new Set([7, 30, 90]);

const DEFAULT_CATEGORY_DEPT = {
  SANITATION_HYGIENE: 'Sanitation Board',
  SERVICE_DELIVERY: 'Electrical & Lighting Cell',
  INFRASTRUCTURE_SAFETY: 'Public Works Dept (PWD)',
  ADMINISTRATIVE: 'Public Relations & Grievance Cell',
  CORRUPTION_ABUSE: 'Vigilance & Anti-Corruption Bureau',
  POLICY_SYSTEMIC: 'Public Works Dept (PWD)',
};

function normalizeWindowDays(raw) {
  const num = parseInt(raw, 10);
  return VALID_WINDOWS.has(num) ? num : 30;
}

function getCoordinates(report) {
  const coords = report?.location?.coordinates;
  if (Array.isArray(coords) && coords.length >= 2) {
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      !(lat === 0 && lng === 0) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return { lat, lng };
    }
  }
  return null;
}

function computeRiskScore(reportCount, extraConfirmations, avgPriority, unresolvedCount, breachedCount) {
  const volumeComponent = Math.min(100.0, reportCount * 16.0 + extraConfirmations * 6.0);
  const priorityComponent = Math.max(0.0, Math.min(100.0, Number(avgPriority) || 50));
  const unresolvedRatio = (unresolvedCount / Math.max(1, reportCount)) * 100.0;
  const breachComponent = Math.min(100.0, breachedCount * 40.0);

  const raw =
    0.3 * volumeComponent +
    0.35 * priorityComponent +
    0.15 * unresolvedRatio +
    0.2 * breachComponent;

  const riskScore = parseFloat(Math.max(0.0, Math.min(100.0, raw)).toFixed(2));
  let severity = 'MODERATE';
  if (riskScore >= 75) severity = 'CRITICAL';
  else if (riskScore >= 55) severity = 'HIGH';
  return { riskScore, severity };
}

function modeString(values, fallback) {
  const counts = new Map();
  for (const val of values) {
    const trimmed = String(val || '').trim();
    if (!trimmed) continue;
    counts.set(trimmed, (counts.get(trimmed) || 0) + 1);
  }
  let best = fallback;
  let bestCount = -1;
  for (const [k, v] of counts.entries()) {
    if (v > bestCount) {
      best = k;
      bestCount = v;
    }
  }
  return best;
}

/**
 * Pure-JavaScript weighted Haversine DBSCAN fallback when Python is unavailable or times out.
 */
function runJsDbscanFallback(reports, { epsMeters = 150, minSamples = 3 } = {}) {
  const validByCat = new Map();

  for (const rep of reports) {
    const coords = getCoordinates(rep);
    if (!coords) continue;
    const cat = String(rep.category || 'GENERAL');
    if (!validByCat.has(cat)) validByCat.set(cat, []);
    validByCat.get(cat).push({
      ...rep,
      _lat: coords.lat,
      _lng: coords.lng,
      _weight: 1 + Number(rep.multiCitizenConfirmations || 0),
    });
  }

  const clusters = [];

  for (const [category, pts] of validByCat.entries()) {
    const n = pts.length;
    const visited = new Array(n).fill(false);
    const labels = new Array(n).fill(-1);
    let clusterIdx = 0;

    const regionQuery = (idx) => {
      const neighbors = [];
      const p = pts[idx];
      for (let j = 0; j < n; j++) {
        const d = AiCategorizationService.calculateHaversineDistance(
          p._lat,
          p._lng,
          pts[j]._lat,
          pts[j]._lng
        );
        if (d <= epsMeters) neighbors.push(j);
      }
      return neighbors;
    };

    const neighborWeight = (indices) =>
      indices.reduce((sum, idx) => sum + pts[idx]._weight, 0);

    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      visited[i] = true;
      const neighbors = regionQuery(i);
      if (neighborWeight(neighbors) < minSamples) {
        labels[i] = -1;
        continue;
      }

      const cid = clusterIdx++;
      labels[i] = cid;
      const queue = [...neighbors];
      const inQueue = new Set(queue);

      while (queue.length > 0) {
        const curr = queue.shift();
        if (!visited[curr]) {
          visited[curr] = true;
          const currNeighbors = regionQuery(curr);
          if (neighborWeight(currNeighbors) >= minSamples) {
            for (const nb of currNeighbors) {
              if (!inQueue.has(nb)) {
                queue.push(nb);
                inQueue.add(nb);
              }
            }
          }
        }
        if (labels[curr] === -1) {
          labels[curr] = cid;
        }
      }
    }

    const grouped = new Map();
    for (let i = 0; i < n; i++) {
      if (labels[i] === -1) continue;
      if (!grouped.has(labels[i])) grouped.set(labels[i], []);
      grouped.get(labels[i]).push(pts[i]);
    }

    for (const members of grouped.values()) {
      const centroidLat = parseFloat(
        (members.reduce((s, m) => s + m._lat, 0) / members.length).toFixed(6)
      );
      const centroidLng = parseFloat(
        (members.reduce((s, m) => s + m._lng, 0) / members.length).toFixed(6)
      );

      let maxDist = 0;
      for (const m of members) {
        const d = AiCategorizationService.calculateHaversineDistance(
          centroidLat,
          centroidLng,
          m._lat,
          m._lng
        );
        if (d > maxDist) maxDist = d;
      }
      const radiusMeters = parseFloat(Math.max(75, maxDist).toFixed(1));

      const reportCount = members.length;
      const extraConfirmations = members.reduce(
        (s, m) => s + Number(m.multiCitizenConfirmations || 0),
        0
      );
      const totalConfirmations = reportCount + extraConfirmations;
      const unresolvedCount = members.filter((m) => !TERMINAL_STATUSES.has(m.status)).length;
      const breachedCount = members.filter(
        (m) => Boolean(m.sla?.isBreached) && !TERMINAL_STATUSES.has(m.status)
      ).length;

      const avgPriorityScore = parseFloat(
        (
          members.reduce((s, m) => s + (Number(m.priorityScore) || 50), 0) /
          Math.max(1, reportCount)
        ).toFixed(2)
      );

      const { riskScore, severity } = computeRiskScore(
        reportCount,
        extraConfirmations,
        avgPriorityScore,
        unresolvedCount,
        breachedCount
      );

      const tier2 = modeString(
        members.map((m) => m.tier2 || m.assignedDepartment),
        DEFAULT_CATEGORY_DEPT[category] || 'Municipal Operations'
      );
      const addressLabel = modeString(
        members.map((m) => m.location?.address || m.address),
        `${centroidLat.toFixed(4)}, ${centroidLng.toFixed(4)}`
      );

      clusters.push({
        clusterId: `hs_${category.toLowerCase()}_${centroidLat.toFixed(4)}_${centroidLng.toFixed(4)}`,
        category,
        tier2,
        centroid: { latitude: centroidLat, longitude: centroidLng },
        addressLabel,
        radiusMeters,
        reportCount,
        totalConfirmations,
        unresolvedCount,
        breachedCount,
        avgPriorityScore,
        riskScore,
        severity,
        reportIds: members.map((m) => String(m._id || m.id || m.reportId)),
      });
    }
  }

  clusters.sort((a, b) => b.riskScore - a.riskScore || b.reportCount - a.reportCount);
  return clusters;
}

function serializeReportsForClustering(reports) {
  return reports.map((r) => ({
    _id: String(r._id),
    reportId: r.reportId,
    category: r.category,
    tier2: r.tier2,
    location: r.location,
    status: r.status,
    priority: r.priority,
    priorityScore: r.priorityScore,
    multiCitizenConfirmations: r.multiCitizenConfirmations || 0,
    sla: r.sla ? { isBreached: Boolean(r.sla.isBreached) } : { isBreached: false },
  }));
}

class HotspotService {
  /**
   * Run DBSCAN spatial clustering on active window reports, persist snapshot in HotspotCluster,
   * and dispatch proactive Tier-2 supervisor alerts for high-risk hotspots.
   */
  static async refreshHotspots({
    windowDays = 30,
    epsMeters = 150,
    minSamples = 3,
    suppressAlerts = false,
  } = {}) {
    const normalizedWindow = normalizeWindowDays(windowDays);
    const cutoff = new Date(Date.now() - normalizedWindow * 24 * 3600 * 1000);

    const reports = await Report.find({
      status: { $ne: 'Rejected' },
      createdAt: { $gte: cutoff },
    })
      .select(
        'reportId category tier2 location status priority priorityScore multiCitizenConfirmations sla createdAt'
      )
      .lean();

    let clusters = [];
    let engineSource = 'python_dbscan';

    try {
      const payload = JSON.stringify({
        reports: serializeReportsForClustering(reports),
        epsMeters,
        minSamples,
        partitionByCategory: true,
      });

      const timeoutMs = parseInt(process.env.HOTSPOT_ML_TIMEOUT_MS, 10) || 15000;
      const stdout = execFileSync('python', [HOTSPOT_SCRIPT_PATH], {
        input: payload,
        encoding: 'utf-8',
        timeout: timeoutMs,
        maxBuffer: 10 * 1024 * 1024,
      });

      const parsed = JSON.parse((stdout || '').trim() || '{}');
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      clusters = Array.isArray(parsed.clusters) ? parsed.clusters : [];
    } catch (err) {
      logger.warn(`Python DBSCAN hotspot clustering fallback triggered: ${err.message}`);
      engineSource = 'js_fallback';
      clusters = runJsDbscanFallback(reports, { epsMeters, minSamples });
    }

    const computedAt = new Date();
    await HotspotCluster.deleteMany({ windowDays: normalizedWindow });

    let savedClusters = [];
    if (clusters.length > 0) {
      const docs = clusters.map((c) => ({
        ...c,
        windowDays: normalizedWindow,
        epsMeters,
        minSamples,
        engineSource,
        computedAt,
      }));
      savedClusters = await HotspotCluster.insertMany(docs);
    }

    // Proactive Tier-2 Supervisor Alerts (deduped weekly)
    let alertsCreated = 0;
    if (!suppressAlerts && savedClusters.length > 0) {
      const EscalationCronService = require('./escalationCron');
      for (const cluster of savedClusters) {
        const shouldAlert =
          cluster.riskScore >= 70 || cluster.reportCount >= 4 || cluster.breachedCount >= 2;
        if (!shouldAlert) continue;

        try {
          const supervisor = await EscalationCronService.resolveSupervisor({
            category: cluster.category,
            tier2: cluster.tier2,
          });
          if (supervisor) {
            const alertRes = await NotificationService.notifyHotspotAlert(
              cluster,
              supervisor,
              computedAt
            );
            alertsCreated += alertRes.filter((r) => r?.created).length;
          }
        } catch (alertErr) {
          logger.warn(`Hotspot supervisor alert failed (${cluster.clusterId}): ${alertErr.message}`);
        }
      }
    }

    logger.info(
      `📍 Hotspot refresh complete (${normalizedWindow}d, ${engineSource}): ${savedClusters.length} clusters, ${alertsCreated} new supervisor alert(s)`
    );

    return {
      windowDays: normalizedWindow,
      epsMeters,
      minSamples,
      engineSource,
      computedAt,
      alertsCreated,
      clusters: savedClusters,
    };
  }

  /**
   * Read cached hotspots for a time window (or refresh if requested / empty), applying role-based field visibility.
   */
  static async getHotspots({ windowDays = 30, category, refresh = false, userRole = 'citizen' } = {}) {
    const normalizedWindow = normalizeWindowDays(windowDays);

    let clusters = await HotspotCluster.find({ windowDays: normalizedWindow })
      .sort({ riskScore: -1, reportCount: -1 })
      .lean();

    if (refresh || clusters.length === 0) {
      const refreshed = await HotspotService.refreshHotspots({ windowDays: normalizedWindow });
      clusters = refreshed.clusters.map((c) => (typeof c.toJSON === 'function' ? c.toJSON() : c));
    }

    if (category && category !== 'All') {
      clusters = clusters.filter((c) => c.category === category);
    }

    const isPrivileged = userRole === 'admin' || userRole === 'staff' || userRole === 'moderator';

    const shaped = clusters.map((c) => {
      const base = {
        id: c.id || String(c._id),
        clusterId: c.clusterId,
        windowDays: c.windowDays,
        category: c.category,
        tier2: c.tier2,
        centroid: c.centroid,
        addressLabel: c.addressLabel,
        radiusMeters: c.radiusMeters,
        reportCount: c.reportCount,
        totalConfirmations: c.totalConfirmations,
        unresolvedCount: c.unresolvedCount,
        breachedCount: c.breachedCount,
        avgPriorityScore: c.avgPriorityScore,
        riskScore: c.riskScore,
        severity: c.severity,
        engineSource: c.engineSource,
        computedAt: c.computedAt,
      };
      if (isPrivileged) {
        return { ...base, reportIds: c.reportIds || [] };
      }
      return base;
    });

    return {
      windowDays: normalizedWindow,
      count: shaped.length,
      clusters: shaped,
    };
  }
}

module.exports = HotspotService;
module.exports.runJsDbscanFallback = runJsDbscanFallback;
module.exports.computeRiskScore = computeRiskScore;
