import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { tickSequences } from '../_lib/sequenceEngine';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const cronSecret = process.env.CRON_SECRET;
  const authed =
    !!readAdminId(req.headers.cookie) ||
    (!!cronSecret && req.headers.authorization === `Bearer ${cronSecret}`);
  if (!authed) return res.status(401).json({ error: 'unauthenticated' });

  const result = await tickSequences();
  return res.status(200).json(result);
}
