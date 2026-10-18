import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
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
  const [currentUserId, setCurrentUserId] = useState<string | null>(auth.currentUser?.uid || null);
  const [pendingCount, setPendingCount] = useState<number>(() =>
    auth.currentUser?.uid ? localQueue.getPendingCount(auth.currentUser.uid) : 0
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    return (auth.currentUser?.uid ? localQueue.getPendingCount(auth.currentUser.uid) : 0) > 0
      ? 'pending'
      : 'synced';
  });

  // Track auth state to scope queue metrics
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      const uid = user?.uid || null;
      setCurrentUserId(uid);
      if (uid) {
        const count = localQueue.getPendingCount(uid);
        setPendingCount(count);
        if (!navigator.onLine) {
          setSyncStatus('offline');
        } else if (count > 0) {
          setSyncStatus('pending');
        } else {
          setSyncStatus('synced');
        }
      } else {
        setPendingCount(0);
        setSyncStatus('synced');
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Keep pending count in sync with local queue
  useEffect(() => {
    const unsubscribe = localQueue.subscribe((count, uid) => {
      if (!currentUserId || (uid && uid !== currentUserId)) return;
      const userCount = localQueue.getPendingCount(currentUserId);
      setPendingCount(userCount);
      if (!navigator.onLine) {
        setSyncStatus('offline');
      } else if (userCount > 0 && syncStatus !== 'syncing') {
        setSyncStatus('pending');
      } else if (userCount === 0 && syncStatus !== 'syncing') {
        setSyncStatus('synced');
      }
    });

    return () => unsubscribe();
  }, [currentUserId, syncStatus]);

  const processSyncQueue = useCallback(async () => {
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const uid = currentUserId || auth.currentUser?.uid;
    if (!uid) {
      setSyncStatus('synced');
      return;
    }

    const queue = localQueue.getQueue(uid).filter((a) => a.status !== 'dead_letter');
    if (queue.length === 0) {
      setSyncStatus('synced');
      return;
    }

    setSyncStatus('syncing');

    let hasErrors = false;
    for (const action of queue) {
      // Strict tenant isolation: do not attempt to process mutations belonging to other users
      if (action.userId !== uid) {
        continue;
      }

      try {
        await firebaseSync.processQueuedAction(action);
        localQueue.remove(action.id, uid);
      } catch (err: any) {
        console.error(`Failed to process queued action ${action.id}:`, err);
        const errorMsg = err?.message || String(err);
        const isPermissionDenied =
          errorMsg.includes('permission-denied') ||
          errorMsg.includes('Missing or insufficient permissions');
        const nextRetry = (action.retryCount || 0) + 1;

        if (isPermissionDenied || nextRetry >= 5) {
          // Terminal failure: Move to dead-letter queue to prevent infinite blocking loop
          localQueue.deadLetter(
            uid,
            action.id,
            isPermissionDenied
              ? 'Permission denied by security rules'
              : `Exceeded max retries (5): ${errorMsg}`
          );
        } else {
          localQueue.updateAction(uid, action.id, {
            retryCount: nextRetry,
            lastError: errorMsg,
            lastAttemptAt: Date.now(),
          });
        }
        hasErrors = true;
      }
    }

    const remaining = localQueue.getPendingCount(uid);
    setPendingCount(remaining);

    if (remaining === 0) {
      setSyncStatus('synced');
    } else if (hasErrors) {
      setSyncStatus('failed');
    } else {
      setSyncStatus('pending');
    }
  }, [currentUserId]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (currentUserId) {
        processSyncQueue();
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check on mount if online and have pending
    if (navigator.onLine && currentUserId && localQueue.getPendingCount(currentUserId) > 0) {
      processSyncQueue();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [currentUserId, processSyncQueue]);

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
