import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../_lib/prisma';
import { readAdminId } from '../_lib/session';
import { syncAccount } from '../_lib/sync';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId : '';
  const accounts = accountId
    ? [{ id: accountId }]
    : await prisma.gmailAccount.findMany({ where: { status: 'CONNECTED' }, select: { id: true } });

  const results: { accountId: string; synced?: number; error?: string }[] = [];
  for (const a of accounts) {
    try {
      const { synced } = await syncAccount(a.id);
      results.push({ accountId: a.id, synced });
    } catch (err) {
      results.push({ accountId: a.id, error: (err as Error).message });
    }
  }
  return res.status(200).json({ results });
}
