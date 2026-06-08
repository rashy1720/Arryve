import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../../_lib/session';
import { enrollByEmail } from '../../_lib/sequenceEngine';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const sequenceId = typeof req.query.id === 'string' ? req.query.id : '';
  const b = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof b.email === 'string' ? b.email : '';
  if (!sequenceId || !email) return res.status(400).json({ error: 'sequence id and email required' });

  try {
    const result = await enrollByEmail(sequenceId, email);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({ error: (err as Error).message });
  }
}
