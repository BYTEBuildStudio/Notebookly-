import { describe, it, expect, beforeEach } from 'vitest';
import { localQueue } from '../src/services/localQueue';

describe('Local Queue Manager', () => {
  beforeEach(() => {
    // Clear storage before each test
    localStorage.clear();
  });

  it('enqueues actions scoped to specific user', () => {
    const actionId = localQueue.enqueue('CREATE_CLASS', { id: 'cls_1', name: 'Class 9-A' }, 'user_A');
    expect(actionId).toBeDefined();

    const queueA = localQueue.getQueue('user_A');
    expect(queueA.length).toBe(1);
    expect(queueA[0].userId).toBe('user_A');
    expect(queueA[0].type).toBe('CREATE_CLASS');

    // User B must have an empty queue
    const queueB = localQueue.getQueue('user_B');
    expect(queueB.length).toBe(0);
  });

  it('deduplicates rapid repeated actions within 1 second', () => {
    localQueue.enqueue('CREATE_CLASS', { id: 'cls_duplicate', name: 'Class 9-A' }, 'user_A');
    localQueue.enqueue('CREATE_CLASS', { id: 'cls_duplicate', name: 'Class 9-A' }, 'user_A');

    const queue = localQueue.getQueue('user_A');
    expect(queue.length).toBe(1);
  });

  it('updates action retry count and persists to storage', () => {
    const actionId = localQueue.enqueue('CREATE_STUDENT', { id: 'std_1' }, 'user_A');
    localQueue.updateAction('user_A', actionId, { retryCount: 2, lastError: 'Network failure' });

    const updated = localQueue.getQueue('user_A')[0];
    expect(updated.retryCount).toBe(2);
    expect(updated.lastError).toBe('Network failure');
  });

  it('dead-letters actions that permanently fail', () => {
    const actionId = localQueue.enqueue('DELETE_CLASS', { id: 'cls_1' }, 'user_A');
    localQueue.deadLetter('user_A', actionId, 'Permission denied by security rules');

    // Should be removed from pending queue
    expect(localQueue.getPendingCount('user_A')).toBe(0);

    // Should appear in Dead Letter Queue
    const dlq = localQueue.getDeadLetterQueue('user_A');
    expect(dlq.length).toBe(1);
    expect(dlq[0].id).toBe(actionId);
    expect(dlq[0].lastError).toBe('Permission denied by security rules');
  });

  it('enforces tenant-isolated entity caching', () => {
    localQueue.setCachedEntity('test_key', { secret: 'user_A_data' }, 'user_A');

    // User A can read their own cached data
    const readA = localQueue.getCachedEntity<{ secret: string }>('test_key', 'user_A');
    expect(readA?.secret).toBe('user_A_data');

    // User B cannot read User A cached data
    const readB = localQueue.getCachedEntity<{ secret: string }>('test_key', 'user_B');
    expect(readB).toBeNull();
  });

  it('clears all user cache on logout without affecting other users', () => {
    localQueue.setCachedEntity('classes', ['Class A'], 'user_A');
    localQueue.setCachedEntity('classes', ['Class B'], 'user_B');

    localQueue.clearUserCache('user_A');

    expect(localQueue.getCachedEntity('classes', 'user_A')).toBeNull();
    expect(localQueue.getCachedEntity('classes', 'user_B')).toEqual(['Class B']);
  });
});
