import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from './_lib/prisma';
import { readAdminId } from './_lib/session';
import { summarizeThreads, type ThreadMessageRow, type ThreadStatus } from './_lib/threadView';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const mailboxId = typeof req.query.mailboxId === 'string' ? req.query.mailboxId : undefined;
  const contactId = typeof req.query.contactId === 'string' ? req.query.contactId : undefined;
  const status = typeof req.query.status === 'string' ? (req.query.status as ThreadStatus) : undefined;

  const messages = await prisma.emailMessage.findMany({
    where: { ...(mailboxId ? { gmailAccountId: mailboxId } : {}), ...(contactId ? { contactId } : {}) },
    select: {
      gmailThreadId: true,
      subject: true,
      fromEmail: true,
      toEmail: true,
      direction: true,
      sentAt: true,
      receivedAt: true,
      createdAt: true,
      events: { select: { type: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 2000,
  });

  const rows: ThreadMessageRow[] = messages.map((m) => ({
    gmailThreadId: m.gmailThreadId,
    subject: m.subject,
    fromEmail: m.fromEmail,
    toEmail: m.toEmail,
    direction: m.direction,
    activityAt: (m.receivedAt ?? m.sentAt ?? m.createdAt).toISOString(),
    events: m.events,
  }));

  let threads = summarizeThreads(rows);
  if (status) threads = threads.filter((t) => t.status === status);
  return res.status(200).json({ threads });
}
