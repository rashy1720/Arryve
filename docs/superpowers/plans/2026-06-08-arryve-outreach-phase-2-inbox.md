# Arryve Outreach — Phase 2 (Inbox) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sync Gmail messages from connected mailboxes into the platform's Postgres and present them as a unified, filterable threaded inbox in the outreach console.

**Architecture:** Pure-logic helpers (Gmail payload parsing, prospect/contact derivation, thread summarisation) live in `api/outreach/_lib/*` and are unit-tested with Vitest. A thin `syncAccount` orchestrator pulls messages via the Gmail History API (incremental) or `messages.list` (first-run bootstrap), parses them, find-or-creates Prospect/Contact, upserts `EmailMessage`, and records `EmailEvent(REPLY)` for inbound replies. Read endpoints (`threads`, `threads/[id]`) feed a React inbox added to the existing `src/outreach` SPA entry.

**Tech Stack:** TypeScript, `@vercel/node` serverless functions, Prisma 6.19.2 + Postgres, `googleapis` (Gmail v1), React 19 + Tailwind 4, Vitest 4.

**Builds on Phase 1 (already committed):** `_lib/prisma.ts` (`prisma`), `_lib/env.ts` (`requireEnv`), `_lib/crypto.ts` (`encryptSecret`/`decryptSecret`), `_lib/google.ts` (`makeOAuthClient`, `WORKSPACE_DOMAIN`), `_lib/session.ts` (`readAdminId`), and the Prisma models `GmailAccount`, `Prospect`, `Contact`, `EmailMessage`, `EmailEvent`. Frontend entry `src/outreach/{main,OutreachApp,SignIn,Shell,api}.tsx`.

**Testing split (honest):** Tasks 1–3 and the Task 8 util are pure logic → real TDD, runnable now with `npm test`. Tasks 4–7 and 9 touch live Gmail/Postgres/DOM → type-checked with `npm run lint` and built with `npx vite build` now; their runtime behaviour is verified manually in Task 10, which is **blocked on the same prerequisites as Phase 1 Task 12** (Supabase URL, Google OAuth client, secrets).

---

## File Structure

**Create (pure logic, unit-tested):**
- `api/outreach/_lib/gmailParse.ts` — decode a Gmail `messages.get` payload into a normalised `ParsedMessage`. Owns: header lookup, address extraction, base64url body decode, MIME part walking, OUTBOUND/INBOUND direction.
- `api/outreach/_lib/derive.ts` — `domainOf(email)` and `displayNameParts(headerValue)` for prospect/contact derivation.
- `api/outreach/_lib/threadView.ts` — `threadStatus(...)` and `summarizeThreads(...)`: pure grouping + status rollup used by the threads endpoint.

**Create (integration — type-checked now, manually verified in Task 10):**
- `api/outreach/_lib/gmailClient.ts` — build an authorised `gmail_v1.Gmail` for a `GmailAccount` (decrypt refresh token, refresh access token, persist, flip `status` on auth failure).
- `api/outreach/_lib/sync.ts` — `syncAccount(accountId)`: History-API incremental / `messages.list` bootstrap → parse → derive → upsert `EmailMessage` → `EmailEvent(REPLY)` → advance `lastHistoryId`.
- `api/outreach/gmail/sync.ts` — POST endpoint, session-guarded, calls `syncAccount`.
- `api/outreach/threads.ts` — GET endpoint, session-guarded, returns thread summaries (DB filters by mailbox/contact; status rollup in-app).
- `api/outreach/threads/[id].ts` — GET endpoint, session-guarded, returns one thread's messages + events.

**Create (frontend):**
- `src/outreach/format.ts` (+ test) — `formatRelativeTime`.
- `src/outreach/Inbox.tsx` — filter bar + thread list + thread detail pane.

**Modify:**
- `src/outreach/api.ts` — add `getThreads`, `getThread`, `syncMailbox` + their types.
- `src/outreach/Shell.tsx` — add Inbox/Mailboxes nav; Inbox is the default view; existing mailbox list moves into a "Mailboxes" view with a per-mailbox Sync button.

