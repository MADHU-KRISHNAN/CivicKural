import React, { useState, useMemo } from 'react';
import { Issue, HotspotCluster } from '../services/api';
import { useTranslation } from '../i18n';

interface MapViewProps {
  issues: Issue[];
  hotspots?: HotspotCluster[];
  showHotspots?: boolean;
  onToggleHotspots?: () => void;
  onSelectIssue?: (issue: Issue) => void;
  onSelectHotspot?: (cluster: HotspotCluster) => void;
}

export const MapView: React.FC<MapViewProps> = ({
  issues,
  hotspots = [],
  showHotspots: controlledShowHotspots,
  onToggleHotspots,
  onSelectIssue,
  onSelectHotspot,
}) => {
  const { t, tCategory } = useTranslation();
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotCluster | null>(null);
  const [hoveredHotspotId, setHoveredHotspotId] = useState<string | null>(null);
  const [internalShowHotspots, setInternalShowHotspots] = useState<boolean>(true);
  const [filterPriority, setFilterPriority] = useState<'All' | 'High' | 'Medium' | 'Resolved'>('All');

  const showHotspots =
    controlledShowHotspots !== undefined ? controlledShowHotspots : internalShowHotspots;

  const handleToggleHotspots = () => {
    if (onToggleHotspots) {
      onToggleHotspots();
    } else {
      setInternalShowHotspots((v) => !v);
    }
  };

  // Filter issues for map
  const displayIssues = issues.filter((i) => {
    const pScore = i.priorityScore || (i.priority === 'Critical' ? 85 : i.priority === 'High' ? 65 : 40);
    if (filterPriority === 'High') return pScore >= 70 && i.status !== 'Resolved';
    if (filterPriority === 'Medium') return pScore >= 40 && pScore < 70 && i.status !== 'Resolved';
    if (filterPriority === 'Resolved') return i.status === 'Resolved';
    return true;
  });

  // Dynamic coordinate bounding box across both pins and hotspot centroids
  const bounds = useMemo(() => {
    const lats: number[] = [];
    const lngs: number[] = [];

    displayIssues.forEach((i) => {
      const lat = i.location?.latitude;
      const lng = i.location?.longitude;
      if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
        lats.push(lat);
        lngs.push(lng);
      }
    });

    if (showHotspots) {
      hotspots.forEach((h) => {
        const lat = h.centroid?.latitude;
        const lng = h.centroid?.longitude;
        if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
          lats.push(lat);
          lngs.push(lng);
        }
      });
    }

    if (lats.length === 0 || lngs.length === 0) {
      return { minLat: 28.59, maxLat: 28.64, minLng: 77.18, maxLng: 77.24 };
    }

    const rawMinLat = Math.min(...lats);
    const rawMaxLat = Math.max(...lats);
    const rawMinLng = Math.min(...lngs);
    const rawMaxLng = Math.max(...lngs);

    const latPad = Math.max(0.008, (rawMaxLat - rawMinLat) * 0.18);
    const lngPad = Math.max(0.008, (rawMaxLng - rawMinLng) * 0.18);

    return {
      minLat: rawMinLat - latPad,
      maxLat: rawMaxLat + latPad,
      minLng: rawMinLng - lngPad,
      maxLng: rawMaxLng + lngPad,
    };
  }, [displayIssues, hotspots, showHotspots]);

  const projectCoord = (lat: number, lng: number, jitterIndex = 0) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      const x = 15 + ((jitterIndex * 17) % 70);
      const y = 20 + ((jitterIndex * 23) % 60);
      return { xPct: x, yPct: y };
    }
    const lngSpan = Math.max(0.001, bounds.maxLng - bounds.minLng);
    const latSpan = Math.max(0.001, bounds.maxLat - bounds.minLat);

    const xNorm = ((lng - bounds.minLng) / lngSpan) * 76 + 12;
    const yNorm = (1 - (lat - bounds.minLat) / latSpan) * 72 + 12;

    return {
      xPct: Math.min(92, Math.max(8, xNorm)),
      yPct: Math.min(86, Math.max(10, yNorm)),
    };
  };

  const getMarkerColor = (issue: Issue) => {
    if (issue.status === 'Resolved') return '#16a34a';
    const score = issue.priorityScore || (issue.priority === 'Critical' ? 85 : issue.priority === 'High' ? 65 : 40);
    if (score >= 70) return '#dc2626';
    if (score >= 40) return '#d97706';
    return 'var(--color-primary)';
  };

  const getHotspotColors = (severity: HotspotCluster['severity']) => {
    if (severity === 'CRITICAL') {
      return { fill: 'rgba(220, 38, 38, 0.24)', stroke: '#dc2626', badge: '#dc2626' };
    }
    if (severity === 'HIGH') {
      return { fill: 'rgba(217, 119, 6, 0.24)', stroke: '#d97706', badge: '#d97706' };
    }
    return { fill: 'rgba(234, 179, 8, 0.24)', stroke: '#ca8a04', badge: '#ca8a04' };
  };

  const activeHotspot =
    selectedHotspot || hotspots.find((h) => h.clusterId === hoveredHotspotId) || null;

  return (
    <div style={{ backgroundColor: 'var(--color-slate-100)', borderRadius: '16px', border: '1px solid var(--color-slate-300)', overflow: 'hidden', color: 'var(--color-slate-900)' }}>
      {/* Map Control Bar */}
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-slate-300)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '20px' }}>🗺️</span>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--color-slate-900)' }}>{t('map.title')}</h3>
            <span style={{ fontSize: '12px', color: 'var(--color-slate-600)' }}>{t('map.subtitle')}</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          {hotspots.length > 0 && (
            <button
              type="button"
              onClick={handleToggleHotspots}
              style={{
                border: '1px solid #cbd5e1',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                backgroundColor: showHotspots ? '#fee2e2' : '#ffffff',
                color: showHotspots ? '#b91c1c' : '#475569',
              }}
            >
              🔥 {showHotspots ? t('hotspots.hideHotspots') : t('hotspots.showHotspots')} ({hotspots.length})
            </button>
          )}

          {/* Priority Filter Toggles */}
          <div style={{ display: 'flex', gap: '6px', background: '#ffffff', padding: '4px', borderRadius: '8px', flexWrap: 'wrap' }}>
            {(['All', 'High', 'Medium', 'Resolved'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setFilterPriority(p)}
                style={{
                  border: 'none',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  backgroundColor: filterPriority === p ? 'var(--color-primary)' : 'transparent',
                  color: filterPriority === p ? '#ffffff' : '#64748b',
                  transition: 'all 0.2s ease',
                }}
              >
                {p === 'High' ? t('map.filterHigh') : p === 'Medium' ? t('map.filterMedium') : p === 'Resolved' ? t('map.filterResolved') : t('map.filterAll')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Map Visual Canvas */}
      <div style={{ position: 'relative', height: '420px', width: '100%', backgroundColor: 'var(--color-slate-50)', backgroundImage: 'radial-gradient(#1e293b 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
        {/* Grid & Pin Glow SVG */}
        <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          <defs>
            <radialGradient id="heat-red" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#dc2626" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
            </radialGradient>
          </defs>

          <line x1="0" y1="210" x2="100%" y2="210" stroke="#1e293b" strokeDasharray="4,4" />
          <line x1="50%" y1="0" x2="50%" y2="100%" stroke="#1e293b" strokeDasharray="4,4" />

          {!showHotspots &&
            displayIssues.map((issue, idx) => {
              const pos = projectCoord(issue.location.latitude, issue.location.longitude, idx);
              const score = issue.priorityScore || 50;
              if (score >= 65 && issue.status !== 'Resolved') {
                return (
                  <circle
                    key={`heat-${issue.id}`}
                    cx={`${pos.xPct}%`}
                    cy={`${pos.yPct}%`}
                    r="50"
                    fill="url(#heat-red)"
                  />
                );
              }
              return null;
            })}
        </svg>

        {/* Interactive DBSCAN Hotspot Radius Circles */}
        {showHotspots &&
          hotspots.map((cluster) => {
            const pos = projectCoord(cluster.centroid.latitude, cluster.centroid.longitude);
            const colors = getHotspotColors(cluster.severity);
            const diameterPx = Math.min(132, Math.max(66, Math.round((cluster.radiusMeters || 75) * 0.72)));
            const isSelected = selectedHotspot?.clusterId === cluster.clusterId;

            return (
              <div
                key={cluster.clusterId}
                role="button"
                tabIndex={0}
                onMouseEnter={() => setHoveredHotspotId(cluster.clusterId)}
                onMouseLeave={() => setHoveredHotspotId((curr) => (curr === cluster.clusterId ? null : curr))}
                onClick={() => {
                  setSelectedIssue(null);
                  setSelectedHotspot(cluster);
                  if (onSelectHotspot) onSelectHotspot(cluster);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    setSelectedIssue(null);
                    setSelectedHotspot(cluster);
                    if (onSelectHotspot) onSelectHotspot(cluster);
                  }
                }}
                title={`${cluster.addressLabel} — ${t('hotspots.riskScore', { score: cluster.riskScore })}`}
                style={{
                  position: 'absolute',
                  left: `${pos.xPct}%`,
                  top: `${pos.yPct}%`,
                  width: `${diameterPx}px`,
                  height: `${diameterPx}px`,
                  transform: 'translate(-50%, -50%)',
                  borderRadius: '50%',
                  backgroundColor: colors.fill,
                  border: `${isSelected ? 3 : 2}px dashed ${colors.stroke}`,
                  boxShadow: isSelected ? `0 0 0 4px rgba(255,255,255,0.6), 0 0 22px ${colors.stroke}` : `0 0 14px ${colors.fill}`,
                  cursor: 'pointer',
                  zIndex: isSelected ? 18 : 6,
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  paddingTop: '4px',
                }}
              >
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 900,
                    background: colors.badge,
                    color: '#ffffff',
                    padding: '1px 6px',
                    borderRadius: '9999px',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {cluster.reportCount} • {Math.round(cluster.riskScore)}
                </span>
              </div>
            );
          })}

        {/* Map Legend Banner */}
        <div style={{ position: 'absolute', bottom: '14px', left: '16px', background: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(8px)', padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', display: 'flex', gap: '14px', fontSize: '11px', fontWeight: '700', zIndex: 5, flexWrap: 'wrap' }}>
          <span style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '4px' }}>{t('map.legendCritical')}</span>
          <span style={{ color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '4px' }}>{t('map.legendMedium')}</span>
          <span style={{ color: '#22c55e', display: 'flex', alignItems: 'center', gap: '4px' }}>{t('map.legendResolved')}</span>
          {showHotspots && hotspots.length > 0 && (
            <span style={{ color: '#fde047', display: 'flex', alignItems: 'center', gap: '4px' }}>
              ◯ {t('hotspots.zoneBadge')} ({hotspots.length})
            </span>
          )}
        </div>

        {/* Interactive Map Pins */}
        {displayIssues.map((issue, idx) => {
          const pos = projectCoord(issue.location.latitude, issue.location.longitude, idx);
          const color = getMarkerColor(issue);
          const isSelected = selectedIssue?.id === issue.id;

          return (
            <div
              key={issue.id}
              onClick={() => {
                setSelectedHotspot(null);
                setSelectedIssue(issue);
                if (onSelectIssue) onSelectIssue(issue);
              }}
              style={{
                position: 'absolute',
                left: `${pos.xPct}%`,
                top: `${pos.yPct}%`,
                transform: 'translate(-50%, -50%)',
                cursor: 'pointer',
                zIndex: isSelected ? 22 : 12,
                transition: 'transform 0.2s ease',
              }}
            >
              <div
                style={{
                  width: isSelected ? '32px' : '22px',
                  height: isSelected ? '32px' : '22px',
                  borderRadius: '50%',
                  backgroundColor: color,
                  border: `2px solid ${isSelected ? '#ffffff' : '#0f172a'}`,
                  boxShadow: `0 0 10px ${color}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: isSelected ? '13px' : '10px',
                  fontWeight: '900',
                  color: '#ffffff',
                }}
              >
                {issue.status === 'Resolved' ? '✓' : issue.priorityScore || (issue.priority === 'Critical' ? '!' : '•')}
              </div>
            </div>
          );
        })}

        {/* Interactive Hotspot Tooltip Popup */}
        {activeHotspot && !selectedIssue && (
          <div
            style={{
              position: 'absolute',
              bottom: '20px',
              right: '20px',
              maxWidth: '320px',
              width: '100%',
              backgroundColor: '#ffffff',
              border: `2px solid ${getHotspotColors(activeHotspot.severity).stroke}`,
              borderRadius: '12px',
              padding: '14px 16px',
              boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
              zIndex: 32,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  backgroundColor: getHotspotColors(activeHotspot.severity).badge,
                  color: '#ffffff',
                }}
              >
                {t(`hotspots.severity${activeHotspot.severity}`)} • {t('hotspots.riskScore', { score: activeHotspot.riskScore })}
              </span>
              {selectedHotspot && (
                <button
                  type="button"
                  onClick={() => setSelectedHotspot(null)}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '15px', cursor: 'pointer', padding: 0 }}
                >
                  ✕
                </button>
              )}
            </div>

            <h4 style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a', margin: '0 0 4px 0' }}>
              📍 {activeHotspot.addressLabel}
            </h4>
            <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 8px 0' }}>
              {tCategory(activeHotspot.category)} • {t('hotspots.deptLabel', { dept: activeHotspot.tier2 })}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '11px', fontWeight: 700, color: '#334155' }}>
              <span>{t('hotspots.reportsCount', { count: activeHotspot.reportCount })}</span>
              <span>•</span>
              <span style={{ color: activeHotspot.breachedCount > 0 ? '#dc2626' : '#334155' }}>
                {t('hotspots.breachedCount', { count: activeHotspot.breachedCount })}
              </span>
              <span>•</span>
              <span>{t('hotspots.radiusLabel', { meters: Math.round(activeHotspot.radiusMeters) })}</span>
            </div>
          </div>
        )}

        {/* Interactive Issue Pin Popup */}
        {selectedIssue && (
          <div
            style={{
              position: 'absolute',
              bottom: '20px',
              right: '20px',
              maxWidth: '320px',
              width: '100%',
              backgroundColor: '#ffffff',
              border: '1px solid var(--color-slate-300)',
              borderRadius: '12px',
              padding: '16px',
              boxShadow: '0 12px 30px rgba(0,0,0,0.5)',
              zIndex: 35,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  backgroundColor: getMarkerColor(selectedIssue),
                  color: '#ffffff',
                  textTransform: 'uppercase',
                }}
              >
                {t('map.popupScore', { score: selectedIssue.priorityScore || 50 })}
              </span>
              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
                style={{ background: 'none', border: 'none', color: 'var(--color-slate-600)', fontSize: '16px', cursor: 'pointer', padding: 0 }}
              >
                ✕
              </button>
            </div>

            <h4 style={{ fontSize: '14px', fontWeight: '800', color: 'var(--color-slate-900)', margin: '0 0 6px 0', lineHeight: '1.4' }}>
              {selectedIssue.title}
            </h4>

            <p style={{ fontSize: '12px', color: 'var(--color-slate-700)', marginBottom: '8px', lineHeight: '1.4' }}>
              📍 {selectedIssue.location.address || 'Municipal Sector'}
            </p>

            <div style={{ fontSize: '11px', color: 'var(--color-slate-600)', display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span>{t('map.popupDept', { dept: selectedIssue.tier2 || selectedIssue.assignedDepartment || t('adminIssues.deptSanitation') })}</span>
              <span>{t('map.popupTrust', { trust: ((selectedIssue.trustScore || 0.95) * 100).toFixed(0) })}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onSelectIssue) onSelectIssue(selectedIssue);
              }}
              style={{
                width: '100%',
                backgroundColor: 'var(--color-primary)', color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '8px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              {t('map.popupAction')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MapView;
