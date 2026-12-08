/**
 * Haptic feedback for rapid teacher checking operations, respecting user preferences.
 */
import { getCheckingPreferences } from '../utils/preferences';

function canVibrate(): boolean {
  if (!getCheckingPreferences().feedbackEnabled) return false;
  return typeof navigator !== 'undefined' && 'vibrate' in navigator;
}

export const haptics = {
  light(): void {
    if (!canVibrate()) return;
    try {
      navigator.vibrate(15);
    } catch {
      // Ignore if disabled/unsupported
    }
  },

  medium(): void {
    if (!canVibrate()) return;
    try {
      navigator.vibrate(25);
    } catch {
      // Ignore if disabled/unsupported
    }
  },

  success(): void {
    if (!canVibrate()) return;
    try {
      navigator.vibrate([20, 30, 20]);
    } catch {
      // Ignore
    }
  },

  warning(): void {
    if (!canVibrate()) return;
    try {
      navigator.vibrate([40, 40, 40]);
    } catch {
      // Ignore
    }
  },

  error(): void {
    if (!canVibrate()) return;
    try {
      navigator.vibrate([50, 50, 80]);
    } catch {
      // Ignore
    }
  },
};
