import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import apiService, { HotspotCluster, IssueCategory } from '../services/api';
import CategoryBadge from './CategoryBadge';
import { useTranslation } from '../i18n';

interface HotspotAnalysisPanelProps {
  canRefresh?: boolean;
  onHotspotsLoaded?: (clusters: HotspotCluster[]) => void;
  triageRoute?: string;
}

const CATEGORIES: Array<IssueCategory | 'All'> = [
  'All',
  'SANITATION_HYGIENE',
  'SERVICE_DELIVERY',
  'INFRASTRUCTURE_SAFETY',
  'ADMINISTRATIVE',
  'CORRUPTION_ABUSE',
  'POLICY_SYSTEMIC',
];

export const HotspotAnalysisPanel: React.FC<HotspotAnalysisPanelProps> = ({
  canRefresh = false,
  onHotspotsLoaded,
  triageRoute = '/admin/issues',
}) => {
  const { t, tCategory } = useTranslation();
  const navigate = useNavigate();
  const [windowDays, setWindowDays] = useState<7 | 30 | 90>(30);
  const [category, setCategory] = useState<string>('All');
  const [clusters, setClusters] = useState<HotspotCluster[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('');

  const loadHotspots = useCallback(async () => {
    setLoading(true);
    const res = await apiService.getHotspots({ windowDays, category });
    if (res.success) {
      setClusters(res.clusters);
      if (onHotspotsLoaded) onHotspotsLoaded(res.clusters);
    }
    setLoading(false);
  }, [windowDays, category, onHotspotsLoaded]);

  useEffect(() => {
    loadHotspots();
  }, [loadHotspots]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setStatusNote('');
    const res = await apiService.refreshHotspots({ windowDays });
    if (res.success) {
      const filtered =
        category === 'All' ? res.clusters : res.clusters.filter((c) => c.category === category);
      setClusters(filtered);
      if (onHotspotsLoaded) onHotspotsLoaded(filtered);
      setStatusNote(
        t('hotspots.reanalyzeDone', {
          count: res.clusters.length,
          alerts: res.alertsCreated,
        })
      );
    }
    setRefreshing(false);
  };

  const getSeverityStyle = (severity: HotspotCluster['severity']) => {
    if (severity === 'CRITICAL') {
      return { bg: '#fee2e2', text: '#b91c1c', border: '#fca5a5' };
    }
    if (severity === 'HIGH') {
      return { bg: '#ffedd5', text: '#c2410c', border: '#fdba74' };
    }
    return { bg: '#fef9c3', text: '#a16207', border: '#fde047' };
  };

  return (
    <section
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1px solid var(--color-slate-300)',
        padding: '24px',
        marginBottom: '30px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '14px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-slate-900)', margin: '0 0 4px 0' }}>
            🔥 {t('hotspots.title')}
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--color-slate-600)', margin: 0 }}>
            {t('hotspots.subtitle', { eps: 150 })}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Time Window Filter */}
          <select
            value={windowDays}
            onChange={(e) => setWindowDays(Number(e.target.value) as 7 | 30 | 90)}
            className="form-select"
            style={{ width: 'auto', minWidth: '130px', padding: '7px 10px', fontSize: '12px' }}
          >
            <option value={7}>{t('hotspots.window7')}</option>
            <option value={30}>{t('hotspots.window30')}</option>
            <option value={90}>{t('hotspots.window90')}</option>
          </select>

          {/* Category Filter */}
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="form-select"
            style={{ width: 'auto', minWidth: '170px', padding: '7px 10px', fontSize: '12px' }}
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? t('hotspots.allCategories') : tCategory(cat)}
              </option>
            ))}
          </select>

          {canRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="btn-primary"
              style={{ padding: '8px 14px', fontSize: '12px' }}
            >
              {refreshing ? t('hotspots.reanalyzing') : `↻ ${t('hotspots.reanalyzeBtn')}`}
            </button>
          )}
        </div>
      </div>

      {statusNote && (
        <div
          style={{
            marginBottom: '14px',
            padding: '10px 14px',
            borderRadius: '10px',
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            color: '#1e40af',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          ✅ {statusNote}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '28px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
          {t('common.loading')}
        </div>
      ) : clusters.length === 0 ? (
        <div
          style={{
            padding: '28px',
            textAlign: 'center',
            backgroundColor: 'var(--color-slate-50)',
            borderRadius: '12px',
            border: '1px dashed var(--color-slate-300)',
          }}
        >
          <strong style={{ display: 'block', marginBottom: '4px', color: 'var(--color-slate-800)' }}>
            {t('hotspots.emptyTitle')}
          </strong>
          <span style={{ fontSize: '13px', color: 'var(--color-slate-600)' }}>
            {t('hotspots.emptyDesc')}
          </span>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: '14px',
          }}
        >
          {clusters.map((cluster) => {
            const sev = getSeverityStyle(cluster.severity);
            const firstReportId = cluster.reportIds?.[0];
            return (
              <div
                key={cluster.clusterId}
                style={{
                  backgroundColor: 'var(--color-slate-50)',
                  borderRadius: '12px',
                  border: `1px solid ${sev.border}`,
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      backgroundColor: sev.bg,
                      color: sev.text,
                      border: `1px solid ${sev.border}`,
                      fontSize: '11px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '9999px',
                    }}
                  >
                    {t(`hotspots.severity${cluster.severity}`)}
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: sev.text }}>
                    {t('hotspots.riskScore', { score: cluster.riskScore })}
                  </span>
                </div>

                <div>
                  <h4 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--color-slate-900)', margin: '0 0 4px 0' }}>
                    📍 {cluster.addressLabel}
                  </h4>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <CategoryBadge category={cluster.category as IssueCategory} size="small" />
                    <span style={{ fontSize: '11px', color: 'var(--color-slate-600)' }}>
                      {t('hotspots.deptLabel', { dept: cluster.tier2 })}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '6px',
                    fontSize: '12px',
                    color: 'var(--color-slate-700)',
                    backgroundColor: '#ffffff',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-slate-200)',
                  }}
                >
                  <span>📋 {t('hotspots.reportsCount', { count: cluster.reportCount })}</span>
                  <span>🛡️ {t('hotspots.confirmationsCount', { count: cluster.totalConfirmations })}</span>
                  <span>⏳ {t('hotspots.unresolvedCount', { count: cluster.unresolvedCount })}</span>
                  <span style={{ color: cluster.breachedCount > 0 ? '#dc2626' : 'inherit', fontWeight: cluster.breachedCount > 0 ? 700 : 400 }}>
                    🚨 {t('hotspots.breachedCount', { count: cluster.breachedCount })}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                  <span style={{ fontSize: '11px', color: 'var(--color-slate-500)' }}>
                    {t('hotspots.radiusLabel', { meters: Math.round(cluster.radiusMeters) })}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(firstReportId ? `/issues/${firstReportId}` : triageRoute)}
                    style={{
                      background: 'none',
                      border: '1px solid var(--color-primary)',
                      color: 'var(--color-primary)',
                      borderRadius: '8px',
                      padding: '5px 10px',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {firstReportId ? t('hotspots.inspectZone') : t('hotspots.triageZone')} →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default HotspotAnalysisPanel;