---

## Task 1: Gmail message parsing (TDD)

**Files:**
- Create: `api/outreach/_lib/gmailParse.ts`
- Test: `api/outreach/_lib/gmailParse.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import {
  extractHeader,
  parseAddress,
  decodeBase64Url,
  parseGmailMessage,
  type GmailMessagePayload,
} from './gmailParse';

const headers = [
  { name: 'Subject', value: 'Hello there' },
  { name: 'From', value: 'Jane Doe <jane@grandhotel.com>' },
  { name: 'To', value: 'contact@tryarryve.com' },
  { name: 'Date', value: 'Wed, 03 Jun 2026 10:00:00 -0400' },
];

describe('extractHeader', () => {
  it('is case-insensitive and returns empty string when missing', () => {
    expect(extractHeader(headers, 'subject')).toBe('Hello there');
    expect(extractHeader(headers, 'FROM')).toBe('Jane Doe <jane@grandhotel.com>');
    expect(extractHeader(headers, 'Reply-To')).toBe('');
  });
});

describe('parseAddress', () => {
  it('extracts the bare address from a display-name header', () => {
    expect(parseAddress('Jane Doe <jane@grandhotel.com>')).toBe('jane@grandhotel.com');
  });
  it('passes through a bare address and lowercases it', () => {
    expect(parseAddress('Jane@Grandhotel.com')).toBe('jane@grandhotel.com');
  });
  it('returns empty string for junk', () => {
    expect(parseAddress('not an address')).toBe('');
  });
});

describe('decodeBase64Url', () => {
  it('decodes Gmail url-safe base64', () => {
    const data = Buffer.from('<p>Hi</p>', 'utf8').toString('base64url');
    expect(decodeBase64Url(data)).toBe('<p>Hi</p>');
  });
});

describe('parseGmailMessage', () => {
  const payload: GmailMessagePayload = {
    id: 'm1',
    threadId: 't1',
    internalDate: '1717420800000',
    payload: {
      mimeType: 'multipart/alternative',
      headers,
      parts: [
        { mimeType: 'text/plain', body: { data: Buffer.from('Hi there', 'utf8').toString('base64url') } },
        { mimeType: 'text/html', body: { data: Buffer.from('<p>Hi there</p>', 'utf8').toString('base64url') } },
      ],
    },
  };

  it('normalises an inbound message relative to the syncing mailbox', () => {
    const m = parseGmailMessage(payload, 'contact@tryarryve.com');
    expect(m.gmailMessageId).toBe('m1');
    expect(m.gmailThreadId).toBe('t1');
    expect(m.subject).toBe('Hello there');
    expect(m.fromEmail).toBe('jane@grandhotel.com');
    expect(m.toEmail).toBe('contact@tryarryve.com');
    expect(m.bodyText).toBe('Hi there');
    expect(m.bodyHtml).toBe('<p>Hi there</p>');
    expect(m.direction).toBe('INBOUND');
    expect(m.receivedAt?.getTime()).toBe(1717420800000);
    expect(m.sentAt).toBeNull();
  });

  it('marks a message from the mailbox itself as OUTBOUND', () => {
    const m = parseGmailMessage(payload, 'jane@grandhotel.com');
    expect(m.direction).toBe('OUTBOUND');
    expect(m.sentAt?.getTime()).toBe(1717420800000);
    expect(m.receivedAt).toBeNull();
  });

  it('falls back to single-part body and synthesises text from html', () => {
    const single: GmailMessagePayload = {
      id: 'm2',
      threadId: 't2',
      internalDate: '0',
      payload: {
        mimeType: 'text/html',
        headers,
        body: { data: Buffer.from('<p>Only HTML</p>', 'utf8').toString('base64url') },
      },
    };
    const m = parseGmailMessage(single, 'contact@tryarryve.com');
    expect(m.bodyHtml).toBe('<p>Only HTML</p>');
    expect(m.bodyText).toBe('Only HTML');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- gmailParse`
Expected: FAIL — `Cannot find module './gmailParse'`.

- [ ] **Step 3: Write the implementation**

