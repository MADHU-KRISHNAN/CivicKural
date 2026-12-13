import React from 'react';
import { Issue, IssueCategory } from '../services/api';
import { useTranslation } from '../i18n';

interface AnalyticsChartsProps {
  issues: Issue[];
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({ issues }) => {
  const { t, tCategory } = useTranslation();

  // Category Breakdown Counts for the 6 hybrid categories
  const categoryCounts: Record<IssueCategory, number> = {
    SANITATION_HYGIENE: issues.filter((i) => i.category === 'SANITATION_HYGIENE').length,
    SERVICE_DELIVERY: issues.filter((i) => i.category === 'SERVICE_DELIVERY').length,
    INFRASTRUCTURE_SAFETY: issues.filter((i) => i.category === 'INFRASTRUCTURE_SAFETY').length,
    ADMINISTRATIVE: issues.filter((i) => i.category === 'ADMINISTRATIVE').length,
    CORRUPTION_ABUSE: issues.filter((i) => i.category === 'CORRUPTION_ABUSE').length,
    POLICY_SYSTEMIC: issues.filter((i) => i.category === 'POLICY_SYSTEMIC').length,
  };

  const total = issues.length || 1;

  const categoryColors: Record<IssueCategory, string> = {
    SANITATION_HYGIENE: '#0ea5e9', // Light blue
    SERVICE_DELIVERY: '#f59e0b', // Amber
    INFRASTRUCTURE_SAFETY: '#64748b', // Slate
    ADMINISTRATIVE: '#8b5cf6', // Violet
    CORRUPTION_ABUSE: '#ef4444', // Red
    POLICY_SYSTEMIC: '#10b981', // Emerald
  };

  // Historic and projected surge trend data points (30 days)
  const surgeData = [
    { label: t('charts.wk1'), actual: 12, forecast: 14 },
    { label: t('charts.wk2'), actual: 19, forecast: 18 },
    { label: t('charts.wk3'), actual: 28, forecast: 25 },
    { label: t('charts.wk4'), actual: 35, forecast: 38 },
    { label: t('charts.d7'), actual: null, forecast: 48 },
    { label: t('charts.d14'), actual: null, forecast: 59 },
    { label: t('charts.d30'), actual: null, forecast: 72 },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px', marginBottom: '30px' }}>
      {/* 1. Surge Forecast Line/Area Chart */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid var(--color-slate-300)', padding: '24px', color: 'var(--color-slate-900)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ fontSize: '17px', fontWeight: '800', margin: 0, color: 'var(--color-slate-900)' }}>{t('charts.surgeTitle')}</h3>
            <span style={{ fontSize: '12px', color: 'var(--color-slate-600)' }}>{t('charts.surgeSubtitle')}</span>
          </div>
          <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(220, 38, 38, 0.1)', color: 'var(--color-primary)', padding: '4px 10px', borderRadius: '12px', border: '1px solid rgba(220, 38, 38, 0.25)' }}>
            {t('charts.surgeBadge')}
          </span>
        </div>

        {/* SVG Area Chart */}
        <div style={{ height: '200px', width: '100%', position: 'relative' }}>
          <svg style={{ width: '100%', height: '100%', overflow: 'visible' }}>
            <defs>
              <linearGradient id="area-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="forecast-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Grid Lines */}
            <line x1="0" y1="40" x2="100%" y2="40" stroke="#334155" strokeDasharray="3,3" />
            <line x1="0" y1="100" x2="100%" y2="100" stroke="#334155" strokeDasharray="3,3" />
            <line x1="0" y1="160" x2="100%" y2="160" stroke="#334155" strokeDasharray="3,3" />

            {/* Forecast Area Curve */}
            <path
              d="M 10 160 Q 60 140 120 110 T 230 70 T 340 30 L 340 180 L 10 180 Z"
              fill="url(#forecast-gradient)"
            />

            {/* Actual Area Curve */}
            <path
              d="M 10 165 Q 60 145 120 120 T 180 85 L 180 180 L 10 180 Z"
              fill="url(#area-gradient)"
            />

            {/* Forecast Stroke Line */}
            <path
              d="M 10 160 Q 60 140 120 110 T 230 70 T 340 30"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3"
              strokeDasharray="6,4"
            />

            {/* Actual Stroke Line */}
            <path
              d="M 10 165 Q 60 145 120 120 T 180 85"
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth="3.5"
            />
          </svg>
        </div>

        {/* Chart Legend & X-Axis Labels */}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-slate-600)', marginTop: '12px', gap: '4px' }}>
          {surgeData.map((d) => (
            <span key={d.label}>{d.label}</span>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '20px', marginTop: '16px', fontSize: '12px', fontWeight: '600', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '12px', height: '3px', backgroundColor: 'var(--color-primary)', borderRadius: '2px' }} />
            {t('charts.historicLegend')}
          </span>
          <span style={{ color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '12px', height: '3px', backgroundColor: '#f59e0b', borderStyle: 'dashed' }} />
            {t('charts.forecastLegend')}
          </span>
        </div>
      </div>

      {/* 2. Category Breakdown Visual */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid var(--color-slate-300)', padding: '24px', color: 'var(--color-slate-900)' }}>
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ fontSize: '17px', fontWeight: '800', margin: 0, color: 'var(--color-slate-900)' }}>{t('charts.distTitle')}</h3>
          <span style={{ fontSize: '12px', color: 'var(--color-slate-600)' }}>{t('charts.distSubtitle')}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {(Object.keys(categoryCounts) as IssueCategory[]).map((cat) => {
            const count = categoryCounts[cat];
            const pct = Math.round((count / total) * 100);
            const color = categoryColors[cat];

            return (
              <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600', gap: '8px' }}>
                  <span style={{ color: 'var(--color-slate-700)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: color, flexShrink: 0 }} />
                    {tCategory(cat)}
                  </span>
                  <span style={{ color: 'var(--color-slate-900)', flexShrink: 0 }}>{count} ({pct}%)</span>
                </div>

                <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--color-slate-100)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      backgroundColor: color,
                      borderRadius: '4px',
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AnalyticsCharts;
