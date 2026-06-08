import type { VercelRequest, VercelResponse } from '@vercel/node';
import { consentUrl } from '../../_lib/google';
import { randomToken } from '../../_lib/crypto';
import { stateCookie } from '../../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  try {
    const state = randomToken(16);
    res.setHeader('Set-Cookie', stateCookie(state));
    res.redirect(consentUrl(state));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}
