import { beforeAll, describe, expect, it } from 'vitest';
import {
  SESSION,
  STATE,
  sessionCookie,
  clearSessionCookie,
  readAdminId,
  stateCookie,
  clearStateCookie,
  readState,
} from './session';

beforeAll(() => {
  process.env.SESSION_SECRET = 'test-session-secret';
});

// Extract the `name=value` portion of a Set-Cookie string for use as a Cookie header.
function asCookieHeader(setCookie: string): string {
  return setCookie.split(';')[0];
}

describe('session cookie', () => {
  it('round-trips an admin id', () => {
    const setCookie = sessionCookie('admin-42');
    expect(setCookie).toContain(`${SESSION}=`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toMatch(/Max-Age=\d+/);
    expect(readAdminId(asCookieHeader(setCookie))).toBe('admin-42');
  });

  it('clears with Max-Age=0', () => {
    expect(clearSessionCookie()).toContain('Max-Age=0');
  });

  it('returns null when no cookie present', () => {
    expect(readAdminId(undefined)).toBeNull();
    expect(readAdminId('')).toBeNull();
    expect(readAdminId('other=value')).toBeNull();
  });

  it('returns null for a tampered token', () => {
    const setCookie = sessionCookie('admin-42');
    const tampered = asCookieHeader(setCookie).replace(/.$/, 'X');
    expect(readAdminId(tampered)).toBeNull();
  });
});

describe('state cookie', () => {
  it('round-trips a state value', () => {
    const setCookie = stateCookie('rnd-state');
    expect(setCookie).toContain(`${STATE}=rnd-state`);
    expect(readState(asCookieHeader(setCookie))).toBe('rnd-state');
  });

  it('reads state alongside other cookies', () => {
    const header = `${SESSION}=abc; ${STATE}=mystate; foo=bar`;
    expect(readState(header)).toBe('mystate');
  });

  it('clears with Max-Age=0', () => {
    expect(clearStateCookie()).toContain('Max-Age=0');
  });

  it('returns null when absent', () => {
    expect(readState('foo=bar')).toBeNull();
  });
});
