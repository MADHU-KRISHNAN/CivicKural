import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LoginScreen from './screens/LoginScreen';
import UserDashboardPage from './pages/UserDashboardPage';
import ReportIssuePage from './pages/ReportIssuePage';
import CommunityIssuesPage from './pages/CommunityIssuesPage';
import IssueDetailPage from './pages/IssueDetailPage';
import ProfilePage from './pages/ProfilePage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminIssuesPage from './pages/admin/AdminIssuesPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import StaffTasksPage from './pages/StaffTasksPage';
import EscalationsDashboard from './pages/staff/EscalationsDashboard';
import ProtectedRoute from './components/ProtectedRoute';

import apiService, { User } from './services/api';
import { I18nProvider, useTranslation } from './i18n';
import LanguageToggle from './components/LanguageToggle';
import OfflineSyncBanner from './components/OfflineSyncBanner';
import NotificationBell from './components/NotificationBell';

function HeaderNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, tRole } = useTranslation();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let isMounted = true;
    apiService.getCurrentUser().then((u) => {
      if (isMounted) setUser(u);
    });
    return () => {
      isMounted = false;
    };
  }, [location.pathname]);

  const handleLogout = async () => {
    await apiService.logout();
    setUser(null);
    navigate('/login');
  };

  // Hide header on login page
  if (location.pathname === '/login') {
    return null;
  }

  const role = user?.role || user?.userType || 'citizen';
  const isAdmin = role === 'admin' || role === 'moderator';
  const isStaff = role === 'staff';

  return (
    <>
      {/* Top Header Navbar for Desktop/Laptop */}
      <header className="desktop-navbar">
        <NavLink to="/" className="brand-logo">
          <span style={{ fontSize: '1.5rem' }}>🏛️</span>
          <span className="brand-title">{t('common.brandName')}</span>
          <span className="brand-badge">{t('common.aiPlatform')}</span>
        </NavLink>

        <nav className="desktop-nav-links">
          {(!isAdmin && !isStaff) ? (
            <>
              <NavLink
                to="/"
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>🏠</span>
                <span>{t('nav.home')}</span>
              </NavLink>

              <NavLink
                to="/issues"
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>🌐</span>
                <span>{t('nav.myGrievances')}</span>
              </NavLink>

              <NavLink
                to="/report"
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>📢</span>
                <span>{t('nav.reportIssue')}</span>
              </NavLink>

              {user && (
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
                >
                  <span>📊</span>
                  <span>{t('nav.myPortal')}</span>
                </NavLink>
              )}
            </>
          ) : isAdmin ? (
            <>
              <NavLink
                to="/admin"
                end
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>🛡️</span>
                <span>{t('nav.adminPanel')}</span>
              </NavLink>

              <NavLink
                to="/admin/issues"
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>📋</span>
                <span>{t('nav.triageDispatch')}</span>
              </NavLink>

              <NavLink
                to="/admin/users"
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>👥</span>
                <span>{t('nav.userRoles')}</span>
              </NavLink>
            </>
          ) : (
            <>
              <NavLink
                to="/staff"
                className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
              >
                <span>📋</span>
                <span>{t('nav.staffPortal')}</span>
              </NavLink>
              {(user?.staffTier === 2 || isAdmin) && (
                <NavLink
                  to="/staff/escalations"
                  className={({ isActive }) => `desktop-nav-item ${isActive ? 'active' : ''}`}
                  style={{ color: 'var(--color-warning-dark)' }}
                >
                  <span>🚨</span>
                  <span>{t('nav.escalations')}</span>
                </NavLink>
              )}
            </>
          )}
        </nav>

        {/* Mobile header language & auth quick controls */}
        <div className="mobile-nav-lang-wrap">
          {user && <NotificationBell userId={user.id} />}
          <LanguageToggle variant="compact" />
          {!user && (
            <NavLink to="/login" className="btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}>
              {t('nav.signIn')}
            </NavLink>
          )}
        </div>

        <div className="user-profile-summary">
          <LanguageToggle variant="navbar" />
          {user ? (
            <>
              <NotificationBell userId={user.id} />
              {(isAdmin || isStaff) && (
                <span className="admin-nav-indicator">
                  {tRole(role)}
                </span>
              )}
              <NavLink to="/profile" style={{ textDecoration: 'none', color: 'var(--color-slate-300)', fontWeight: '600' }}>
                👤 {user.name || user.email}
              </NavLink>
              <button onClick={handleLogout} className="logout-btn">
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <NavLink to="/login" className="btn-primary" style={{ padding: '0.4rem 1rem', fontSize: '0.8rem' }}>
              {t('nav.signIn')}
            </NavLink>
          )}
        </div>
      </header>

      {/* Bottom Navigation for Mobile */}
      <nav className="mobile-navbar">
        {(!isAdmin && !isStaff) ? (
          <>
            <NavLink to="/" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>🏠</span>
              <span>{t('nav.home')}</span>
            </NavLink>

            <NavLink to="/issues" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>🌐</span>
              <span>{t('nav.explorer')}</span>
            </NavLink>

            <NavLink to="/report" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>📢</span>
              <span>{t('nav.report')}</span>
            </NavLink>

            <NavLink to="/dashboard" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>📊</span>
              <span>{t('nav.portal')}</span>
            </NavLink>
          </>
        ) : isAdmin ? (
          <>
            <NavLink to="/admin" end className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>🛡️</span>
              <span>{t('nav.admin')}</span>
            </NavLink>

            <NavLink to="/admin/issues" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>📋</span>
              <span>{t('nav.triage')}</span>
            </NavLink>

            <NavLink to="/admin/users" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>👥</span>
              <span>{t('nav.users')}</span>
            </NavLink>
          </>
        ) : (
          <>
            <NavLink to="/staff" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span style={{ fontSize: '1.2rem' }}>📋</span>
              <span>{t('nav.tasks')}</span>
            </NavLink>
            {(user?.staffTier === 2 || isAdmin) && (
              <NavLink to="/staff/escalations" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`} style={{ color: 'var(--color-warning-dark)' }}>
                <span style={{ fontSize: '1.2rem' }}>🚨</span>
                <span>{t('nav.escalate')}</span>
              </NavLink>
            )}
          </>
        )}
      </nav>
    </>
  );
}

function MainLayout() {
  return (
    <div className="app-container">
      <HeaderNavigation />
      <OfflineSyncBanner />
      <main className="main-content">
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/issues" element={<CommunityIssuesPage />} />

          {/* Protected Citizen & Shared Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['citizen', 'admin', 'moderator']}>
                <UserDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/report"
            element={
              <ProtectedRoute allowedRoles={['citizen', 'admin', 'moderator']}>
                <ReportIssuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['citizen', 'admin', 'staff', 'moderator']}>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/issues/:id"
            element={
              <ProtectedRoute allowedRoles={['citizen', 'admin', 'staff', 'moderator']}>
                <IssueDetailPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Admin & Staff Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin', 'moderator']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/issues"
            element={
              <ProtectedRoute allowedRoles={['admin', 'moderator']}>
                <AdminIssuesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['admin', 'moderator']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          {/* Protected Staff Routes */}
          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRoles={['staff', 'admin']}>
                <StaffTasksPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff/escalations"
            element={
              <ProtectedRoute allowedRoles={['staff', 'admin']}>
                <EscalationsDashboard />
              </ProtectedRoute>
            }
          />

          {/* Protected Admin Routes */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <MainLayout />
      </BrowserRouter>
    </I18nProvider>
  );
}

export default App;
