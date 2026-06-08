# Arryve Outreach — Phase 3 (Send & Tracking) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Send and reply to email through the Gmail API from a connected mailbox, with self-hosted open/click tracking, a tokenized unsubscribe that suppresses future sends, and a CAN-SPAM footer — surfaced as compose/reply UI in the inbox.

**Architecture:** Pure-logic helpers (HTML tracking-injection + link rewriting, RFC 2822 MIME assembly) live in `api/outreach/_lib/*` and are unit-tested with Vitest. A `sendEmail` orchestrator checks suppression and a self-resetting daily cap, prepares the HTML (rewrite links → tracked redirects, append unsubscribe footer, inject open pixel), builds the raw message, calls `gmail.users.messages.send`, then persists `EmailMessage(OUTBOUND)` + `TrackedLink` rows + `EmailEvent(DELIVERED)`. Public tracking endpoints record `EmailEvent(OPEN/CLICK)` and the unsubscribe endpoint writes `Suppression` + halts active enrollments. The inbox gains a from-mailbox selector, an in-thread reply box, and a compose-new panel.

**Tech Stack:** TypeScript, `@vercel/node` serverless functions, Prisma 6.19.2 + Postgres, `googleapis` (Gmail v1), React 19 + Tailwind 4, Vitest 4.

**Builds on Phases 1–2 (already committed):** `_lib/prisma.ts`, `_lib/env.ts` (`requireEnv`), `_lib/crypto.ts` (`signToken`, `verifyToken`, `randomToken`), `_lib/session.ts` (`readAdminId`), `_lib/gmailClient.ts` (`authedGmail`), `_lib/derive.ts` (`domainOf`, `displayNameParts`), and the Prisma models `GmailAccount`, `Prospect`, `Contact`, `EmailMessage` (incl. `openToken @unique`), `EmailEvent`, `TrackedLink`, `Suppression`, `SequenceEnrollment`. Frontend `src/outreach/{Inbox,Shell,api,format}.tsx`.

**Key design decisions (no schema change — schema was migrated once in Phase 1 to cover all phases):**
- **Unsubscribe token = `signToken(email)`** (HMAC, reversible via `verifyToken`). No per-message unsubscribe column needed.
- **Open token** = random, stored in the existing `EmailMessage.openToken`.
- **Click token** = random, stored in the existing `TrackedLink.token`.
- **Daily cap is enforced by counting today's `OUTBOUND` `EmailMessage` rows** for the account (date-windowed → self-resetting). The unused `GmailAccount.dailySentCount` column is left untouched; relying on a row count avoids a counter that never resets.
- **Reply threading** uses Gmail's `threadId` on `messages.send` (sufficient to keep replies in-thread); we do not synthesize `In-Reply-To` because we store Gmail's internal id, not the RFC `Message-ID`.

**Testing split (honest):** Tasks 1–2 are pure logic → real TDD, runnable now with `npm test`. Tasks 3–6 touch live Gmail/Postgres/DOM → type-checked with `npm run lint` and built with `npx vite build` now; runtime behaviour is verified manually in Task 7, which is **blocked on the same prerequisites as Phase 1 Task 12 / Phase 2 Task 10** (Supabase URL, Google OAuth client, secrets, `APP_BASE_URL`, DNS, a connected mailbox).

---

## File Structure

**Create (pure logic, unit-tested):**
- `api/outreach/_lib/tracking.ts` — `rewriteLinks`, `injectOpenPixel`, `appendFooter`, `prepareOutboundHtml`, `transparentGif`. Owns all HTML mutation + the tracking-pixel bytes.
- `api/outreach/_lib/mime.ts` — `buildRawMessage` (+ `encodeHeaderWord`): assemble a base64url RFC 2822 HTML message for `messages.send`.

**Create (integration — type-checked now, manually verified in Task 7):**
- `api/outreach/_lib/send.ts` — `sendEmail(input)`: suppression + cap checks → prepare HTML → build raw → `gmail.users.messages.send` → persist message + tracked links + DELIVERED event.
- `api/outreach/gmail/send.ts` — POST endpoint, session-guarded, calls `sendEmail`.
- `api/outreach/track/open/[token].ts` — GET pixel → `EmailEvent(OPEN)` → transparent GIF.
- `api/outreach/track/click/[token].ts` — GET → `EmailEvent(CLICK)` → 302 to `TrackedLink.originalUrl`.
- `api/outreach/unsubscribe/[token].ts` — GET → `Suppression(UNSUBSCRIBED)` + halt ACTIVE enrollments → confirmation HTML.

