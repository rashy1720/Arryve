import { beforeAll, describe, expect, it } from 'vitest';
import {
  encryptSecret,
  decryptSecret,
  signToken,
  verifyToken,
  randomToken,
} from './crypto';

beforeAll(() => {
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  process.env.SESSION_SECRET = 'test-session-secret';
});

describe('encryptSecret / decryptSecret', () => {
  it('round-trips a secret', () => {
    const plain = 'refresh-token-value-12345';
    const enc = encryptSecret(plain);
    expect(enc).not.toContain(plain);
    expect(decryptSecret(enc)).toBe(plain);
  });

  it('produces a different ciphertext each time (random IV)', () => {
    const a = encryptSecret('same');
    const b = encryptSecret('same');
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe('same');
    expect(decryptSecret(b)).toBe('same');
  });

  it('rejects tampered ciphertext', () => {
    const enc = encryptSecret('tamper-me');
    const parts = enc.split('.');
    const cipherBytes = Buffer.from(parts[2], 'base64');
    cipherBytes[0] ^= 0xff;
    parts[2] = cipherBytes.toString('base64');
    expect(() => decryptSecret(parts.join('.'))).toThrow();
  });
});

describe('signToken / verifyToken', () => {
  it('round-trips a payload', () => {
    const token = signToken('admin-123');
    expect(verifyToken(token)).toBe('admin-123');
  });

  it('returns null for a bad signature', () => {
    const token = signToken('admin-123');
    const [body] = token.split('.');
    expect(verifyToken(`${body}.deadbeef`)).toBeNull();
  });

  it('returns null for a malformed token', () => {
    expect(verifyToken('not-a-token')).toBeNull();
  });
});

describe('randomToken', () => {
  it('generates unique url-safe tokens', () => {
    const a = randomToken();
    const b = randomToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('respects the byte length argument', () => {
    const t = randomToken(16);
    expect(Buffer.from(t, 'base64url').length).toBe(16);
  });
});
