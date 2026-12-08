export type QueueActionType =
  | 'CREATE_CLASS'
  | 'UPDATE_CLASS'
  | 'DELETE_CLASS'
  | 'CREATE_STUDENT'
  | 'UPDATE_STUDENT'
  | 'DELETE_STUDENT'
  | 'SAVE_CHECKING_SESSION'
  | 'UPDATE_PROFILE';

export interface QueuedAction {
  id: string;
  type: QueueActionType;
  payload: any;
  userId: string;
  createdAt: number;
  retryCount: number;
  lastError?: string;
  lastAttemptAt?: number;
  status?: 'pending' | 'dead_letter';
}

const LEGACY_QUEUE_STORAGE_KEY = 'notebookly_offline_action_queue';
const QUEUE_PREFIX = 'notebookly_user_queue_';
const DLQ_PREFIX = 'notebookly_user_dlq_';
const CACHE_PREFIX = 'notebookly_cache_';

type QueueListener = (pendingCount: number, userId?: string) => void;

class LocalQueueManager {
  private listeners: Set<QueueListener> = new Set();

  constructor() {
    this.migrateLegacyQueue();
  }

  public subscribe(listener: QueueListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(userId?: string) {
    const count = this.getPendingCount(userId);
    this.listeners.forEach((fn) => {
      try {
        fn(count, userId);
      } catch (e) {
        console.warn('Error in queue listener:', e);
      }
    });
  }

  private getQueueKey(userId?: string): string {
    return userId ? `${QUEUE_PREFIX}${userId}` : LEGACY_QUEUE_STORAGE_KEY;
  }

  private getDLQKey(userId: string): string {
    return `${DLQ_PREFIX}${userId}`;
  }

  /**
   * Migrate any legacy unscoped queue entries into user-scoped queues safely.
   */
  private migrateLegacyQueue(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(LEGACY_QUEUE_STORAGE_KEY);
      if (!raw) return;

      const legacyActions: QueuedAction[] = JSON.parse(raw);
      if (Array.isArray(legacyActions) && legacyActions.length > 0) {
        for (const action of legacyActions) {
          if (action.userId) {
            const userKey = this.getQueueKey(action.userId);
            const userQueueRaw = localStorage.getItem(userKey);
            const userQueue: QueuedAction[] = userQueueRaw ? JSON.parse(userQueueRaw) : [];
            if (!userQueue.some((a) => a.id === action.id)) {
              userQueue.push(action);
              localStorage.setItem(userKey, JSON.stringify(userQueue));
            }
          }
        }
      }
      localStorage.removeItem(LEGACY_QUEUE_STORAGE_KEY);
    } catch (e) {
      console.warn('Failed migrating legacy queue:', e);
    }
  }

