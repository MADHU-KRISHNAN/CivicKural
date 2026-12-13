import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import apiService, { Issue } from '../services/api';
import CategoryBadge from '../components/CategoryBadge';
import LanguageToggle from '../components/LanguageToggle';
import { useTranslation } from '../i18n';

export const LandingPage: React.FC = () => {
  const [issues, setIssues] = useState<Issue[]>([]);
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    apiService.getIssues().then((res) => {
      if (res.success && res.data) {
        setIssues(res.data);
      }
    });
  }, []);

  const totalCount = issues.length;
  const resolvedCount = issues.filter((i) => i.status === 'Resolved').length;
  const inProgressCount = issues.filter((i) => i.status === 'In Progress').length;

  return (
    <div className="w-full">
      {/* Full Width Hero Section */}
      <section className="hero-section">
        <div className="relative z-10">
          {/* Prominent Home Screen Language Toggle */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
            <LanguageToggle variant="hero" />
          </div>

          <span className="hero-pill">
            {t('landing.heroPill')}
          </span>
          <h1 className="hero-title">
            {t('landing.heroTitleLine1')}<br />{t('landing.heroTitleLine2')}
          </h1>
          <p className="hero-subtitle">
            {t('landing.heroSubtitle')}
          </p>

          <div className="hero-actions">
            <Link to="/report" className="btn-primary">
              {t('landing.ctaReport')}
            </Link>
            <Link to="/issues" className="btn-secondary">
              {t('landing.ctaExplore')}
            </Link>
          </div>
        </div>
      </section>

      {/* Main Content Fluid Wrapper */}
      <div className="page-wrapper" style={{ marginTop: '-40px', position: 'relative', zIndex: 10 }}>
        {/* Metric Cards */}
        <div className="grid-stats">
          <div className="stat-card" style={{ borderTopColor: 'var(--color-info)' }}>
            <span className="stat-value">{totalCount || 15}</span>
            <span className="stat-label">{t('landing.statTotal')}</span>
          </div>

          <div className="stat-card" style={{ borderTopColor: 'var(--color-success)' }}>
            <span className="stat-value">{resolvedCount || 10}</span>
            <span className="stat-label">{t('landing.statResolved')}</span>
          </div>

          <div className="stat-card" style={{ borderTopColor: 'var(--color-warning)' }}>
            <span className="stat-value">{inProgressCount || 4}</span>
            <span className="stat-label">{t('landing.statInProgress')}</span>
          </div>

          <div className="stat-card" style={{ borderTopColor: 'var(--color-primary)' }}>
            <span className="stat-value">{t('landing.statAvgResponseValue')}</span>
            <span className="stat-label">{t('landing.statAvgResponse')}</span>
          </div>
        </div>
      </div>

      {/* Mandatory Standard Categories Section */}
      <section className="page-wrapper mb-4">
        <div className="section-header text-center">
          <h2 className="section-title">
            {t('landing.categoriesTitle')}
          </h2>
          <p className="section-subtitle">
            {t('landing.categoriesSubtitle')}
          </p>
        </div>

        <div className="grid-cards">
          {(
            [
              'SANITATION_HYGIENE',
              'SERVICE_DELIVERY',
              'INFRASTRUCTURE_SAFETY',
              'ADMINISTRATIVE',
              'CORRUPTION_ABUSE',
              'POLICY_SYSTEMIC',
            ] as const
          ).map((cat, idx) => (
            <div
              key={idx}
              className="glass-card d-flex flex-col gap-2"
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/issues')}
            >
              <div>
                <CategoryBadge category={cat} size="large" />
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--color-slate-600)', marginTop: '0.5rem' }}>
                {t(`categoryDescriptions.${cat}`)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Portal Access Section */}
      <section style={{ background: 'var(--color-slate-100)', padding: '4rem 2rem', marginTop: 'auto', borderTop: '1px solid var(--color-slate-200)' }}>
        <div className="page-wrapper" style={{ padding: 0 }}>
          <div className="section-header text-center mb-4">
            <h2 className="section-title" style={{ color: 'var(--color-slate-900)' }}>
              {t('landing.portalsTitle')}
            </h2>
            <p className="section-subtitle">
              {t('landing.portalsSubtitle')}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Citizen Portal */}
            <div style={{ background: '#ffffff', padding: '32px', borderRadius: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--color-slate-200)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>👤</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--color-slate-900)' }}>
                {t('landing.citizenPortalTitle')}
              </h3>
              <p style={{ color: 'var(--color-slate-600)', fontSize: '0.9rem', marginBottom: '24px', flex: 1 }}>
                {t('landing.citizenPortalDesc')}
              </p>
              <Link to="/dashboard" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                {t('landing.citizenPortalBtn')}
              </Link>
            </div>

            {/* Staff Portal */}
            <div style={{ background: '#ffffff', padding: '32px', borderRadius: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--color-slate-200)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>👷</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--color-slate-900)' }}>
                {t('landing.staffPortalTitle')}
              </h3>
              <p style={{ color: 'var(--color-slate-600)', fontSize: '0.9rem', marginBottom: '24px', flex: 1 }}>
                {t('landing.staffPortalDesc')}
              </p>
              <Link to="/staff" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                {t('landing.staffPortalBtn')}
              </Link>
            </div>

            {/* Admin Portal */}
            <div style={{ background: '#ffffff', padding: '32px', borderRadius: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--color-slate-200)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🛡️</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--color-slate-900)' }}>
                {t('landing.adminPortalTitle')}
              </h3>
              <p style={{ color: 'var(--color-slate-600)', fontSize: '0.9rem', marginBottom: '24px', flex: 1 }}>
                {t('landing.adminPortalDesc')}
              </p>
              <Link to="/admin" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                {t('landing.adminPortalBtn')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bilingual Footer */}
      <footer
        style={{
          background: 'var(--color-slate-900)',
          color: 'var(--color-slate-300)',
          padding: '2rem 1.5rem',
          textAlign: 'center',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <p style={{ fontWeight: 700, color: '#ffffff', marginBottom: '0.35rem', fontSize: '0.95rem' }}>
          {t('landing.footerTitle')}
        </p>
        <p style={{ fontSize: '0.825rem', color: 'var(--color-slate-400)', marginBottom: '1rem' }}>
          {t('landing.footerSubtitle')}
        </p>
        <LanguageToggle variant="navbar" />
      </footer>
    </div>
  );
};

export default LandingPage;
