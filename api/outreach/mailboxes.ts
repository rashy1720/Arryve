import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from './_lib/prisma';
import { readAdminId } from './_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });
  const accounts = await prisma.gmailAccount.findMany({
    select: { id: true, email: true, status: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  return res.status(200).json({ accounts });
}
