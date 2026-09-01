/**
 * Haptic and sound feedback for rapid teacher checking operations
 */

export const haptics = {
  light(): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(15);
      } catch (e) {
        // Ignore if disabled/unsupported
      }
    }
  },

  medium(): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(25);
      } catch (e) {
        // Ignore if disabled/unsupported
      }
    }
  },

  success(): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([20, 30, 20]);
      } catch (e) {
        // Ignore
      }
    }
  },

  warning(): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([40, 40, 40]);
      } catch (e) {
        // Ignore
      }
    }
  },

  error(): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([50, 50, 80]);
      } catch (e) {
        // Ignore
      }
    }
  },
};
