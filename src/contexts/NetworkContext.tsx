import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { localQueue } from '../services/localQueue';
import { firebaseSync } from '../services/firebaseSync';

export type SyncStatus = 'synced' | 'syncing' | 'pending' | 'failed' | 'offline';

interface NetworkContextType {
  isOnline: boolean;
  syncStatus: SyncStatus;
  pendingCount: number;
  syncMessage: string;
  triggerSync: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextType | undefined>(undefined);

export const NetworkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState<number>(localQueue.getPendingCount());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    return localQueue.getPendingCount() > 0 ? 'pending' : 'synced';
  });

  // Keep pending count in sync with local queue
  useEffect(() => {
    const unsubscribe = localQueue.subscribe((count) => {
      setPendingCount(count);
      if (!navigator.onLine) {
        setSyncStatus('offline');
      } else if (count > 0 && syncStatus !== 'syncing') {
        setSyncStatus('pending');
      } else if (count === 0 && syncStatus !== 'syncing') {
        setSyncStatus('synced');
      }
    });

    return () => unsubscribe();
  }, [syncStatus]);

  const processSyncQueue = useCallback(async () => {
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const queue = localQueue.getQueue();
    if (queue.length === 0) {
      setSyncStatus('synced');
      return;
    }

    setSyncStatus('syncing');

    let hasErrors = false;
    for (const action of queue) {
      try {
        await firebaseSync.processQueuedAction(action);
        localQueue.remove(action.id);
      } catch (err) {
        console.error(`Failed to process queued action ${action.id}:`, err);
        action.retryCount = (action.retryCount || 0) + 1;
        // If failed too many times, leave in queue but mark failure
        hasErrors = true;
      }
    }

    const remaining = localQueue.getPendingCount();
    setPendingCount(remaining);

    if (remaining === 0) {
      setSyncStatus('synced');
    } else if (hasErrors) {
      setSyncStatus('failed');
    } else {
      setSyncStatus('pending');
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      processSyncQueue();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check on mount if online and have pending
    if (navigator.onLine && localQueue.getPendingCount() > 0) {
      processSyncQueue();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [processSyncQueue]);

  let syncMessage = 'All changes synced';
  if (!isOnline) {
    syncMessage = pendingCount > 0 ? `Offline (${pendingCount} pending)` : 'Offline mode';
  } else if (syncStatus === 'syncing') {
    syncMessage = 'Syncing changes...';
  } else if (syncStatus === 'pending' || pendingCount > 0) {
    syncMessage = `${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} pending sync`;
  } else if (syncStatus === 'failed') {
    syncMessage = 'Sync failed • Click to retry';
  }

  return (
    <NetworkContext.Provider
      value={{
        isOnline,
        syncStatus,
        pendingCount,
        syncMessage,
        triggerSync: processSyncQueue,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
};

export const useNetwork = () => {
  const context = useContext(NetworkContext);
  if (!context) throw new Error('useNetwork must be used within a NetworkProvider');
  return context;
};