**Modify:**
- `src/outreach/api.ts` — add `sendEmail` + its input type.
- `src/outreach/Inbox.tsx` — add mailbox selector, in-thread reply composer, and compose-new panel.

---

## Task 1: Tracking helpers (TDD)

**Files:**
- Create: `api/outreach/_lib/tracking.ts`
- Test: `api/outreach/_lib/tracking.test.ts`

- [ ] **Step 1: Write the failing test**

Create `api/outreach/_lib/tracking.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  rewriteLinks,
  injectOpenPixel,
  appendFooter,
  prepareOutboundHtml,
  transparentGif,
} from './tracking';

const BASE = 'https://outreach.tryarryve.com';

describe('rewriteLinks', () => {
  it('rewrites http(s) hrefs to tracked redirects and records the map', () => {
    let n = 0;
    const out = rewriteLinks(
      '<a href="https://grandhotel.com/book">Book</a> <a href="mailto:x@y.com">mail</a>',
      BASE,
      () => `tok${++n}`,
    );
    expect(out.html).toContain(`href="${BASE}/api/outreach/track/click/tok1"`);
    expect(out.html).toContain('href="mailto:x@y.com"'); // non-http left alone
    expect(out.links).toEqual([{ token: 'tok1', originalUrl: 'https://grandhotel.com/book' }]);
  });
});

describe('injectOpenPixel', () => {
  it('inserts the pixel before </body> when present', () => {
    const out = injectOpenPixel('<body><p>Hi</p></body>', BASE, 'OPEN');
    expect(out).toContain(`${BASE}/api/outreach/track/open/OPEN`);
    expect(out.indexOf('track/open/OPEN')).toBeLessThan(out.indexOf('</body>'));
  });
  it('appends the pixel when there is no body tag', () => {
    const out = injectOpenPixel('<p>Hi</p>', BASE, 'OPEN');
    expect(out.endsWith('/>')).toBe(true);
    expect(out).toContain('track/open/OPEN');
  });
});

describe('appendFooter', () => {
  it('adds an unsubscribe link and the mailing address', () => {
    const out = appendFooter('<p>Hi</p>', BASE, 'UNSUB', 'Arryve, Cincinnati, OH');
    expect(out).toContain(`${BASE}/api/outreach/unsubscribe/UNSUB`);
    expect(out).toContain('Arryve, Cincinnati, OH');
  });
});

describe('transparentGif', () => {
  it('returns a valid GIF89a image', () => {
    const gif = transparentGif();
    expect(gif).toBeInstanceOf(Buffer);
    expect(gif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    expect(gif[gif.length - 1]).toBe(0x3b); // GIF trailer byte
  });
});

describe('prepareOutboundHtml', () => {
  it('rewrites links, appends footer, and injects the pixel', () => {
    const out = prepareOutboundHtml({
      html: '<body><a href="https://x.com/a">a</a></body>',
      baseUrl: BASE,
      openToken: 'OPEN',
      unsubToken: 'UNSUB',
      mailingAddress: 'Arryve, Cincinnati, OH',
      makeLinkToken: () => 'L1',
    });
    expect(out.links).toEqual([{ token: 'L1', originalUrl: 'https://x.com/a' }]);
    expect(out.html).toContain('track/click/L1');
    expect(out.html).toContain('unsubscribe/UNSUB');
    expect(out.html).toContain('track/open/OPEN');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tracking`
Expected: FAIL — `Cannot find module './tracking'`.

- [ ] **Step 3: Write the implementation**

Create `api/outreach/_lib/tracking.ts`:

```ts
// Standard 1x1 fully-transparent GIF (43 bytes).
const TRANSPARENT_GIF_BASE64 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export type RewrittenLink = { token: string; originalUrl: string };
export type PreparedHtml = { html: string; links: RewrittenLink[] };

export function transparentGif(): Buffer {
  return Buffer.from(TRANSPARENT_GIF_BASE64, 'base64');
}

// Rewrite absolute http(s) hrefs to tracked click URLs; leave mailto:/relative alone.
export function rewriteLinks(html: string, baseUrl: string, makeToken: () => string): PreparedHtml {
  const links: RewrittenLink[] = [];
  const rewritten = html.replace(/href="(https?:\/\/[^"]+)"/g, (_match, url: string) => {
    const token = makeToken();
    links.push({ token, originalUrl: url });
    return `href="${baseUrl}/api/outreach/track/click/${token}"`;
  });
  return { html: rewritten, links };
}

export function injectOpenPixel(html: string, baseUrl: string, openToken: string): string {
  const pixel = `<img src="${baseUrl}/api/outreach/track/open/${openToken}" width="1" height="1" alt="" style="display:none" />`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${pixel}</body>`);
  return html + pixel;
}

