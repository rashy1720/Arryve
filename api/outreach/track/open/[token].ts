import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../../_lib/prisma';
import { transparentGif } from '../../_lib/tracking';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  if (token) {
    const message = await prisma.emailMessage.findUnique({
      where: { openToken: token },
      select: { id: true },
    });
    if (message) {
      const forwarded = req.headers['x-forwarded-for'];
      await prisma.emailEvent.create({
        data: {
          emailMessageId: message.id,
          type: 'OPEN',
          ipAddress: typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null,
          userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
        },
      });
    }
  }

  return res.status(200).send(transparentGif());
}
