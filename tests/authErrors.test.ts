import { describe, it, expect } from 'vitest';
import { getFriendlyAuthErrorMessage } from '../src/utils/authErrors';

describe('Auth Error Handler', () => {
  it('returns appropriate message for null or empty error', () => {
    expect(getFriendlyAuthErrorMessage(null)).toBe('Something went wrong. Please try again.');
    expect(getFriendlyAuthErrorMessage(undefined)).toBe('Something went wrong. Please try again.');
  });

  it('maps invalid credential error to clear user message', () => {
    const error = { code: 'auth/invalid-credential', message: 'Firebase: Error (auth/invalid-credential).' };
    expect(getFriendlyAuthErrorMessage(error)).toBe('Invalid email or password.');
  });

  it('maps email-already-in-use properly', () => {
    const error = { code: 'auth/email-already-in-use' };
    expect(getFriendlyAuthErrorMessage(error)).toBe('An account with this email already exists. Please log in instead.');
  });

  it('maps weak password properly', () => {
    const error = { code: 'auth/weak-password' };
    expect(getFriendlyAuthErrorMessage(error)).toBe('Your password is too weak. Please use at least 6 characters.');
  });

  it('maps popup-closed-by-user properly', () => {
    const error = { code: 'auth/popup-closed-by-user' };
    expect(getFriendlyAuthErrorMessage(error)).toBe('Google sign-in was cancelled.');
  });

  it('maps too-many-requests properly', () => {
    const error = { code: 'auth/too-many-requests' };
    expect(getFriendlyAuthErrorMessage(error)).toBe('Too many failed login attempts. Please wait a few moments or reset your password.');
  });

  it('extracts nested code from message string if code attribute is missing', () => {
    const error = { message: 'Failed to authenticate (auth/user-disabled)' };
    expect(getFriendlyAuthErrorMessage(error)).toBe('This account has been disabled. Please contact your school administrator.');
  });

  it('explains unauthorized-domain with exact Firebase Console path instead of redirecting to Google button', () => {
    const msg = getFriendlyAuthErrorMessage({ code: 'auth/unauthorized-domain' });
    expect(msg).toContain('Authorized domains');
    expect(msg).toContain('Firebase Console');
    expect(msg).not.toContain('Please click "Continue with Google"');
  });

  it('explains operation-not-allowed clearly for disabled Email/Password provider', () => {
    const msg = getFriendlyAuthErrorMessage({ code: 'auth/operation-not-allowed' });
    expect(msg).toContain('Email/Password sign-in is currently disabled');
    expect(msg).toContain('Sign-in method');
  });

  it('maps account-exists-with-different-credential and web-storage-unsupported clearly', () => {
    expect(getFriendlyAuthErrorMessage({ code: 'auth/account-exists-with-different-credential' })).toContain('different sign-in method');
    expect(getFriendlyAuthErrorMessage({ code: 'auth/web-storage-unsupported' })).toContain('cookies');
  });
});