export function appendFooter(
  html: string,
  baseUrl: string,
  unsubToken: string,
  mailingAddress: string,
): string {
  const footer =
    `<div style="margin-top:24px;font-size:12px;color:#888">` +
    `<a href="${baseUrl}/api/outreach/unsubscribe/${unsubToken}">Unsubscribe</a>` +
    ` &middot; ${mailingAddress}</div>`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${footer}</body>`);
  return html + footer;
}

export type PrepareInput = {
  html: string;
  baseUrl: string;
  openToken: string;
  unsubToken: string;
  mailingAddress: string;
  makeLinkToken: () => string;
};

export function prepareOutboundHtml(input: PrepareInput): PreparedHtml {
  const rewritten = rewriteLinks(input.html, input.baseUrl, input.makeLinkToken);
  const withFooter = appendFooter(rewritten.html, input.baseUrl, input.unsubToken, input.mailingAddress);
  const withPixel = injectOpenPixel(withFooter, input.baseUrl, input.openToken);
  return { html: withPixel, links: rewritten.links };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tracking`
Expected: PASS (all cases green).

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/tracking.ts api/outreach/_lib/tracking.test.ts
git commit -m "feat(outreach): html tracking-injection + link rewriting (tdd)"
```

---

## Task 2: MIME builder (TDD)

**Files:**
- Create: `api/outreach/_lib/mime.ts`
- Test: `api/outreach/_lib/mime.test.ts`

- [ ] **Step 1: Write the failing test**

Create `api/outreach/_lib/mime.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildRawMessage, encodeHeaderWord } from './mime';

function decode(raw: string): string {
  return Buffer.from(raw, 'base64url').toString('utf8');
}

describe('encodeHeaderWord', () => {
  it('passes ASCII through unchanged', () => {
    expect(encodeHeaderWord('Hello there')).toBe('Hello there');
  });
  it('RFC 2047-encodes non-ASCII', () => {
    expect(encodeHeaderWord('Café')).toBe(`=?UTF-8?B?${Buffer.from('Café', 'utf8').toString('base64')}?=`);
  });
});

