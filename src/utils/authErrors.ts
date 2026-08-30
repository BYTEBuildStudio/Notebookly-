/**
 * Maps Firebase Auth error codes into friendly user messages.
 */
export function getFriendlyAuthErrorMessage(error: any): string {
  if (!error) return 'An unexpected error occurred. Please try again.';

  const code = error.code || '';
  const message = error.message || '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'The password is too weak. Please use at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please provide a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in cancelled. The popup was closed before completing.';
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
      return message.replace(/^Firebase:\s*/, '') || 'Authentication failed. Please try again.';
  }
}
