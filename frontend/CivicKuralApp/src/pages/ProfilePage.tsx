import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import apiService, { User, Issue } from '../services/api';
import { useTranslation } from '../i18n';

export const ProfilePage: React.FC = () => {
  const { t, tRole } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [feedRadius, setFeedRadius] = useState<number>(3);
  const [locationStatusKey, setLocationStatusKey] = useState<string>('');
  const [locationErrorText, setLocationErrorText] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    apiService.getCurrentUser().then((u) => {
      if (!u) {
        navigate('/login');
        return;
      }
      setUser(u);
      if (u.feedRadiusKm) setFeedRadius(u.feedRadiusKm);
      if (u.permanentAddress?.formattedAddress) setAddress(u.permanentAddress.formattedAddress);
      if (u.permanentAddress?.latitude && u.permanentAddress?.longitude) {
        setCoords({ lat: u.permanentAddress.latitude, lng: u.permanentAddress.longitude });
      }

      apiService.getIssues().then((res) => {
        if (res.success && res.data) {
          setIssues(res.data);
        }
      });
    });
  }, [navigate]);

  const handleDetectLocation = () => {
    setLocationErrorText('');
    if (!navigator.geolocation) {
      setLocationStatusKey('profile.gpsUnsupported');
      setCoords({ lat: 28.6139, lng: 77.2090 });
      return;
    }
    setLocationStatusKey('profile.gpsLocating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocationStatusKey('profile.gpsDetected');
      },
      (error) => {
        console.warn('GPS error:', error);
        setLocationStatusKey('profile.gpsUnavailableMock');
        setCoords({ lat: 28.6139, lng: 77.2090 });
      },
      { timeout: 10000 }
    );
  };

  const handleSaveLocation = async () => {
    setLocationErrorText('');
    if (!coords) {
      setLocationStatusKey('profile.gpsDetectFirst');
      return;
    }
    setLocationStatusKey('profile.gpsSaving');
    const res = await apiService.updateLocation(coords.lat, coords.lng, address, feedRadius);
    if (res.success) {
      setLocationStatusKey('profile.gpsSaved');
      setUser(res.data || null);
    } else {
      setLocationStatusKey('');
      setLocationErrorText(res.error || t('profile.gpsSaveFailed'));
    }
  };

  let metricLabel = t('profile.citizenMetricLabel');
  let metricCount = issues.length;
  let metricDesc = t('profile.citizenMetricDesc');
  let sectionTitle = t('profile.citizenSectionTitle');
  let trustLabel = t('profile.citizenTrustLabel');
  let trustDesc = t('profile.citizenTrustDesc');
  let trustScoreText = t('profile.citizenTrustScore');

  const role = user?.role || user?.userType || 'citizen';

  if (role === 'staff') {
    metricLabel = t('profile.staffMetricLabel');
    metricCount = issues.filter((i) => i.status === 'Resolved' || i.status === 'Pending Verification').length;
    metricDesc = t('profile.staffMetricDesc');
    sectionTitle = t('profile.staffSectionTitle');
    trustLabel = t('profile.staffTrustLabel');
    trustDesc = t('profile.staffTrustDesc');
    trustScoreText = t('profile.staffTrustScore');
  } else if (role === 'admin' || role === 'moderator') {
    metricLabel = t('profile.adminMetricLabel');
    metricCount = issues.filter((i) => i.status === 'Resolved').length;
    metricDesc = t('profile.adminMetricDesc');
    sectionTitle = t('profile.adminSectionTitle');
    trustLabel = t('profile.adminTrustLabel');
    trustDesc = t('profile.adminTrustDesc');
    trustScoreText = t('profile.adminTrustScore');
  }

  const handleLogout = async () => {
    await apiService.logout();
    navigate('/login');
  };

  const displayLocationStatus = locationErrorText || (locationStatusKey ? t(locationStatusKey) : '');

  return (
    <div style={{ padding: '30px 20px', maxWidth: '800px', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
      <h1 style={{ fontSize: '28px', fontWeight: '900', color: '#0f172a', marginBottom: '25px' }}>
        {t('profile.title')}
      </h1>

      {/* User Card */}
      <div className="glass-card" style={{ marginBottom: '25px', display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
        <div style={{ width: '70px', height: '70px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--color-primary), #2563eb)', color: '#fff', fontSize: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800' }}>
          {user?.name ? user.name[0].toUpperCase() : 'C'}
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a' }}>{user?.name || t('common.citizenUser')}</h2>
          <p style={{ color: '#64748b', fontSize: '14px' }}>{user?.email}</p>
          <span style={{ display: 'inline-block', marginTop: '6px', background: '#e0f2fe', color: 'var(--color-primary)', padding: '2px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '700' }}>
            {t('profile.rolePrefix', { role: tRole(user?.userType || user?.role || 'citizen') })}
          </span>
        </div>
        <button onClick={handleLogout} className="logout-btn" style={{ background: '#ef4444', borderColor: '#ef4444' }}>
          {t('profile.signOut')}
        </button>
      </div>

      {/* Permanent Address & Location */}
      {role === 'citizen' && (
        <div className="glass-card" style={{ marginBottom: '25px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#0f172a', marginBottom: '15px' }}>
            {t('profile.permanentAddressTitle')}
          </h3>
          <p style={{ fontSize: '14px', color: '#64748b', marginBottom: '15px' }}>
            {t('profile.permanentAddressDesc')}
          </p>

          <div style={{ display: 'flex', gap: '15px', flexDirection: 'column' }}>
            <div>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>
                {t('profile.formattedAddressLabel')}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t('profile.formattedAddressPlaceholder')}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
              <button onClick={handleDetectLocation} style={{ padding: '10px 15px', background: '#e2e8f0', color: '#0f172a', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer' }}>
                {t('profile.detectGpsBtn')}
              </button>
              <span style={{ fontSize: '14px', color: 'var(--color-primary)', fontWeight: '500' }}>{displayLocationStatus}</span>
            </div>

            {coords && (
              <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', fontSize: '13px', color: '#475569', border: '1px solid #e2e8f0' }}>
                <strong>{t('profile.coordinatesLabel')}</strong> {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </div>
            )}

            <div>
              <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: '600', marginBottom: '8px' }}>
                <span>{t('profile.radiusLabel', { radius: feedRadius })}</span>
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={feedRadius}
                onChange={(e) => setFeedRadius(parseInt(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--color-primary)' }}
              />
            </div>

            <button onClick={handleSaveLocation} style={{ padding: '12px 20px', background: 'var(--color-primary)', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', marginTop: '10px' }}>
              {t('profile.saveLocationBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Platform Badges & Trust Level */}
      <div className="glass-card" style={{ marginBottom: '25px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#0f172a', marginBottom: '15px' }}>
          {sectionTitle}
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' }}>
          <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
            <span style={{ fontSize: '32px', fontWeight: '900', color: 'var(--color-primary)' }}>{metricCount}</span>
            <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a', marginTop: '6px' }}>{metricLabel}</h4>
            <p style={{ fontSize: '12px', color: '#64748b' }}>{metricDesc}</p>
          </div>
          <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
            <span style={{ fontSize: '24px' }}>🛡️</span>
            <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a', marginTop: '6px' }}>{trustLabel}</h4>
            <p style={{ fontSize: '12px', color: '#16a34a', fontWeight: '700' }}>{trustScoreText}</p>
            <p style={{ fontSize: '12px', color: '#64748b' }}>{trustDesc}</p>
          </div>
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="glass-card">
        <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#0f172a', marginBottom: '15px' }}>
          {t('profile.notificationsTitle')}
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: '#f8fafc', borderRadius: '10px', gap: '12px' }}>
            <div>
              <strong style={{ fontSize: '14px', color: '#0f172a' }}>{t('profile.realtimeTitle')}</strong>
              <p style={{ fontSize: '12px', color: '#64748b' }}>{t('profile.realtimeDesc')}</p>
            </div>
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              style={{ width: '20px', height: '20px', accentColor: 'var(--color-primary)', flexShrink: 0 }}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: '#f8fafc', borderRadius: '10px', gap: '12px' }}>
            <div>
              <strong style={{ fontSize: '14px', color: '#0f172a' }}>{t('profile.emailDigestTitle')}</strong>
              <p style={{ fontSize: '12px', color: '#64748b' }}>{t('profile.emailDigestDesc')}</p>
            </div>
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              style={{ width: '20px', height: '20px', accentColor: 'var(--color-primary)', flexShrink: 0 }}
            />
          </label>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
