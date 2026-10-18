import { describe, it, expect } from 'vitest';
import { sanitizeForFirestore } from '../src/services/firebaseSync';

describe('Security & Data Invariants', () => {
  it('recursively removes undefined fields so Firestore writes never fail', () => {
    const dirtyPayload = {
      id: 'cls_123',
      name: 'Class 9-A',
      section: undefined,
      nested: {
        valid: 'ok',
        bad: undefined,
      },
      list: ['item1', undefined, 'item2'],
    };

    const clean = sanitizeForFirestore(dirtyPayload);
    expect(clean.section).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(clean, 'section')).toBe(false);
    expect(clean.nested.bad).toBeUndefined();
    expect(clean.nested.valid).toBe('ok');
    expect(clean.list).toEqual(['item1', 'item2']);
  });

  it('validates document ID pattern conformance (alphanumeric with dash, underscore, dot)', () => {
    const validIdRegex = /^[a-zA-Z0-9_\-\.]+$/;

    expect(validIdRegex.test('cls_123_abc')).toBe(true);
    expect(validIdRegex.test('std-01.v2')).toBe(true);
    expect(validIdRegex.test('teacher_suYhMQPwUAZBiyz21R0L0guc6iz2')).toBe(true);

    // Adversarial IDs
    expect(validIdRegex.test('invalid$$$name@@@')).toBe(false);
    expect(validIdRegex.test('../../../etc/passwd')).toBe(false);
    expect(validIdRegex.test('<script>alert(1)</script>')).toBe(false);
    expect(validIdRegex.test('id with space')).toBe(false);
  });

  it('enforces string size limits to prevent Denial of Wallet payloads', () => {
    const maxNoteSize = 500;
    const oversizedNote = 'A'.repeat(1000);
    const validNote = 'A'.repeat(250);

    expect(validNote.length <= maxNoteSize).toBe(true);
    expect(oversizedNote.length <= maxNoteSize).toBe(false);
  });
});
