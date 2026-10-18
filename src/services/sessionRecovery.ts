import { CheckingStatus } from '../types';

export interface CheckingDraftRecord {
  studentId: string;
  studentName: string;
  rollNumber: string;
  status?: CheckingStatus;
  remarks?: string;
}

export interface CheckingDraftSession {
  userId: string;
  classId: string;
  className: string;
  subject: string;
  currentIndex: number;
  records: CheckingDraftRecord[];
  mode: 'card' | 'quick';
  timestamp: number;
}

const STORAGE_PREFIX = 'notebookly_draft_';

export const sessionRecovery = {
  getDraftKey(userId: string, classId: string): string {
    return `${STORAGE_PREFIX}${userId}_${classId}`;
  },

  saveDraft(
    userId: string,
    classId: string,
    className: string,
    subject: string,
    currentIndex: number,
    records: CheckingDraftRecord[],
    mode: 'card' | 'quick' = 'card'
  ): void {
    if (!userId || !classId) return;

    try {
      const draft: CheckingDraftSession = {
        userId,
        classId,
        className,
        subject,
        currentIndex,
        records,
        mode,
        timestamp: Date.now(),
      };
      localStorage.setItem(this.getDraftKey(userId, classId), JSON.stringify(draft));
    } catch (e) {
      console.warn('Failed to save session draft:', e);
    }
  },

  getDraft(userId: string, classId: string): CheckingDraftSession | null {
    if (!userId || !classId) return null;

    try {
      const key = this.getDraftKey(userId, classId);
      const raw = localStorage.getItem(key);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as CheckingDraftSession;
      // Validate ownership
      if (parsed.userId && parsed.userId !== userId) {
        return null;
      }

      // Expire draft after 72 hours
      if (Date.now() - parsed.timestamp > 72 * 60 * 60 * 1000) {
        localStorage.removeItem(key);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  },

  getAllDrafts(userId: string): CheckingDraftSession[] {
    if (!userId) return [];
    const drafts: CheckingDraftSession[] = [];
    const userPrefix = `${STORAGE_PREFIX}${userId}_`;

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(userPrefix)) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw) as CheckingDraftSession;
            if (parsed.userId === userId && Date.now() - parsed.timestamp <= 72 * 60 * 60 * 1000) {
              drafts.push(parsed);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Error reading drafts:', e);
    }
    return drafts;
  },

  clearDraft(userId: string, classId: string): void {
    if (!userId || !classId) return;
    try {
      localStorage.removeItem(this.getDraftKey(userId, classId));
    } catch (e) {
      console.warn('Failed to clear draft:', e);
    }
  },

  clearAllUserDrafts(userId: string): void {
    if (!userId) return;
    try {
      const userPrefix = `${STORAGE_PREFIX}${userId}_`;
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith(userPrefix)) {
          localStorage.removeItem(key);
        }
      }
    } catch (e) {
      console.warn('Failed to clear all drafts for user:', e);
    }
  },

  purgeUnscopedDrafts(): void {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('notebookly_draft_session_')) {
          localStorage.removeItem(key);
        }
      }
    } catch (e) {
      console.warn('Failed purging legacy drafts:', e);
    }
  },
};
