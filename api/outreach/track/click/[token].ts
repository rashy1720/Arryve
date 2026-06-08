import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../../_lib/prisma';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  if (!token) return res.status(400).send('bad link');

  const link = await prisma.trackedLink.findUnique({ where: { token } });
  if (!link) return res.status(404).send('link not found');
  if (!/^https?:\/\//i.test(link.originalUrl)) return res.status(400).send('bad link');

  const forwarded = req.headers['x-forwarded-for'];
  await prisma.emailEvent.create({
    data: {
      emailMessageId: link.emailMessageId,
      type: 'CLICK',
      linkUrl: link.originalUrl,
      ipAddress: typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    },
  });

  return res.redirect(302, link.originalUrl);
}