Create `api/outreach/_lib/gmailParse.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- gmailParse`
Expected: PASS (all cases green).

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/gmailParse.ts api/outreach/_lib/gmailParse.test.ts
git commit -m "feat(outreach): gmail message payload parsing (tdd)"
```

---

## Task 2: Prospect/contact derivation helpers (TDD)

**Files:**
- Create: `api/outreach/_lib/derive.ts`
- Test: `api/outreach/_lib/derive.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { domainOf, displayNameParts } from './derive';

describe('domainOf', () => {
  it('returns the lowercased domain', () => {
    expect(domainOf('Jane@GrandHotel.com')).toBe('grandhotel.com');
  });
  it('returns empty string for junk', () => {
    expect(domainOf('nope')).toBe('');
  });
});

describe('displayNameParts', () => {
  it('splits a quoted display name into first/last', () => {
    expect(displayNameParts('Jane Doe <jane@x.com>')).toEqual({ firstName: 'Jane', lastName: 'Doe' });
  });
  it('handles a single-token name', () => {
    expect(displayNameParts('Cher <cher@x.com>')).toEqual({ firstName: 'Cher', lastName: null });
  });
  it('returns nulls when only a bare address is present', () => {
    expect(displayNameParts('jane@x.com')).toEqual({ firstName: null, lastName: null });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- derive`
Expected: FAIL — `Cannot find module './derive'`.

- [ ] **Step 3: Write the implementation**

Create `api/outreach/_lib/derive.ts`:

```ts
export function domainOf(email: string): string {
  const at = email.lastIndexOf('@');
  if (at === -1) return '';
  const domain = email.slice(at + 1).trim().toLowerCase();
  return /^[^\s@]+\.[^\s@]+$/.test(domain) ? domain : '';
}

export function displayNameParts(headerValue: string): {
  firstName: string | null;
  lastName: string | null;
} {
  const angle = headerValue.indexOf('<');
  const namePart = (angle === -1 ? '' : headerValue.slice(0, angle)).trim().replace(/^"|"$/g, '').trim();
  if (!namePart) return { firstName: null, lastName: null };
  const tokens = namePart.split(/\s+/);
  return {
    firstName: tokens[0] ?? null,
    lastName: tokens.length > 1 ? tokens.slice(1).join(' ') : null,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- derive`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/derive.ts api/outreach/_lib/derive.test.ts
git commit -m "feat(outreach): prospect/contact derivation helpers (tdd)"
```

---

## Task 3: Thread status + summarisation (TDD)

**Files:**
- Create: `api/outreach/_lib/threadView.ts`
- Test: `api/outreach/_lib/threadView.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { threadStatus, summarizeThreads, type ThreadMessageRow } from './threadView';

describe('threadStatus', () => {
  it('is replied when an inbound message exists', () => {
    expect(threadStatus(true, [])).toBe('replied');
  });
  it('is replied when a REPLY event exists', () => {
    expect(threadStatus(false, [{ type: 'REPLY' }])).toBe('replied');
  });
  it('is opened when only an OPEN event exists', () => {
    expect(threadStatus(false, [{ type: 'OPEN' }])).toBe('opened');
  });
  it('is no-reply otherwise', () => {
    expect(threadStatus(false, [{ type: 'DELIVERED' }])).toBe('no-reply');
  });
});

describe('summarizeThreads', () => {
  const rows: ThreadMessageRow[] = [
    {
      gmailThreadId: 't1',
      subject: 'Intro',
      fromEmail: 'contact@tryarryve.com',
      toEmail: 'jane@grandhotel.com',
      direction: 'OUTBOUND',
      activityAt: '2026-06-01T10:00:00.000Z',
      events: [{ type: 'OPEN' }],
    },
    {
      gmailThreadId: 't1',
      subject: 'Re: Intro',
      fromEmail: 'jane@grandhotel.com',
      toEmail: 'contact@tryarryve.com',
      direction: 'INBOUND',
      activityAt: '2026-06-02T09:00:00.000Z',
      events: [],
    },
  ];

  it('groups messages into one thread with rolled-up status and latest activity', () => {
    const out = summarizeThreads(rows);
    expect(out).toHaveLength(1);
    expect(out[0].gmailThreadId).toBe('t1');
    expect(out[0].messageCount).toBe(2);
    expect(out[0].status).toBe('replied');
    expect(out[0].lastActivityAt).toBe('2026-06-02T09:00:00.000Z');
    expect(out[0].subject).toBe('Re: Intro');
    expect(out[0].participants).toContain('jane@grandhotel.com');
  });

  it('sorts threads by most recent activity first', () => {
    const out = summarizeThreads([
      { ...rows[0], gmailThreadId: 'old', activityAt: '2026-05-01T00:00:00.000Z' },
      { ...rows[1], gmailThreadId: 'new', activityAt: '2026-06-09T00:00:00.000Z' },
    ]);
    expect(out.map((t) => t.gmailThreadId)).toEqual(['new', 'old']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- threadView`
Expected: FAIL — `Cannot find module './threadView'`.

- [ ] **Step 3: Write the implementation**

Create `api/outreach/_lib/threadView.ts`:

```ts
export type ThreadStatus = 'replied' | 'opened' | 'no-reply';

export type ThreadMessageRow = {
  gmailThreadId: string;
  subject: string;
  fromEmail: string;
  toEmail: string;
  direction: 'OUTBOUND' | 'INBOUND';
  activityAt: string; // ISO timestamp
  events: { type: string }[];
};

export type ThreadSummary = {
  gmailThreadId: string;
  subject: string;
  participants: string[];
  status: ThreadStatus;
  messageCount: number;
  lastActivityAt: string;
};

export function threadStatus(hasInbound: boolean, events: { type: string }[]): ThreadStatus {
  if (hasInbound || events.some((e) => e.type === 'REPLY')) return 'replied';
  if (events.some((e) => e.type === 'OPEN')) return 'opened';
  return 'no-reply';
}

export function summarizeThreads(rows: ThreadMessageRow[]): ThreadSummary[] {
  const byThread = new Map<string, ThreadMessageRow[]>();
  for (const row of rows) {
    const list = byThread.get(row.gmailThreadId) ?? [];
    list.push(row);
    byThread.set(row.gmailThreadId, list);
  }

  const summaries: ThreadSummary[] = [];
  for (const [gmailThreadId, list] of byThread) {
    const sorted = [...list].sort((a, b) => a.activityAt.localeCompare(b.activityAt));
    const latest = sorted[sorted.length - 1];
    const hasInbound = list.some((m) => m.direction === 'INBOUND');
    const events = list.flatMap((m) => m.events);
    const participants = Array.from(
      new Set(list.flatMap((m) => [m.fromEmail, m.toEmail]).filter(Boolean)),
    );
    summaries.push({
      gmailThreadId,
      subject: latest.subject,
      participants,
      status: threadStatus(hasInbound, events),
      messageCount: list.length,
      lastActivityAt: latest.activityAt,
    });
  }

  return summaries.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- threadView`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/threadView.ts api/outreach/_lib/threadView.test.ts
git commit -m "feat(outreach): thread status + summarisation (tdd)"
```

---

## Task 4: Authorised Gmail client

**Files:** Create `api/outreach/_lib/gmailClient.ts`

> Live Google calls — verified manually in Task 10. This task only needs to type-check.

- [ ] **Step 1: Implement**

```ts
import { google, type gmail_v1 } from 'googleapis';
import type { GmailAccount } from '@prisma/client';
import { makeOAuthClient } from './google';
import { decryptSecret } from './crypto';
import { prisma } from './prisma';

// Returns a Gmail client whose access token is fresh. Persists any refreshed
// access token; flips the account to REVOKED/ERROR if the refresh fails.
export async function authedGmail(account: GmailAccount): Promise<gmail_v1.Gmail> {
  const oauth2 = makeOAuthClient();
  oauth2.setCredentials({
    refresh_token: decryptSecret(account.refreshTokenEnc),
    access_token: account.accessToken ?? undefined,
    expiry_date: account.tokenExpiry ? account.tokenExpiry.getTime() : undefined,
  });

  try {
    const { token } = await oauth2.getAccessToken();
    const creds = oauth2.credentials;
    if (token && creds.expiry_date) {
      await prisma.gmailAccount.update({
        where: { id: account.id },
        data: { accessToken: token, tokenExpiry: new Date(creds.expiry_date), status: 'CONNECTED' },
      });
    }
  } catch (err) {
    const message = (err as Error).message ?? '';
    const status = /invalid_grant|revoked/i.test(message) ? 'REVOKED' : 'ERROR';
    await prisma.gmailAccount.update({ where: { id: account.id }, data: { status } });
    throw err;
  }

  return google.gmail({ version: 'v1', auth: oauth2 });
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/_lib/gmailClient.ts
git commit -m "feat(outreach): authorised gmail client with token refresh"
```

---

## Task 5: Sync orchestrator

**Files:** Create `api/outreach/_lib/sync.ts`

> Touches live Gmail + Postgres — verified manually in Task 10. Type-check only here. Reuses the Task 1–2 pure helpers so the parsing/derivation it depends on are already tested.

- [ ] **Step 1: Implement**

```ts
import type { gmail_v1 } from 'googleapis';
import { prisma } from './prisma';
import { authedGmail } from './gmailClient';
import { parseGmailMessage, parseAddress, extractHeader, type ParsedMessage } from './gmailParse';
import { domainOf, displayNameParts } from './derive';

const BOOTSTRAP_LIMIT = 50;

// Find-or-create the Prospect (by domain) and Contact (by email) for an address.
async function resolveContact(email: string, fromHeader: string): Promise<{ prospectId: string; contactId: string } | null> {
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
    }
  }
  return true;
}

async function fetchAndPersist(gmail: gmail_v1.Gmail, id: string, accountId: string, mailbox: string): Promise<boolean> {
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
    await prisma.gmailAccount.update({ where: { id: accountId }, data: { lastHistoryId: String(profile.historyId) } });
  }

  return { synced };
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/_lib/sync.ts
git commit -m "feat(outreach): gmail sync orchestrator (history + bootstrap)"
```

---

## Task 6: Sync endpoint

**Files:** Create `api/outreach/gmail/sync.ts`

- [ ] **Step 1: Implement**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../_lib/prisma';
import { readAdminId } from '../_lib/session';
import { syncAccount } from '../_lib/sync';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId : '';
  const accounts = accountId
    ? [{ id: accountId }]
    : await prisma.gmailAccount.findMany({ where: { status: 'CONNECTED' }, select: { id: true } });

  const results: { accountId: string; synced?: number; error?: string }[] = [];
  for (const a of accounts) {
    try {
      const { synced } = await syncAccount(a.id);
      results.push({ accountId: a.id, synced });
    } catch (err) {
      results.push({ accountId: a.id, error: (err as Error).message });
    }
  }
  return res.status(200).json({ results });
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/gmail/sync.ts
git commit -m "feat(outreach): gmail sync endpoint"
```

---

## Task 7: Thread list + detail endpoints

**Files:** Create `api/outreach/threads.ts`, `api/outreach/threads/[id].ts`

> `[id].ts` is Vercel's file-based dynamic route; the segment arrives as `req.query.id`.

- [ ] **Step 1: Implement the list endpoint**

Create `api/outreach/threads.ts`:

```ts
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
```

- [ ] **Step 2: Implement the detail endpoint**

Create `api/outreach/threads/[id].ts`:

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../_lib/prisma';
import { readAdminId } from '../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const id = typeof req.query.id === 'string' ? req.query.id : '';
  if (!id) return res.status(400).json({ error: 'missing thread id' });

  const messages = await prisma.emailMessage.findMany({
    where: { gmailThreadId: id },
    orderBy: [{ sentAt: 'asc' }, { receivedAt: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      direction: true,
      subject: true,
      fromEmail: true,
      toEmail: true,
      bodyHtml: true,
      bodyText: true,
      sentAt: true,
      receivedAt: true,
      createdAt: true,
      contact: { select: { id: true, email: true, firstName: true, lastName: true } },
      events: { select: { type: true, occurredAt: true }, orderBy: { occurredAt: 'asc' } },
    },
  });

  if (messages.length === 0) return res.status(404).json({ error: 'thread not found' });
  return res.status(200).json({ gmailThreadId: id, messages });
}
```

- [ ] **Step 3: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/threads.ts api/outreach/threads/[id].ts
git commit -m "feat(outreach): thread list + detail endpoints"
```

---

## Task 8: Client API helpers + relative-time util (TDD for util)

**Files:**
- Modify: `src/outreach/api.ts`
- Create: `src/outreach/format.ts`
- Test: `src/outreach/format.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/outreach/format.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './format';

const now = new Date('2026-06-09T12:00:00.000Z');

describe('formatRelativeTime', () => {
  it('shows "just now" under a minute', () => {
    expect(formatRelativeTime('2026-06-09T11:59:30.000Z', now)).toBe('just now');
  });
  it('shows minutes', () => {
    expect(formatRelativeTime('2026-06-09T11:45:00.000Z', now)).toBe('15m ago');
  });
  it('shows hours', () => {
    expect(formatRelativeTime('2026-06-09T09:00:00.000Z', now)).toBe('3h ago');
  });
  it('shows days', () => {
    expect(formatRelativeTime('2026-06-06T12:00:00.000Z', now)).toBe('3d ago');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- format`
Expected: FAIL — `Cannot find module './format'`.

- [ ] **Step 3: Implement the util**

Create `src/outreach/format.ts`:

```ts
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- format`
Expected: PASS.

- [ ] **Step 5: Extend the client API**

Add to the end of `src/outreach/api.ts`:

```ts
export type ThreadStatus = 'replied' | 'opened' | 'no-reply';

export type ThreadSummary = {
  gmailThreadId: string;
  subject: string;
  participants: string[];
  status: ThreadStatus;
  messageCount: number;
  lastActivityAt: string;
};

export type ThreadMessage = {
  id: string;
  direction: 'OUTBOUND' | 'INBOUND';
  subject: string;
  fromEmail: string;
  toEmail: string;
  bodyHtml: string;
  bodyText: string;
  sentAt: string | null;
  receivedAt: string | null;
  createdAt: string;
  contact: { id: string; email: string; firstName: string | null; lastName: string | null } | null;
  events: { type: string; occurredAt: string }[];
};

export type ThreadFilter = { status?: ThreadStatus; mailboxId?: string; contactId?: string };

export async function getThreads(filter: ThreadFilter = {}): Promise<ThreadSummary[]> {
  const qs = new URLSearchParams();
  if (filter.status) qs.set('status', filter.status);
  if (filter.mailboxId) qs.set('mailboxId', filter.mailboxId);
  if (filter.contactId) qs.set('contactId', filter.contactId);
  const r = await fetch(`/api/outreach/threads?${qs.toString()}`);
  if (!r.ok) throw new Error('threads failed');
  return (await r.json()).threads as ThreadSummary[];
}

export async function getThread(gmailThreadId: string): Promise<{ gmailThreadId: string; messages: ThreadMessage[] }> {
  const r = await fetch(`/api/outreach/threads/${encodeURIComponent(gmailThreadId)}`);
  if (!r.ok) throw new Error('thread failed');
  return r.json();
}

export async function syncMailbox(accountId?: string): Promise<void> {
  await fetch('/api/outreach/gmail/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(accountId ? { accountId } : {}),
  });
}
```

- [ ] **Step 6: Commit**

```bash
git add src/outreach/format.ts src/outreach/format.test.ts src/outreach/api.ts
git commit -m "feat(outreach): thread client api + relative-time util (tdd)"
```

---

## Task 9: Inbox UI + Shell navigation

**Files:**
- Create: `src/outreach/Inbox.tsx`
- Modify: `src/outreach/Shell.tsx`

- [ ] **Step 1: Build the Inbox component**

Create `src/outreach/Inbox.tsx`:

```tsx
import { useEffect, useState } from 'react';
import {
  getThreads,
  getThread,
  syncMailbox,
  type ThreadSummary,
  type ThreadMessage,
  type ThreadStatus,
} from './api';
import { formatRelativeTime } from './format';

const STATUS_TABS: { label: string; value: ThreadStatus | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Replied', value: 'replied' },
  { label: 'Opened', value: 'opened' },
  { label: 'No reply', value: 'no-reply' },
];

const STATUS_COLOR: Record<ThreadStatus, string> = {
  replied: 'text-emerald-600',
  opened: 'text-amber-600',
  'no-reply': 'text-neutral-400',
};

export function Inbox() {
  const [filter, setFilter] = useState<ThreadStatus | 'all'>('all');
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [syncing, setSyncing] = useState(false);

  function refresh() {
    getThreads(filter === 'all' ? {} : { status: filter })
      .then(setThreads)
      .catch(() => setThreads([]));
  }

  useEffect(refresh, [filter]);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    getThread(selected).then((t) => setMessages(t.messages)).catch(() => setMessages([]));
  }, [selected]);

  async function onSync() {
    setSyncing(true);
    try {
      await syncMailbox();
      refresh();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[20rem_1fr] gap-6 px-6 py-8">
      <aside className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Inbox</h2>
          <button
            onClick={onSync}
            disabled={syncing}
            className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
          >
            {syncing ? 'Syncing…' : 'Sync'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {STATUS_TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setFilter(t.value)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filter === t.value ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <ul className="space-y-1">
          {threads.length === 0 ? (
            <li className="rounded-lg border border-dashed border-neutral-200 px-3 py-6 text-center text-sm text-neutral-400">
              No threads yet. Hit Sync to pull mail.
            </li>
          ) : (
            threads.map((t) => (
              <li key={t.gmailThreadId}>
                <button
                  onClick={() => setSelected(t.gmailThreadId)}
                  className={`w-full rounded-lg border px-3 py-2 text-left ${
                    selected === t.gmailThreadId ? 'border-neutral-900 bg-white' : 'border-neutral-200 bg-white hover:border-neutral-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-medium text-neutral-900">{t.subject || '(no subject)'}</span>
                    <span className={`ml-2 shrink-0 text-[10px] font-semibold uppercase ${STATUS_COLOR[t.status]}`}>{t.status}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-neutral-500">
                    <span className="truncate">{t.participants.join(', ')}</span>
                    <span className="ml-2 shrink-0">{formatRelativeTime(t.lastActivityAt)}</span>
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>

      <section className="min-h-[24rem] rounded-2xl border border-neutral-200 bg-white p-6">
        {messages.length === 0 ? (
          <p className="text-sm text-neutral-400">Select a thread to read the conversation.</p>
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <article key={m.id} className="rounded-xl border border-neutral-100 bg-neutral-50 p-4">
                <header className="mb-2 flex items-center justify-between text-xs text-neutral-500">
                  <span className="font-medium text-neutral-700">
                    {m.direction === 'OUTBOUND' ? `To ${m.toEmail}` : `From ${m.fromEmail}`}
                  </span>
                  <span>{formatRelativeTime((m.receivedAt ?? m.sentAt ?? m.createdAt))}</span>
                </header>
                <p className="whitespace-pre-wrap text-sm text-neutral-800">{m.bodyText || '(no text body)'}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
```

- [ ] **Step 2: Rework the Shell to host Inbox + Mailboxes views**

Replace the entire contents of `src/outreach/Shell.tsx` with:

```tsx
import { useEffect, useState } from 'react';
import { getMailboxes, logout, syncMailbox, type Mailbox, type SessionUser } from './api';
import { Inbox } from './Inbox';

type View = 'inbox' | 'mailboxes';

function Mailboxes() {
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);

  useEffect(() => {
    getMailboxes().then(setMailboxes).catch(() => setMailboxes([]));
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h2 className="text-lg font-semibold text-neutral-900">Connected mailboxes</h2>
      {mailboxes.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">
          No mailboxes connected yet. Connecting your Google account on sign-in adds it here.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {mailboxes.map((m) => (
            <li key={m.id} className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3">
              <span className="text-sm text-neutral-800">{m.email}</span>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-emerald-600">{m.status}</span>
                <button
                  onClick={() => syncMailbox(m.id)}
                  className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                >
                  Sync
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <a
        href="/api/outreach/auth/google/start"
        className="mt-6 inline-flex h-10 items-center rounded-xl border border-neutral-300 px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
      >
        Connect another mailbox
      </a>
    </main>
  );
}

export function Shell({ user, onSignOut }: { user: SessionUser; onSignOut: () => void }) {
  const [view, setView] = useState<View>('inbox');

  const tab = (v: View, label: string) => (
    <button
      onClick={() => setView(v)}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
        view === v ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-neutral-900">Arryve Outreach</span>
          <nav className="flex items-center gap-1">
            {tab('inbox', 'Inbox')}
            {tab('mailboxes', 'Mailboxes')}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm text-neutral-600">
          <span>{user.email}</span>
          <button
            onClick={async () => { await logout(); onSignOut(); }}
            className="rounded-lg border border-neutral-200 px-3 py-1.5 hover:bg-neutral-100"
          >
            Sign out
          </button>
        </div>
      </header>

      {view === 'inbox' ? <Inbox /> : <Mailboxes />}
    </div>
  );
}
```

- [ ] **Step 3: Typecheck + build**

Run: `npm run lint && npx vite build`
Expected: typecheck clean; build emits `dist/outreach.html` and an `outreach-*.js` chunk.

- [ ] **Step 4: Commit**

```bash
git add src/outreach/Inbox.tsx src/outreach/Shell.tsx
git commit -m "feat(outreach): unified inbox ui + shell navigation"
```

---

## Task 10: Phase 2 gate + live verification (blocked on prerequisites)

**Files:** none (manual)

> Requires the **same prerequisites as Phase 1 Task 12** (Supabase `DATABASE_URL`/`DIRECT_URL`, Google OAuth client, `ENCRYPTION_KEY`, `SESSION_SECRET`, `APP_BASE_URL`) plus at least one connected mailbox with real mail. Local API testing uses `vercel dev`, not `npm run dev`.

- [ ] **Step 1: Offline gate (runnable now)**

Run: `npm test && npm run lint && npx vite build`
Expected: all unit tests pass (Phase 1 + Tasks 1–3, 8); no type errors; build emits `dist/outreach.html`.

- [ ] **Step 2: Connect a mailbox** — sign in at `/outreach` with `contact@tryarryve.com` (Phase 1 flow), confirm it appears under **Mailboxes** as `CONNECTED`.

- [ ] **Step 3: First sync (bootstrap)** — on **Mailboxes**, click **Sync** for the account. Expected: the call returns `{ results: [{ accountId, synced: N }] }` with `N > 0`; `GmailAccount.lastHistoryId` is now non-null in Supabase.

- [ ] **Step 4: Inbox renders** — open **Inbox**. Expected: threads appear, newest first, each showing subject, participants, relative time, and a status chip (`replied`/`opened`/`no-reply`). Selecting a thread shows its messages in order.

- [ ] **Step 5: Reply detection** — from another account, reply to a thread that has an outbound message, then **Sync** again. Expected: that thread's status flips to `replied`; an `EmailEvent(REPLY)` row exists for the inbound message.

- [ ] **Step 6: Incremental sync** — **Sync** once more with no new mail. Expected: `synced: 0` and no duplicate `EmailMessage` rows (dedupe by `gmailMessageId`).

- [ ] **Step 7: Status filter** — use the Inbox tabs (All / Replied / Opened / No reply). Expected: the thread list narrows to the selected status.

---

## Phase 2 completion

After Task 10 passes:
- **Announce:** "I'm using the finishing-a-development-branch skill to complete this work."
- **REQUIRED SUB-SKILL:** Use superpowers:finishing-a-development-branch — verify tests, present options, execute choice.

Then proceed to **Phase 3 (Send & tracking):** `gmail/send`, open-pixel + click-redirect endpoints, `TrackedLink` rewriting, unsubscribe + suppression.
