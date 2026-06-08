export type GmailHeader = { name?: string | null; value?: string | null };

export type GmailPart = {
  mimeType?: string | null;
  headers?: GmailHeader[];
  body?: { data?: string | null } | null;
  parts?: GmailPart[];
};

export type GmailMessagePayload = {
  id?: string | null;
  threadId?: string | null;
  internalDate?: string | null;
  payload?: GmailPart | null;
};

export type Direction = 'OUTBOUND' | 'INBOUND';

export type ParsedMessage = {
  gmailMessageId: string;
  gmailThreadId: string;
  subject: string;
  fromEmail: string;
  toEmail: string;
  bodyHtml: string;
  bodyText: string;
  direction: Direction;
  sentAt: Date | null;
  receivedAt: Date | null;
};

export function extractHeader(headers: GmailHeader[] | undefined, name: string): string {
  const lower = name.toLowerCase();
  const found = (headers ?? []).find((h) => (h.name ?? '').toLowerCase() === lower);
  return found?.value ?? '';
}

export function parseAddress(headerValue: string): string {
  const angle = headerValue.match(/<([^>]+)>/);
  const candidate = (angle ? angle[1] : headerValue).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate) ? candidate : '';
}

export function decodeBase64Url(data: string | null | undefined): string {
  if (!data) return '';
  return Buffer.from(data, 'base64url').toString('utf8');
}

function collectBodies(part: GmailPart | undefined, acc: { html: string; text: string }): void {
  if (!part) return;
  const mime = part.mimeType ?? '';
  if (mime === 'text/html' && !acc.html) acc.html = decodeBase64Url(part.body?.data);
  if (mime === 'text/plain' && !acc.text) acc.text = decodeBase64Url(part.body?.data);
  for (const child of part.parts ?? []) collectBodies(child, acc);
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

export function parseGmailMessage(msg: GmailMessagePayload, mailboxEmail: string): ParsedMessage {
  const headers = msg.payload?.headers;
  const fromEmail = parseAddress(extractHeader(headers, 'From'));
  const toEmail = parseAddress(extractHeader(headers, 'To'));
  const bodies = { html: '', text: '' };
  collectBodies(msg.payload ?? undefined, bodies);
  if (!bodies.text && bodies.html) bodies.text = stripHtml(bodies.html);

  const direction: Direction = fromEmail === mailboxEmail.toLowerCase() ? 'OUTBOUND' : 'INBOUND';
  const ts = msg.internalDate ? new Date(Number(msg.internalDate)) : null;

  return {
    gmailMessageId: msg.id ?? '',
    gmailThreadId: msg.threadId ?? '',
    subject: extractHeader(headers, 'Subject'),
    fromEmail,
    toEmail,
    bodyHtml: bodies.html,
    bodyText: bodies.text,
    direction,
    sentAt: direction === 'OUTBOUND' ? ts : null,
    receivedAt: direction === 'INBOUND' ? ts : null,
  };
}
