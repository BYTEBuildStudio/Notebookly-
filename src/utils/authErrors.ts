/**
 * Maps Firebase Auth error codes into friendly, clear user messages.
 */
export function getFriendlyAuthErrorMessage(error: any): string {
  if (!error) return 'Something went wrong. Please try again.';

  const code = error.code || '';
  const message = (typeof error === 'string' ? error : error.message) || '';

  // Specific custom messages
  if (message === 'Passwords do not match.') return 'Passwords do not match.';
  if (message === 'Your password is too weak.') return 'Your password is too weak.';
  if (message === 'Please enter a valid email address.') return 'Please enter a valid email address.';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-login-credentials':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'This email is already registered.';
    case 'auth/weak-password':
      return 'Your password is too weak.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by the browser. Please allow popups for this site.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many failed login attempts. Please wait a few moments or reset your password.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact your school administrator.';
    default:
      if (message.includes('auth/')) {
        const match = message.match(/\((auth\/[^)]+)\)/);
        if (match && match[1]) {
          return getFriendlyAuthErrorMessage({ code: match[1] });
        }
      }
      return 'Something went wrong. Please try again.';
  }
}

