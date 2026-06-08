import { prisma } from './prisma';
import { authedGmail } from './gmailClient';
import { requireEnv } from './env';
import { signToken, randomToken } from './crypto';
import { prepareOutboundHtml } from './tracking';
import { buildRawMessage } from './mime';
import { domainOf, displayNameParts } from './derive';

const MAILING_ADDRESS = 'Arryve, Cincinnati, OH';
const DAILY_CAP = 200;

export type SendInput = {
  accountId: string;
  toEmail: string;
  subject: string;
  html: string;
  gmailThreadId?: string | null; // present for replies
  inReplyToMessageId?: string | null; // RFC Message-ID, optional
  enrollmentId?: string | null; // present for sequence sends
};

export type SendResult = { messageId: string; gmailMessageId: string; gmailThreadId: string };

function htmlToText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function resolveContactForSend(email: string): Promise<{ prospectId: string; contactId: string }> {
  const domain = domainOf(email);
  let prospect = domain ? await prisma.prospect.findFirst({ where: { domain } }) : null;
  if (!prospect) {
    prospect = await prisma.prospect.create({ data: { name: domain || email, domain: domain || null } });
  }
  const { firstName, lastName } = displayNameParts(email);
  const contact = await prisma.contact.upsert({
    where: { email },
    create: { email, prospectId: prospect.id, firstName, lastName },
    update: {},
  });
  return { prospectId: prospect.id, contactId: contact.id };
}

export async function sendEmail(input: SendInput): Promise<SendResult> {
  const account = await prisma.gmailAccount.findUnique({ where: { id: input.accountId } });
  if (!account) throw new Error('mailbox not found');

  const toEmail = input.toEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) throw new Error('invalid recipient');

  const suppressed = await prisma.suppression.findUnique({ where: { email: toEmail } });
  if (suppressed) throw new Error('recipient is suppressed');

  // Self-resetting daily cap: count today's outbound rows for this mailbox.
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const sentToday = await prisma.emailMessage.count({
    where: { gmailAccountId: account.id, direction: 'OUTBOUND', sentAt: { gte: startOfDay } },
  });
  if (sentToday >= DAILY_CAP) throw new Error('daily send cap reached');

  const baseUrl = requireEnv('APP_BASE_URL');
  const openToken = randomToken(16);
  const unsubToken = signToken(toEmail);
  const prepared = prepareOutboundHtml({
    html: input.html,
    baseUrl,
    openToken,
    unsubToken,
    mailingAddress: MAILING_ADDRESS,
    makeLinkToken: () => randomToken(12),
  });

  const raw = buildRawMessage({
    fromEmail: account.email,
    toEmail,
    subject: input.subject,
    html: prepared.html,
    inReplyTo: input.inReplyToMessageId ?? null,
  });

  const gmail = await authedGmail(account);
  const { data } = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw, threadId: input.gmailThreadId ?? undefined },
  });

  const gmailMessageId = data.id ?? `local-${randomToken(8)}`;
  const gmailThreadId = data.threadId ?? input.gmailThreadId ?? gmailMessageId;
  const { prospectId, contactId } = await resolveContactForSend(toEmail);

  const message = await prisma.emailMessage.create({
    data: {
      direction: 'OUTBOUND',
      prospectId,
      contactId,
      gmailAccountId: account.id,
      gmailMessageId,
      gmailThreadId,
      subject: input.subject,
      bodyHtml: prepared.html,
      bodyText: htmlToText(input.html),
      fromEmail: account.email,
      toEmail,
      enrollmentId: input.enrollmentId ?? null,
      openToken,
      sentAt: new Date(),
    },
  });

  if (prepared.links.length > 0) {
    await prisma.trackedLink.createMany({
      data: prepared.links.map((l) => ({
        emailMessageId: message.id,
        token: l.token,
        originalUrl: l.originalUrl,
      })),
    });
  }
  await prisma.emailEvent.create({ data: { emailMessageId: message.id, type: 'DELIVERED' } });

  return { messageId: message.id, gmailMessageId, gmailThreadId };
}
