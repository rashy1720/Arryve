import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../_lib/prisma';
import { readAdminId } from '../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const id = typeof req.query.id === 'string' ? req.query.id : '';
  if (!id) return res.status(400).json({ error: 'missing thread id' });

  const messages = await prisma.emailMessage.findMany({
    where: { gmailThreadId: id },
    orderBy: [{ sentAt: 'asc' }, { receivedAt: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      direction: true,
      subject: true,
      fromEmail: true,
      toEmail: true,
      bodyHtml: true,
      bodyText: true,
      sentAt: true,
      receivedAt: true,
      createdAt: true,
      contact: { select: { id: true, email: true, firstName: true, lastName: true } },
      events: { select: { type: true, occurredAt: true }, orderBy: { occurredAt: 'asc' } },
    },
  });

  if (messages.length === 0) return res.status(404).json({ error: 'thread not found' });
  return res.status(200).json({ gmailThreadId: id, messages });
}
