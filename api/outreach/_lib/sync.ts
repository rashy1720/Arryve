import type { gmail_v1 } from 'googleapis';
import { prisma } from './prisma';
import { authedGmail } from './gmailClient';
import { parseGmailMessage, parseAddress, extractHeader, type ParsedMessage } from './gmailParse';
import { domainOf, displayNameParts } from './derive';

const BOOTSTRAP_LIMIT = 50;

// Find-or-create the Prospect (by domain) and Contact (by email) for an address.
async function resolveContact(
  email: string,
  fromHeader: string,
): Promise<{ prospectId: string; contactId: string } | null> {
  if (!email) return null;
  const domain = domainOf(email);
  let prospect = domain ? await prisma.prospect.findFirst({ where: { domain } }) : null;
  if (!prospect) {
    prospect = await prisma.prospect.create({ data: { name: domain || email, domain: domain || null } });
  }
  const { firstName, lastName } = displayNameParts(fromHeader);
  const contact = await prisma.contact.upsert({
    where: { email },
    create: { email, prospectId: prospect.id, firstName, lastName },
    update: {},
  });
  return { prospectId: prospect.id, contactId: contact.id };
}

// Persist one parsed message; record a REPLY event for inbound messages on a
// thread that already has an outbound message.
async function persistMessage(parsed: ParsedMessage, accountId: string, fromHeader: string): Promise<boolean> {
  if (!parsed.gmailMessageId || !parsed.gmailThreadId) return false;
  const existing = await prisma.emailMessage.findUnique({ where: { gmailMessageId: parsed.gmailMessageId } });
  if (existing) return false;

  // The non-mailbox party drives prospect/contact attribution.
  const counterparty = parsed.direction === 'INBOUND' ? parsed.fromEmail : parsed.toEmail;
  const resolved = await resolveContact(counterparty, fromHeader);
  if (!resolved) return false;

  const message = await prisma.emailMessage.create({
    data: {
      direction: parsed.direction,
      prospectId: resolved.prospectId,
      contactId: resolved.contactId,
      gmailAccountId: accountId,
      gmailMessageId: parsed.gmailMessageId,
      gmailThreadId: parsed.gmailThreadId,
      subject: parsed.subject,
      bodyHtml: parsed.bodyHtml,
      bodyText: parsed.bodyText,
      fromEmail: parsed.fromEmail,
      toEmail: parsed.toEmail,
      sentAt: parsed.sentAt,
      receivedAt: parsed.receivedAt,
    },
  });

  if (parsed.direction === 'INBOUND') {
    const priorOutbound = await prisma.emailMessage.findFirst({
      where: { gmailThreadId: parsed.gmailThreadId, direction: 'OUTBOUND' },
    });
    if (priorOutbound) {
      await prisma.emailEvent.create({
        data: { emailMessageId: message.id, type: 'REPLY', occurredAt: parsed.receivedAt ?? new Date() },
      });
      // A reply ends the drip: stop any active enrollments for this contact.
      await prisma.sequenceEnrollment.updateMany({
        where: { contactId: resolved.contactId, status: 'ACTIVE' },
        data: { status: 'STOPPED' },
      });
    }
  }
  return true;
}

async function fetchAndPersist(
  gmail: gmail_v1.Gmail,
  id: string,
  accountId: string,
  mailbox: string,
): Promise<boolean> {
  const { data } = await gmail.users.messages.get({ userId: 'me', id, format: 'full' });
  const fromHeader = extractHeader(data.payload?.headers ?? undefined, 'From');
  const parsed = parseGmailMessage(data, mailbox);
  // Guard: skip messages we can't attribute to a real address.
  if (!parseAddress(parsed.fromEmail) && !parseAddress(parsed.toEmail)) return false;
  return persistMessage(parsed, accountId, fromHeader);
}

export async function syncAccount(accountId: string): Promise<{ synced: number }> {
  const account = await prisma.gmailAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('Gmail account not found');
  const gmail = await authedGmail(account);

  let synced = 0;
  const messageIds: string[] = [];

  if (!account.lastHistoryId) {
    // Bootstrap: pull the most recent messages once.
    const { data } = await gmail.users.messages.list({ userId: 'me', maxResults: BOOTSTRAP_LIMIT });
    for (const m of data.messages ?? []) if (m.id) messageIds.push(m.id);
  } else {
    // Incremental: collect messages added since the last sync.
    let pageToken: string | undefined;
    do {
      const { data } = await gmail.users.history.list({
        userId: 'me',
        startHistoryId: account.lastHistoryId,
        historyTypes: ['messageAdded'],
        pageToken,
      });
      for (const h of data.history ?? []) {
        for (const added of h.messagesAdded ?? []) {
          if (added.message?.id) messageIds.push(added.message.id);
        }
      }
      pageToken = data.nextPageToken ?? undefined;
    } while (pageToken);
  }

  for (const id of Array.from(new Set(messageIds))) {
    if (await fetchAndPersist(gmail, id, accountId, account.email)) synced += 1;
  }

  const { data: profile } = await gmail.users.getProfile({ userId: 'me' });
  if (profile.historyId) {
    await prisma.gmailAccount.update({
      where: { id: accountId },
      data: { lastHistoryId: String(profile.historyId) },
    });
  }

  return { synced };
}
