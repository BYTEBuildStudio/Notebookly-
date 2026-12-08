/**
 * Persistent teacher checking preferences stored in localStorage.
 */

export interface CheckingPreferences {
  feedbackEnabled: boolean;
  autoAdvance: boolean;
}

const PREFS_KEY = 'notebookly_checking_preferences';

const DEFAULT_PREFS: CheckingPreferences = {
  feedbackEnabled: true,
  autoAdvance: false,
};

export function getCheckingPreferences(): CheckingPreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      feedbackEnabled:
        typeof parsed.feedbackEnabled === 'boolean'
          ? parsed.feedbackEnabled
          : DEFAULT_PREFS.feedbackEnabled,
      autoAdvance:
        typeof parsed.autoAdvance === 'boolean'
          ? parsed.autoAdvance
          : DEFAULT_PREFS.autoAdvance,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveCheckingPreferences(partial: Partial<CheckingPreferences>): CheckingPreferences {
  const merged: CheckingPreferences = {
    ...getCheckingPreferences(),
    ...partial,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
    }
  } catch {
    // Ignore storage quota errors
  }
  return merged;
}
