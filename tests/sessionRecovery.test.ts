import { describe, it, expect, beforeEach } from 'vitest';
import { sessionRecovery } from '../src/services/sessionRecovery';

describe('Session Recovery Manager', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves and restores drafts scoped to specific teacher UID', () => {
    sessionRecovery.saveDraft(
      'teacher_123',
      'cls_math_9',
      'Class 9 Mathematics',
      'Math',
      2,
      [
        { studentId: 'std_1', studentName: 'Aarav', rollNumber: '01', status: 'COMPLETE' },
        { studentId: 'std_2', studentName: 'Riya', rollNumber: '02', status: 'INCOMPLETE' },
      ],
      'card'
    );

    const draft = sessionRecovery.getDraft('teacher_123', 'cls_math_9');
    expect(draft).not.toBeNull();
    expect(draft?.className).toBe('Class 9 Mathematics');
    expect(draft?.currentIndex).toBe(2);
    expect(draft?.records.length).toBe(2);

    // Another teacher should NOT be able to see this draft
    const otherTeacherDraft = sessionRecovery.getDraft('teacher_456', 'cls_math_9');
    expect(otherTeacherDraft).toBeNull();
  });

  it('clears specific draft upon session completion', () => {
    sessionRecovery.saveDraft('teacher_123', 'cls_1', 'Class 1', 'Sub', 0, []);
    expect(sessionRecovery.getDraft('teacher_123', 'cls_1')).not.toBeNull();

    sessionRecovery.clearDraft('teacher_123', 'cls_1');
    expect(sessionRecovery.getDraft('teacher_123', 'cls_1')).toBeNull();
  });

  it('clears all drafts for user on sign-out', () => {
    sessionRecovery.saveDraft('teacher_123', 'cls_1', 'Class 1', 'Sub', 0, []);
    sessionRecovery.saveDraft('teacher_123', 'cls_2', 'Class 2', 'Sub', 0, []);
    sessionRecovery.saveDraft('teacher_456', 'cls_3', 'Class 3', 'Sub', 0, []);

    sessionRecovery.clearAllUserDrafts('teacher_123');

    expect(sessionRecovery.getDraft('teacher_123', 'cls_1')).toBeNull();
    expect(sessionRecovery.getDraft('teacher_123', 'cls_2')).toBeNull();
    expect(sessionRecovery.getDraft('teacher_456', 'cls_3')).not.toBeNull();
  });

  it('expires drafts older than 72 hours', () => {
    sessionRecovery.saveDraft('teacher_123', 'cls_old', 'Old Class', 'Sub', 0, []);

    // Manually set timestamp to 80 hours ago
    const key = sessionRecovery.getDraftKey('teacher_123', 'cls_old');
    const item = JSON.parse(localStorage.getItem(key)!);
    item.timestamp = Date.now() - 80 * 60 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify(item));

    const draft = sessionRecovery.getDraft('teacher_123', 'cls_old');
    expect(draft).toBeNull();
  });
});
