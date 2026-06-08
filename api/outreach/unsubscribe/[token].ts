import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../_lib/prisma';
import { verifyToken } from '../_lib/crypto';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const email = token ? verifyToken(token) : null;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!email) return res.status(400).send('<p>Invalid unsubscribe link.</p>');

  await prisma.suppression.upsert({
    where: { email },
    create: { email, reason: 'UNSUBSCRIBED' },
    update: {},
  });

  const contacts = await prisma.contact.findMany({ where: { email }, select: { id: true } });
  if (contacts.length > 0) {
    await prisma.sequenceEnrollment.updateMany({
      where: { contactId: { in: contacts.map((c) => c.id) }, status: 'ACTIVE' },
      data: { status: 'STOPPED' },
    });
  }

  return res
    .status(200)
    .send('<p>You have been unsubscribed and will no longer receive emails from us.</p>');
}
