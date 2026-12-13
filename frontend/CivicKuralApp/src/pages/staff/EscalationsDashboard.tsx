import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import apiService, { Issue } from '../../services/api';
import IssueCard from '../../components/IssueCard';
import HotspotAnalysisPanel from '../../components/HotspotAnalysisPanel';
import { useTranslation } from '../../i18n';

const EscalationsDashboard: React.FC = () => {
  const { t } = useTranslation();
  const [escalations, setEscalations] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetchEscalations();
  }, []);

  const fetchEscalations = async () => {
    setLoading(true);
    const res = await apiService.getEscalations();
    if (res.success && res.data) {
      setEscalations(res.data);
    } else {
      console.error(res.error);
    }
    setLoading(false);
  };

  return (
    <div style={{ backgroundColor: 'var(--color-slate-50)', minHeight: '100vh', padding: '30px 24px', width: '100%', boxSizing: 'border-box' }}>
      <div style={{ marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <span style={{ backgroundColor: 'var(--color-warning-dark)', color: '#ffffff', fontSize: '11px', fontWeight: '900', padding: '4px 10px', borderRadius: '12px', letterSpacing: '1px', textTransform: 'uppercase' }}>
              {t('escalations.badge')}
            </span>
          </div>
          <h1 style={{ fontSize: '32px', fontWeight: '900', color: 'var(--color-slate-900)', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
            {t('escalations.title')}
          </h1>
          <p style={{ color: 'var(--color-slate-600)', fontSize: '16px', margin: 0, maxWidth: '600px' }}>
            {t('escalations.subtitle')}
          </p>
        </div>

        {/* Quick Stats Card */}
        <div style={{ background: 'linear-gradient(135deg, var(--color-warning-dark), #b45309)', padding: '20px', borderRadius: '16px', color: '#fff', minWidth: '200px', boxShadow: '0 10px 25px -5px rgba(245, 158, 11, 0.3)' }}>
          <div style={{ fontSize: '14px', fontWeight: 600, opacity: 0.9, marginBottom: '8px' }}>{t('escalations.activeCountLabel')}</div>
          <div style={{ fontSize: '36px', fontWeight: 900, lineHeight: 1 }}>{escalations.length}</div>
        </div>
      </div>

      {/* DBSCAN Spatial Hotspot Analysis Panel for Supervisors */}
      <HotspotAnalysisPanel canRefresh triageRoute="/staff" />

      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center' }}>
          <span className="spinner spinner-dark" style={{ borderTopColor: 'var(--color-warning-dark)' }} />
          <p style={{ marginTop: '16px', color: 'var(--color-slate-500)', fontWeight: 600 }}>{t('escalations.loading')}</p>
        </div>
      ) : escalations.length === 0 ? (
        <div style={{ backgroundColor: '#ffffff', padding: '60px 40px', borderRadius: '20px', textAlign: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid var(--color-slate-200)' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>✨</div>
          <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--color-slate-900)', marginBottom: '8px' }}>{t('escalations.emptyTitle')}</h3>
          <p style={{ color: 'var(--color-slate-500)', fontSize: '15px' }}>{t('escalations.emptySubtitle')}</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '24px' }}>
          {escalations.map((issue) => (
            <div
              key={issue.id}
              style={{
                position: 'relative',
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                cursor: 'pointer',
              }}
              className="escalation-card-wrapper"
              onClick={() => navigate(`/issues/${issue.id}`)}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-6px)';
                e.currentTarget.style.boxShadow = '0 20px 40px -10px rgba(245, 158, 11, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              {/* Highlight Border */}
              <div style={{ position: 'absolute', top: -2, left: -2, right: -2, bottom: -2, background: 'linear-gradient(to bottom, var(--color-warning), transparent)', borderRadius: '14px', zIndex: 0, opacity: 0.6 }}></div>
              <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>
                <IssueCard issue={issue} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default EscalationsDashboard;
