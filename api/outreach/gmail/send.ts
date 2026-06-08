import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { sendEmail } from '../_lib/send';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const b = (req.body ?? {}) as Record<string, unknown>;
  const accountId = typeof b.accountId === 'string' ? b.accountId : '';
  const toEmail = typeof b.toEmail === 'string' ? b.toEmail : '';
  const subject = typeof b.subject === 'string' ? b.subject : '';
  const html = typeof b.html === 'string' ? b.html : '';
  if (!accountId || !toEmail || !html) {
    return res.status(400).json({ error: 'accountId, toEmail, html required' });
  }

  try {
    const result = await sendEmail({
      accountId,
      toEmail,
      subject,
      html,
      gmailThreadId: typeof b.gmailThreadId === 'string' ? b.gmailThreadId : null,
      inReplyToMessageId: typeof b.inReplyToMessageId === 'string' ? b.inReplyToMessageId : null,
    });
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({ error: (err as Error).message });
  }
}
