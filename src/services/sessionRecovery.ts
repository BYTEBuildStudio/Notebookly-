import { CheckingStatus } from '../types';

export interface CheckingDraftRecord {
  studentId: string;
  studentName: string;
  rollNumber: string;
  status?: CheckingStatus;
  remarks?: string;
}

export interface CheckingDraftSession {
  classId: string;
  className: string;
  subject: string;
  currentIndex: number;
  records: CheckingDraftRecord[];
  mode: 'card' | 'quick';
  timestamp: number;
}

const STORAGE_PREFIX = 'notebookly_draft_session_';

export const sessionRecovery = {
  saveDraft(
    classId: string,
    className: string,
    subject: string,
    currentIndex: number,
    records: CheckingDraftRecord[],
    mode: 'card' | 'quick' = 'card'
  ): void {
    try {
      const draft: CheckingDraftSession = {
        classId,
        className,
        subject,
        currentIndex,
        records,
        mode,
        timestamp: Date.now(),
      };
      localStorage.setItem(`${STORAGE_PREFIX}${classId}`, JSON.stringify(draft));
    } catch (e) {
      console.warn('Failed to save session draft:', e);
    }
  },

  getDraft(classId: string): CheckingDraftSession | null {
    try {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${classId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CheckingDraftSession;
      // Expire draft after 72 hours
      if (Date.now() - parsed.timestamp > 72 * 60 * 60 * 1000) {
        localStorage.removeItem(`${STORAGE_PREFIX}${classId}`);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  },

  getAllDrafts(): CheckingDraftSession[] {
    const drafts: CheckingDraftSession[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORAGE_PREFIX)) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw) as CheckingDraftSession;
            if (Date.now() - parsed.timestamp <= 72 * 60 * 60 * 1000) {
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

  clearDraft(classId: string): void {
    try {
      localStorage.removeItem(`${STORAGE_PREFIX}${classId}`);
    } catch (e) {
      console.warn('Failed to clear draft:', e);
    }
  },
};
