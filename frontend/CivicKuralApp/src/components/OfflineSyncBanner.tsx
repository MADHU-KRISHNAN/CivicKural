import React, { useEffect, useState } from 'react';
import { useTranslation } from '../i18n';
import offlineStorage from '../services/offlineStorage';

export const OfflineSyncBanner: React.FC = () => {
  const { t } = useTranslation();
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queuedCount, setQueuedCount] = useState<number>(0);
  const [syncedCount, setSyncedCount] = useState<number>(0);
  const [syncing, setSyncing] = useState<boolean>(false);

  const refreshQueue = async () => {
    const queue = await offlineStorage.getOfflineQueue();
    setQueuedCount(queue.length);
  };

  useEffect(() => {
    refreshQueue();

    const handleOnline = async () => {
      setIsOnline(true);
      await refreshQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleQueueUpdate = async (e: Event) => {
      const custom = e as CustomEvent<{ syncedCount?: number }>;
      if (custom.detail?.syncedCount && custom.detail.syncedCount > 0) {
        setSyncedCount(custom.detail.syncedCount);
        window.setTimeout(() => setSyncedCount(0), 5000);
      }
      await refreshQueue();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('civickural-offline-update', handleQueueUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('civickural-offline-update', handleQueueUpdate);
    };
  }, []);

  const handleManualSync = async () => {
    if (!isOnline || syncing) return;
    setSyncing(true);
    await offlineStorage.syncOfflineReports();
    await refreshQueue();
    setSyncing(false);
  };

  if (isOnline && queuedCount === 0 && syncedCount === 0) {
    return null;
  }

  return (
    <div
      role="status"
      style={{
        padding: '0.6rem 1.25rem',
        fontSize: '0.825rem',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.75rem',
        flexWrap: 'wrap',
        backgroundColor: !isOnline
          ? '#fef3c7'
          : syncedCount > 0
          ? '#d1fae5'
          : '#dbeafe',
        color: !isOnline
          ? '#92400e'
          : syncedCount > 0
          ? '#065f46'
          : '#1e40af',
        borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
      }}
    >
      {!isOnline ? (
        <span>📡 {t('offline.offlineBanner')}</span>
      ) : syncedCount > 0 ? (
        <span>✅ {t('offline.syncedBanner', { count: syncedCount })}</span>
      ) : (
        <>
          <span>🔄 {t('offline.queuedBanner', { count: queuedCount })}</span>
          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncing}
            style={{
              background: '#1e40af',
              color: '#ffffff',
              border: 'none',
              borderRadius: '9999px',
              padding: '0.25rem 0.75rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {syncing ? t('common.loading') : t('offline.syncNow')}
          </button>
        </>
      )}
    </div>
  );
};

export default OfflineSyncBanner;
