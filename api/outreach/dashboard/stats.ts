import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { prisma } from '../_lib/prisma';
import { messageOutcome, summarizeFunnel } from '../_lib/stats';

const RECENT_LIMIT = 25;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const outbound = await prisma.emailMessage.findMany({
    where: { direction: 'OUTBOUND' },
    orderBy: { sentAt: 'desc' },
    select: {
      id: true,
      subject: true,
      toEmail: true,
      sentAt: true,
      events: { select: { type: true } },
      contact: { select: { firstName: true, lastName: true } },
    },
  });

  const funnel = summarizeFunnel(outbound.map((m) => ({ events: m.events })));

  const recent = outbound.slice(0, RECENT_LIMIT).map((m) => ({
    id: m.id,
    toEmail: m.toEmail,
    name: [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' ') || null,
    subject: m.subject,
    sentAt: m.sentAt ? m.sentAt.toISOString() : null,
    outcome: messageOutcome(m.events),
  }));

  const unsubscribed = await prisma.suppression.count({ where: { reason: 'UNSUBSCRIBED' } });

  const sequenceRows = await prisma.sequence.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      _count: { select: { enrollments: true } },
      enrollments: { select: { messages: { select: { events: { select: { type: true } } } } } },
    },
  });

  const sequences = sequenceRows.map((s) => {
    const messages = s.enrollments.flatMap((e) => e.messages);
    const f = summarizeFunnel(messages.map((m) => ({ events: m.events })));
    return {
      id: s.id,
      name: s.name,
      enrolled: s._count.enrollments,
      sent: f.sent,
      replied: f.replied,
      replyRate: f.replyRate,
    };
  });

  return res.status(200).json({ funnel, unsubscribed, recent, sequences });
}
