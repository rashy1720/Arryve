import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { prisma } from '../_lib/prisma';

type StepInput = { waitDays: number; subject: string; bodyHtml: string };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  if (req.method === 'GET') {
    const sequences = await prisma.sequence.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        steps: { orderBy: { order: 'asc' } },
        _count: { select: { enrollments: true } },
      },
    });
    return res.status(200).json({
      sequences: sequences.map((s) => ({
        id: s.id,
        name: s.name,
        isActive: s.isActive,
        gmailAccountId: s.gmailAccountId,
        stepCount: s.steps.length,
        enrollmentCount: s._count.enrollments,
        steps: s.steps.map((st) => ({ order: st.order, waitDays: st.waitDays, subject: st.subject })),
      })),
    });
  }

  if (req.method === 'POST') {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    const gmailAccountId = typeof b.gmailAccountId === 'string' ? b.gmailAccountId : '';
    const rawSteps = Array.isArray(b.steps) ? (b.steps as unknown[]) : [];
    if (!name || !gmailAccountId || rawSteps.length === 0) {
      return res.status(400).json({ error: 'name, gmailAccountId, and at least one step required' });
    }

    const account = await prisma.gmailAccount.findUnique({ where: { id: gmailAccountId } });
    if (!account) return res.status(400).json({ error: 'mailbox not found' });

    const steps: StepInput[] = [];
    for (const raw of rawSteps) {
      const s = (raw ?? {}) as Record<string, unknown>;
      const subject = typeof s.subject === 'string' ? s.subject : '';
      const bodyHtml = typeof s.bodyHtml === 'string' ? s.bodyHtml : '';
      const waitDays = typeof s.waitDays === 'number' && s.waitDays >= 0 ? Math.floor(s.waitDays) : 0;
      if (!subject || !bodyHtml) return res.status(400).json({ error: 'each step needs subject and bodyHtml' });
      steps.push({ waitDays, subject, bodyHtml });
    }

    const sequence = await prisma.sequence.create({
      data: {
        name,
        gmailAccountId,
        steps: {
          create: steps.map((s, i) => ({
            order: i + 1,
            waitDays: s.waitDays,
            subject: s.subject,
            bodyHtml: s.bodyHtml,
          })),
        },
      },
      include: { steps: true },
    });
    return res.status(201).json({ id: sequence.id });
  }

  return res.status(405).json({ error: 'GET or POST only' });
}