describe('buildRawMessage', () => {
  it('produces a base64url message with headers and a base64 html body', () => {
    const raw = buildRawMessage({
      fromEmail: 'contact@tryarryve.com',
      toEmail: 'jane@grandhotel.com',
      subject: 'Hello',
      html: '<p>Hi</p>',
    });
    const decoded = decode(raw);
    expect(decoded).toContain('From: contact@tryarryve.com');
    expect(decoded).toContain('To: jane@grandhotel.com');
    expect(decoded).toContain('Subject: Hello');
    expect(decoded).toContain('Content-Type: text/html; charset="UTF-8"');
    expect(decoded).toContain(Buffer.from('<p>Hi</p>', 'utf8').toString('base64'));
  });

  it('includes a display name and threading headers on replies', () => {
    const raw = buildRawMessage({
      fromEmail: 'contact@tryarryve.com',
      fromName: 'Arryve Team',
      toEmail: 'jane@grandhotel.com',
      subject: 'Re: Hello',
      html: '<p>Reply</p>',
      inReplyTo: '<abc@mail.gmail.com>',
    });
    const decoded = decode(raw);
    expect(decoded).toContain('From: Arryve Team <contact@tryarryve.com>');
    expect(decoded).toContain('In-Reply-To: <abc@mail.gmail.com>');
    expect(decoded).toContain('References: <abc@mail.gmail.com>');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- mime`
Expected: FAIL — `Cannot find module './mime'`.

- [ ] **Step 3: Write the implementation**

Create `api/outreach/_lib/mime.ts`:

```ts
export type RawMessageInput = {
  fromEmail: string;
  fromName?: string | null;
  toEmail: string;
  subject: string;
  html: string;
  inReplyTo?: string | null; // RFC Message-ID of the message being replied to
  references?: string | null;
};

export function encodeHeaderWord(value: string): string {
  if (/^[\x00-\x7F]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

export function buildRawMessage(input: RawMessageInput): string {
  const from = input.fromName
    ? `${encodeHeaderWord(input.fromName)} <${input.fromEmail}>`
    : input.fromEmail;

  const headers = [
    `From: ${from}`,
    `To: ${input.toEmail}`,
    `Subject: ${encodeHeaderWord(input.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  if (input.inReplyTo) {
    headers.push(`In-Reply-To: ${input.inReplyTo}`);
    headers.push(`References: ${input.references ?? input.inReplyTo}`);
  }

  const body = Buffer.from(input.html, 'utf8').toString('base64');
  const message = `${headers.join('\r\n')}\r\n\r\n${body}`;
  return Buffer.from(message, 'utf8').toString('base64url');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- mime`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/mime.ts api/outreach/_lib/mime.test.ts
git commit -m "feat(outreach): rfc2822 mime builder for gmail send (tdd)"
```

---

## Task 3: Send orchestrator

**Files:** Create `api/outreach/_lib/send.ts`

> Touches live Gmail + Postgres — verified manually in Task 7. Type-check only here. Reuses the Task 1–2 pure helpers (already tested) plus Phase 1/2 helpers.

- [ ] **Step 1: Implement**

Create `api/outreach/_lib/send.ts`:

```ts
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
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/_lib/send.ts
git commit -m "feat(outreach): gmail send orchestrator with tracking + suppression"
```

---

## Task 4: Send endpoint

**Files:** Create `api/outreach/gmail/send.ts`

- [ ] **Step 1: Implement**

Create `api/outreach/gmail/send.ts`:

```ts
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
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/gmail/send.ts
git commit -m "feat(outreach): gmail send endpoint"
```

---

## Task 5: Tracking + unsubscribe endpoints

**Files:** Create `api/outreach/track/open/[token].ts`, `api/outreach/track/click/[token].ts`, `api/outreach/unsubscribe/[token].ts`

> Public, unauthenticated endpoints (recipients aren't signed in). They take an opaque token in the path (`req.query.token`). Verified manually in Task 7.

- [ ] **Step 1: Implement the open pixel**

Create `api/outreach/track/open/[token].ts`:

```ts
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
```

- [ ] **Step 2: Implement the click redirect**

Create `api/outreach/track/click/[token].ts`:

```ts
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
```

- [ ] **Step 3: Implement the unsubscribe endpoint**

Create `api/outreach/unsubscribe/[token].ts`:

```ts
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
```

- [ ] **Step 4: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/track/open/[token].ts api/outreach/track/click/[token].ts api/outreach/unsubscribe/[token].ts
git commit -m "feat(outreach): open/click tracking + unsubscribe endpoints"
```

---

## Task 6: Client API + compose/reply UI

**Files:**
- Modify: `src/outreach/api.ts`
- Modify: `src/outreach/Inbox.tsx`

- [ ] **Step 1: Extend the client API**

Add to the end of `src/outreach/api.ts`:

```ts
export type SendEmailInput = {
  accountId: string;
  toEmail: string;
  subject: string;
  html: string;
  gmailThreadId?: string;
  inReplyToMessageId?: string;
};

export async function sendEmail(input: SendEmailInput): Promise<void> {
  const r = await fetch('/api/outreach/gmail/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'send failed');
  }
}
```

- [ ] **Step 2: Rework the Inbox to add a mailbox selector, reply box, and compose panel**

Replace the entire contents of `src/outreach/Inbox.tsx` with:

```tsx
import { useEffect, useState } from 'react';
import {
  getThreads,
  getThread,
  getMailboxes,
  syncMailbox,
  sendEmail,
  type ThreadSummary,
  type ThreadMessage,
  type ThreadStatus,
  type Mailbox,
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

function toHtml(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<p>${escaped.replace(/\n/g, '<br/>')}</p>`;
}

function counterpartyOf(messages: ThreadMessage[]): string {
  const inbound = messages.find((m) => m.direction === 'INBOUND');
  if (inbound) return inbound.fromEmail;
  return messages.find((m) => m.direction === 'OUTBOUND')?.toEmail ?? '';
}

function replySubject(subject: string): string {
  return /^re:/i.test(subject.trim()) ? subject : `Re: ${subject}`;
}

export function Inbox() {
  const [filter, setFilter] = useState<ThreadStatus | 'all'>('all');
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [fromId, setFromId] = useState('');
  const [composing, setComposing] = useState(false);

  function refresh() {
    getThreads(filter === 'all' ? {} : { status: filter })
      .then(setThreads)
      .catch(() => setThreads([]));
  }

  useEffect(refresh, [filter]);

  useEffect(() => {
    getMailboxes()
      .then((m) => {
        setMailboxes(m);
        if (m[0]) setFromId((prev) => prev || m[0].id);
      })
      .catch(() => setMailboxes([]));
  }, []);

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

  function reloadSelected() {
    if (selected) getThread(selected).then((t) => setMessages(t.messages)).catch(() => undefined);
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[20rem_1fr] gap-6 px-6 py-8">
      <aside className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Inbox</h2>
          <div className="flex gap-1">
            <button
              onClick={() => { setComposing(true); setSelected(null); }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
            >
              Compose
            </button>
            <button
              onClick={onSync}
              disabled={syncing}
              className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
            >
              {syncing ? 'Syncing…' : 'Sync'}
            </button>
          </div>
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
                  onClick={() => { setSelected(t.gmailThreadId); setComposing(false); }}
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
        {composing ? (
          <ComposeForm
            mailboxes={mailboxes}
            fromId={fromId}
            onFromChange={setFromId}
            onSent={() => { setComposing(false); refresh(); }}
            onCancel={() => setComposing(false)}
          />
        ) : messages.length === 0 ? (
          <p className="text-sm text-neutral-400">Select a thread to read the conversation, or hit Compose.</p>
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <article key={m.id} className="rounded-xl border border-neutral-100 bg-neutral-50 p-4">
                <header className="mb-2 flex items-center justify-between text-xs text-neutral-500">
                  <span className="font-medium text-neutral-700">
                    {m.direction === 'OUTBOUND' ? `To ${m.toEmail}` : `From ${m.fromEmail}`}
                  </span>
                  <span>{formatRelativeTime(m.receivedAt ?? m.sentAt ?? m.createdAt)}</span>
                </header>
                <p className="whitespace-pre-wrap text-sm text-neutral-800">{m.bodyText || '(no text body)'}</p>
              </article>
            ))}

            <ReplyBox
              mailboxes={mailboxes}
              fromId={fromId}
              onFromChange={setFromId}
              toEmail={counterpartyOf(messages)}
              subject={replySubject(messages[0]?.subject ?? '')}
              gmailThreadId={selected ?? undefined}
              onSent={() => { reloadSelected(); refresh(); }}
            />
          </div>
        )}
      </section>
    </div>
  );
}

function MailboxSelect({
  mailboxes,
  fromId,
  onFromChange,
}: {
  mailboxes: Mailbox[];
  fromId: string;
  onFromChange: (id: string) => void;
}) {
  return (
    <select
      value={fromId}
      onChange={(e) => onFromChange(e.target.value)}
      className="rounded-lg border border-neutral-300 px-2 py-1.5 text-sm text-neutral-800"
    >
      {mailboxes.length === 0 ? (
        <option value="">No mailbox connected</option>
      ) : (
        mailboxes.map((m) => (
          <option key={m.id} value={m.id}>
            {m.email}
          </option>
        ))
      )}
    </select>
  );
}

function ReplyBox(props: {
  mailboxes: Mailbox[];
  fromId: string;
  onFromChange: (id: string) => void;
  toEmail: string;
  subject: string;
  gmailThreadId?: string;
  onSent: () => void;
}) {
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSend() {
    if (!props.fromId || !props.toEmail || !body.trim()) return;
    setSending(true);
    setError(null);
    try {
      await sendEmail({
        accountId: props.fromId,
        toEmail: props.toEmail,
        subject: props.subject,
        html: toHtml(body),
        gmailThreadId: props.gmailThreadId,
      });
      setBody('');
      props.onSent();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs text-neutral-500">
        <span>Reply to {props.toEmail || '(unknown)'} from</span>
        <MailboxSelect mailboxes={props.mailboxes} fromId={props.fromId} onFromChange={props.onFromChange} />
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={4}
        placeholder="Write a reply…"
        className="w-full rounded-lg border border-neutral-300 p-2 text-sm text-neutral-800"
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      <div className="mt-2 flex justify-end">
        <button
          onClick={onSend}
          disabled={sending || !props.fromId || !body.trim()}
          className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {sending ? 'Sending…' : 'Send reply'}
        </button>
      </div>
    </div>
  );
}

function ComposeForm(props: {
  mailboxes: Mailbox[];
  fromId: string;
  onFromChange: (id: string) => void;
  onSent: () => void;
  onCancel: () => void;
}) {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSend() {
    if (!props.fromId || !to.trim() || !body.trim()) return;
    setSending(true);
    setError(null);
    try {
      await sendEmail({
        accountId: props.fromId,
        toEmail: to.trim(),
        subject,
        html: toHtml(body),
      });
      props.onSent();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">New message</h3>
        <button onClick={props.onCancel} className="text-xs text-neutral-500 hover:text-neutral-800">
          Cancel
        </button>
      </div>
      <div className="flex items-center gap-2 text-xs text-neutral-500">
        <span>From</span>
        <MailboxSelect mailboxes={props.mailboxes} fromId={props.fromId} onFromChange={props.onFromChange} />
      </div>
      <input
        value={to}
        onChange={(e) => setTo(e.target.value)}
        placeholder="To (email address)"
        className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
      />
      <input
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder="Subject"
        className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
      />
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={8}
        placeholder="Write your message…"
        className="w-full rounded-lg border border-neutral-300 p-2 text-sm text-neutral-800"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-end">
        <button
          onClick={onSend}
          disabled={sending || !props.fromId || !to.trim() || !body.trim()}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Typecheck + build**

Run: `npm run lint && npx vite build`
Expected: typecheck clean; build emits `dist/outreach.html` and an `outreach-*.js` chunk.

- [ ] **Step 4: Commit**

```bash
git add src/outreach/api.ts src/outreach/Inbox.tsx
git commit -m "feat(outreach): compose + in-thread reply ui"
```

---

## Task 7: Phase 3 gate + live verification (blocked on prerequisites)

**Files:** none (manual)

> Requires the **same prerequisites as Phase 1 Task 12 / Phase 2 Task 10** (Supabase `DATABASE_URL`/`DIRECT_URL`, Google OAuth client, `ENCRYPTION_KEY`, `SESSION_SECRET`, `APP_BASE_URL`, DNS) plus a connected mailbox. The Gmail scope `gmail.send` (already requested in Phase 1) and `gmail.modify` are needed. Local API testing uses `vercel dev`, not `npm run dev`. `APP_BASE_URL` must be a deployed domain so the open-pixel/click/unsubscribe URLs in sent mail are publicly reachable.

- [ ] **Step 1: Offline gate (runnable now)**

Run: `npm test && npm run lint && npx vite build`
Expected: all unit tests pass (Phases 1–2 + Tasks 1–2); no type errors; build emits `dist/outreach.html`.

- [ ] **Step 2: Send a new message** — Compose to a test address you control; confirm it arrives. Expected: `EmailMessage(OUTBOUND)` + `EmailEvent(DELIVERED)` rows exist; the email body has an unsubscribe link + mailing address.

- [ ] **Step 3: Open tracking** — open the received email with images enabled. Expected: an `EmailEvent(OPEN)` row appears for that message; the thread's status shows `opened` (until a reply arrives).

- [ ] **Step 4: Click tracking** — include a link in the body, then click it in the received email. Expected: the browser lands on the original URL via a 302; an `EmailEvent(CLICK)` row with `linkUrl` exists.

- [ ] **Step 5: Reply in-thread** — select a thread, write a reply, Send. Expected: it arrives in the same Gmail thread; a new `EmailMessage(OUTBOUND)` is stored under the same `gmailThreadId`.

- [ ] **Step 6: Unsubscribe + suppression** — click the unsubscribe link in a sent email. Expected: confirmation page; a `Suppression(UNSUBSCRIBED)` row for the address; any ACTIVE `SequenceEnrollment` for that contact flips to `STOPPED`. Attempting to Compose to that address now returns `recipient is suppressed`.

- [ ] **Step 7: Dedupe on sync** — run a mailbox **Sync** after sending. Expected: the just-sent message is not duplicated (dedupe by `gmailMessageId`, which we stored from the send response).

---

## Phase 3 completion

After Task 7 passes:
- **Announce:** "I'm using the finishing-a-development-branch skill to complete this work."
- **REQUIRED SUB-SKILL:** Use superpowers:finishing-a-development-branch — verify tests, present options, execute choice.

Then proceed to **Phase 4 (Sequences):** sequence/step CRUD, enrollment → `ScheduledSend` rows, the `cron/process-sends` runner (secret-header auth), merge-field rendering, and stop-condition checks on reply/suppression.
```
