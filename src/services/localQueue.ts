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
}

const QUEUE_STORAGE_KEY = 'notebookly_offline_action_queue';
const CACHE_PREFIX = 'notebookly_cache_';

type QueueListener = (pendingCount: number) => void;

class LocalQueueManager {
  private listeners: Set<QueueListener> = new Set();

  public subscribe(listener: QueueListener): () => void {
    this.listeners.add(listener);
    listener(this.getPendingCount());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const count = this.getPendingCount();
    this.listeners.forEach((fn) => fn(count));
  }

  public getQueue(): QueuedAction[] {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.warn('Failed to parse offline action queue:', e);
      return [];
    }
  }

  public getPendingCount(): number {
    return this.getQueue().length;
  }

  public enqueue(type: QueueActionType, payload: any, userId: string): string {
    const actionId = `action_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const action: QueuedAction = {
      id: actionId,
      type,
      payload,
      userId,
      createdAt: Date.now(),
      retryCount: 0,
    };

    const queue = this.getQueue();
    queue.push(action);
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    } catch (e) {
      console.error('Failed to persist action in queue:', e);
    }

    this.notify();
    return actionId;
  }

  public remove(actionId: string): void {
    const queue = this.getQueue().filter((a) => a.id !== actionId);
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    } catch (e) {
      console.error('Failed to update queue:', e);
    }
    this.notify();
  }

  public clear(): void {
    try {
      localStorage.removeItem(QUEUE_STORAGE_KEY);
    } catch (e) {
      console.error('Failed to clear queue:', e);
    }
    this.notify();
  }

  // Local entity caching for instant offline reads
  public setCachedEntity(key: string, data: any): void {
    try {
      localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify({ data, timestamp: Date.now() }));
    } catch (e) {
      // LocalStorage quota might be full; ignore gracefully
    }
  }

  public getCachedEntity<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed.data as T;
    } catch (e) {
      return null;
    }
  }
}

export const localQueue = new LocalQueueManager();
