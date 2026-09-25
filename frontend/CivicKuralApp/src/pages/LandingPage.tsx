import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import apiService, { Issue } from '../services/api';
import CategoryBadge from '../components/CategoryBadge';

export const LandingPage: React.FC = () => {
  const [issues, setIssues] = useState<Issue[]>([]);
  const navigate = useNavigate();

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
          <span className="hero-pill">
            CivicKural Platform
          </span>
          <h1 className="hero-title">
            Empowering Citizens.<br />Accelerating Public Resolution.
          </h1>
          <p className="hero-subtitle">
            Direct civic engagement platform connecting citizens with municipal authorities for transparent, AI-categorized grievance tracking and real-time resolution.
          </p>

          <div className="hero-actions">
            <Link to="/report" className="btn-primary">
              Report an Issue
            </Link>
            <Link to="/issues" className="btn-secondary">
              Explore Community Reports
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
            <span className="stat-label">Total Reported Grievances</span>
          </div>

          <div className="stat-card" style={{ borderTopColor: 'var(--color-success)' }}>
            <span className="stat-value">{resolvedCount || 10}</span>
            <span className="stat-label">Successfully Resolved</span>
          </div>

          <div className="stat-card" style={{ borderTopColor: 'var(--color-warning)' }}>
            <span className="stat-value">{inProgressCount || 4}</span>
            <span className="stat-label">Currently In Progress</span>
          </div>

          <div className="stat-card" style={{ borderTopColor: 'var(--color-primary)' }}>
            <span className="stat-value">24 Hrs</span>
            <span className="stat-label">Avg Response Time</span>
          </div>
        </div>
      </div>

      {/* Mandatory Standard Categories Section */}
      <section className="page-wrapper mb-4">
        <div className="section-header text-center">
          <h2 className="section-title">
            Mandated Standardized Issue Categories
          </h2>
          <p className="section-subtitle">
            Categorized grievances for targeted routing to specialized municipal departments
          </p>
        </div>

        <div className="grid-cards">
          {[
            {
              cat: 'SANITATION_HYGIENE' as const,
              desc: 'Garbage dump collection, sewage overflow, public toilet maintenance, street sweeping.',
            },
            {
              cat: 'SERVICE_DELIVERY' as const,
              desc: 'Water supply disruptions, streetlight outages, public transit issues, power fluctuations.',
            },
            {
              cat: 'INFRASTRUCTURE_SAFETY' as const,
              desc: 'Potholes, broken sidewalks, open manholes, damaged bridges, abandoned vehicles.',
            },
            {
              cat: 'ADMINISTRATIVE' as const,
              desc: 'Certificate issuance delays, pending NOCs, procedural stalls, unresponsive municipal desks.',
            },
            {
              cat: 'CORRUPTION_ABUSE' as const,
              desc: 'Bribe demands, extortion, misuse of authority, unauthorized commercial verifications.',
            },
            {
              cat: 'POLICY_SYSTEMIC' as const,
              desc: 'Lack of accessibility ramps, urban planning flaws, policy loopholes, civic hazards.',
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="glass-card d-flex flex-col gap-2"
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/issues')}
            >
              <div>
                <CategoryBadge category={item.cat} size="large" />
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--color-slate-600)', marginTop: '0.5rem' }}>
                {item.desc}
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
              Select Your Portal
            </h2>
            <p className="section-subtitle">
              Secure access points for citizens, municipal staff, and city administrators
            </p>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', maxWidth: '1000px', margin: '0 auto' }}>
            
            {/* Citizen Portal */}
            <div style={{ background: '#ffffff', padding: '32px', borderRadius: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--color-slate-200)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>👤</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--color-slate-900)' }}>Citizen Portal</h3>
              <p style={{ color: 'var(--color-slate-600)', fontSize: '0.9rem', marginBottom: '24px', flex: 1 }}>
                Report community issues, upload proof, and track resolution progress in real-time.
              </p>
              <Link to="/dashboard" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                Enter Citizen Portal
              </Link>
            </div>

            {/* Staff Portal */}
            <div style={{ background: '#ffffff', padding: '32px', borderRadius: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--color-slate-200)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>👷</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--color-slate-900)' }}>Staff Portal</h3>
              <p style={{ color: 'var(--color-slate-600)', fontSize: '0.9rem', marginBottom: '24px', flex: 1 }}>
                View assigned ward tickets, upload work proof, and update resolution status.
              </p>
              <Link to="/staff" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                Enter Staff Portal
              </Link>
            </div>

            {/* Admin Portal */}
            <div style={{ background: '#ffffff', padding: '32px', borderRadius: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--color-slate-200)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🛡️</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--color-slate-900)' }}>Admin Portal</h3>
              <p style={{ color: 'var(--color-slate-600)', fontSize: '0.9rem', marginBottom: '24px', flex: 1 }}>
                City-wide dispatch, user management, SLA analytics, and proof arbitration.
              </p>
              <Link to="/admin" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                Enter Admin Portal
              </Link>
            </div>

          </div>
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