  public getQueue(userId?: string): QueuedAction[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      if (!userId) {
        // Return all user queues combined for global count, or legacy
        const all: QueuedAction[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith(QUEUE_PREFIX) || key === LEGACY_QUEUE_STORAGE_KEY)) {
            const raw = localStorage.getItem(key);
            if (raw) {
              try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) all.push(...parsed);
              } catch {
                // Ignore parse errors
              }
            }
          }
        }
        return all;
      }

      const key = this.getQueueKey(userId);
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.warn('Failed to parse offline action queue:', e);
      return [];
    }
  }

  public getPendingCount(userId?: string): number {
    return this.getQueue(userId).filter((a) => a.status !== 'dead_letter').length;
  }

  public enqueue(type: QueueActionType, payload: any, userId: string): string {
    if (!userId) {
      throw new Error('User ID is required to enqueue an offline action.');
    }

    const actionId = `action_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const action: QueuedAction = {
      id: actionId,
      type,
      payload,
      userId,
      createdAt: Date.now(),
      retryCount: 0,
      status: 'pending',
    };

    const key = this.getQueueKey(userId);
    const queue = this.getQueue(userId);

    // Idempotency: Prevent identical duplicate actions within 1 second
    const isDuplicate = queue.some(
      (a) =>
        a.type === type &&
        JSON.stringify(a.payload?.id || a.payload) === JSON.stringify(payload?.id || payload) &&
        Date.now() - a.createdAt < 1000
    );

    if (!isDuplicate) {
      queue.push(action);
      try {
        localStorage.setItem(key, JSON.stringify(queue));
      } catch (e) {
        console.error('Failed to persist action in queue:', e);
      }
    }

    this.notify(userId);
    return actionId;
  }

  public updateAction(userId: string, actionId: string, updates: Partial<QueuedAction>): void {
    if (!userId) return;
    const key = this.getQueueKey(userId);
    const queue = this.getQueue(userId).map((a) => {
      if (a.id === actionId) {
        return { ...a, ...updates };
      }
      return a;
    });

    try {
      localStorage.setItem(key, JSON.stringify(queue));
    } catch (e) {
      console.error('Failed to update action in queue:', e);
    }
    this.notify(userId);
  }

  public remove(actionId: string, userId?: string): void {
    if (typeof localStorage === 'undefined') return;

    if (userId) {
      const key = this.getQueueKey(userId);
      const queue = this.getQueue(userId).filter((a) => a.id !== actionId);
      try {
        localStorage.setItem(key, JSON.stringify(queue));
      } catch (e) {
        console.error('Failed to update queue:', e);
      }
      this.notify(userId);
      return;
    }

    // If userId not provided, search and remove from all matching queues
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(QUEUE_PREFIX) || key === LEGACY_QUEUE_STORAGE_KEY)) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const list: QueuedAction[] = JSON.parse(raw);
            const filtered = list.filter((a) => a.id !== actionId);
            if (filtered.length !== list.length) {
              localStorage.setItem(key, JSON.stringify(filtered));
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
    this.notify();
  }

  public deadLetter(userId: string, actionId: string, reason: string): void {
    if (!userId) return;
    const action = this.getQueue(userId).find((a) => a.id === actionId);
    if (!action) return;

    // Remove from active queue
    this.remove(actionId, userId);

    // Add to Dead Letter Queue
    try {
      const dlqKey = this.getDLQKey(userId);
      const raw = localStorage.getItem(dlqKey);
      const dlq: QueuedAction[] = raw ? JSON.parse(raw) : [];
      dlq.push({
        ...action,
        status: 'dead_letter',
        lastError: reason,
        lastAttemptAt: Date.now(),
      });
      // Cap DLQ size at 50 items
      const trimmed = dlq.slice(-50);
      localStorage.setItem(dlqKey, JSON.stringify(trimmed));
    } catch (e) {
      console.warn('Failed to persist dead-letter action:', e);
    }

    this.notify(userId);
  }

  public getDeadLetterQueue(userId: string): QueuedAction[] {
    try {
      if (typeof localStorage === 'undefined' || !userId) return [];
      const raw = localStorage.getItem(this.getDLQKey(userId));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public clear(userId?: string): void {
    if (typeof localStorage === 'undefined') return;
    if (userId) {
      try {
        localStorage.removeItem(this.getQueueKey(userId));
      } catch (e) {
        console.error('Failed to clear user queue:', e);
      }
      this.notify(userId);
      return;
    }

    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(QUEUE_PREFIX) || key === LEGACY_QUEUE_STORAGE_KEY)) {
        localStorage.removeItem(key);
      }
    }
    this.notify();
  }

  // Local entity caching for instant offline reads
  public setCachedEntity(key: string, data: any, userId?: string): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const fullKey = userId ? `${CACHE_PREFIX}${userId}_${key}` : `${CACHE_PREFIX}${key}`;
      localStorage.setItem(
        fullKey,
        JSON.stringify({
          data,
          userId: userId || null,
          timestamp: Date.now(),
        })
      );
    } catch (e) {
      // LocalStorage quota might be full; ignore gracefully
    }
  }

  public getCachedEntity<T>(key: string, expectedUserId?: string): T | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      // Try user-scoped key first if userId provided
      const targetKeys = expectedUserId
        ? [`${CACHE_PREFIX}${expectedUserId}_${key}`, `${CACHE_PREFIX}${key}`]
        : [`${CACHE_PREFIX}${key}`];

      for (const k of targetKeys) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          // If expectedUserId is specified and cache has a different userId, reject for tenant isolation
          if (expectedUserId && parsed.userId && parsed.userId !== expectedUserId) {
            continue;
          }
          return parsed.data as T;
        }
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  public clearUserCache(userId: string): void {
    if (typeof localStorage === 'undefined' || !userId) return;
    try {
      const prefix = `${CACHE_PREFIX}${userId}_`;
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (key.startsWith(prefix) || key.includes(`_${userId}`))) {
          localStorage.removeItem(key);
        }
      }
    } catch (e) {
      console.warn('Failed clearing user cache:', e);
    }
  }

  public purgeUnscopedLegacyCache(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith(CACHE_PREFIX)) {
          try {
            const raw = localStorage.getItem(key);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || !parsed.userId) {
              localStorage.removeItem(key);
            }
          } catch {
            // Corrupt cache entry: remove it
            localStorage.removeItem(key);
          }
        }
      }
    } catch (e) {
      console.warn('Failed purging legacy cache:', e);
    }
  }
}

export const localQueue = new LocalQueueManager();
