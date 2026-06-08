import { signToken, verifyToken } from './crypto';

export const SESSION = 'oa_session';
export const STATE = 'oa_oauth_state';

const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const STATE_MAX_AGE = 600; // 10 minutes

const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

export function sessionCookie(adminId: string): string {
  return `${SESSION}=${signToken(adminId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE}${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

export function readAdminId(cookieHeader: string | undefined): string | null {
  const token = parseCookies(cookieHeader)[SESSION];
  if (!token) return null;
  return verifyToken(token);
}

export function stateCookie(state: string): string {
  return `${STATE}=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${STATE_MAX_AGE}${secure}`;
}

export function clearStateCookie(): string {
  return `${STATE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

export function readState(cookieHeader: string | undefined): string | null {
  return parseCookies(cookieHeader)[STATE] ?? null;
}
