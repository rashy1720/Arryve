# Arryve Outreach — Phase 1: Foundation & Access — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the outreach console's foundation in the Landing page project — a database, an authenticated team-only entry at `outreach.tryarryve.com`, Google sign-in restricted to the `tryarryve.com` Workspace, and the ability to connect the first Gmail mailbox (`contact@tryarryve.com`).

**Architecture:** A new Vite entry (`outreach.html` → `src/outreach/`) renders the console behind a Google OAuth gate. Vercel serverless functions under `api/outreach/*` (using the existing `@vercel/node` handler signature) own their data through a Prisma client against a dedicated Supabase Postgres. Shared backend code lives in `api/outreach/_lib/` (underscore-prefixed so Vercel does not treat it as routes). OAuth doubles as both team login and Gmail authorization.

**Tech Stack:** Vite 6 + React 19 + Tailwind 4 (existing), Prisma 6 + Supabase Postgres (new), `googleapis` for OAuth + Gmail, Vitest for unit tests, `@vercel/node` serverless functions, Node `crypto` for token signing + refresh-token encryption.

**Spec:** `docs/superpowers/specs/2026-06-08-arryve-outreach-platform-design.md`

---

## Phase roadmap

This plan covers **Phase 1 only**. Later phases get their own plans:

- **Phase 1 — Foundation & Access (this plan):** DB + Prisma, Vitest, outreach entry + Vercel rewrite, Google sign-in (domain-restricted) + session, connect first mailbox, minimal authed shell. *Delivers: a team member logs in and connects `contact@tryarryve.com`.*
- **Phase 2 — Inbox:** Gmail History-API sync, message storage, contact/prospect derivation, threaded inbox UI. *Delivers: all email visible in the console.*
- **Phase 3 — Send & tracking:** compose/reply/send via Gmail, open pixel, click redirects, reply detection, unsubscribe/suppression. *Delivers: send tracked email; see opens/clicks/replies.*
- **Phase 4 — Sequences (drip):** sequence builder, enrollment, scheduled sends + daily Vercel Cron runner, stop-on-reply. *Delivers: automated follow-ups.*
- **Phase 5 — Dashboard:** stats aggregation + the separate dashboard page. *Delivers: metrics + who opened / who replied.*

The Prisma schema in Phase 1 (Task 3) defines the **full** model set for all phases so we migrate once; later phases add only the code that uses them.

---

## Prerequisites (team must set up before execution can finish)

These are account-level and block the manual-verification steps, not the code:

1. **Supabase project** (free). Copy the **pooled** connection string (Transaction mode, port 6543, append `?pgbouncer=true&connection_limit=1`) → `DATABASE_URL`, and the **direct** string (port 5432) → `DIRECT_URL`.
2. **Google Cloud project**: enable the Gmail API, configure an **Internal** OAuth consent screen for the Workspace, create an **OAuth Web client**. Authorized redirect URI: `https://outreach.tryarryve.com/api/outreach/auth/google/callback` (and `http://localhost:3000/api/outreach/auth/google/callback` for dev). → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
3. **DNS/Domain:** add `outreach.tryarryve.com` to the Vercel project (alias) and point DNS at Vercel.
4. **Secrets:** generate `ENCRYPTION_KEY` (32 bytes base64: `openssl rand -base64 32`) and `SESSION_SECRET` (`openssl rand -base64 32`).
5. **Env** (`.env.local` for dev, Vercel env for prod): `DATABASE_URL`, `DIRECT_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_KEY`, `SESSION_SECRET`, `APP_BASE_URL` (e.g. `http://localhost:3000` in dev).

> Tasks 1–11 (code + unit tests) can be built and type-checked without these. Task 12 (the live OAuth flow) needs them.

---

## File structure

```
Landing page/
  prisma/
    schema.prisma                      # new: full model set
  api/outreach/
    _lib/
      prisma.ts                        # Prisma client singleton (serverless-safe)
      crypto.ts                        # encrypt/decrypt, sign/verify, randomToken
      crypto.test.ts
      session.ts                       # session + state cookies
      session.test.ts
      google.ts                        # OAuth client, scopes, token exchange, userinfo
      env.ts                           # required-env reader
    auth/
      google/
        start.ts                       # GET → redirect to Google consent
        callback.ts                    # GET → exchange, verify domain, store, set session
      session.ts                       # GET → current user or 401
      logout.ts                        # POST → clear session
    mailboxes.ts                       # GET → connected accounts
  src/outreach/
    main.tsx                           # entry mount
    OutreachApp.tsx                    # auth gate → SignIn | Shell
    SignIn.tsx
    Shell.tsx
    api.ts                             # typed fetch helpers
    outreach.css                       # imports brand base
  outreach.html                        # new Vite entry
  vite.config.ts                       # +outreach input  (modify)
  vercel.json                          # +subdomain rewrite (modify)
  vitest.config.ts                     # new
  package.json                         # +deps, +scripts (modify)
```

Import convention: new outreach backend files use **extensionless relative imports** (`./crypto`, `./prisma`), which resolve under the existing `moduleResolution: bundler` in tsc, Vitest, and the Vercel function bundler.

---

## Task 1: Dependencies & npm scripts

**Files:** Modify `package.json`

- [ ] **Step 1: Install runtime + dev deps**

```bash
cd "Landing page"
npm install @prisma/client googleapis
npm install -D prisma vitest @vercel/node
```

- [ ] **Step 2: Add scripts to `package.json`**

Add to the `"scripts"` block:

```json
"test": "vitest run",
"test:watch": "vitest",
"db:generate": "prisma generate",
"db:migrate": "prisma migrate dev",
"db:deploy": "prisma migrate deploy",
"db:push": "prisma db push"
```

- [ ] **Step 3: Verify install**

Run: `npx prisma --version && npx vitest --version`
Expected: both print versions, no error.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(outreach): add prisma, googleapis, vitest deps + scripts"
```

---

## Task 2: Vitest config

**Files:** Create `vitest.config.ts`

- [ ] **Step 1: Write the config**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['api/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
```

- [ ] **Step 2: Add a smoke test**

Create `api/outreach/_lib/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest';

describe('vitest', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 3: Run**

Run: `npm test`
Expected: 1 passing test.

- [ ] **Step 4: Delete the smoke test and commit**

```bash
rm api/outreach/_lib/smoke.test.ts
git add vitest.config.ts
git commit -m "chore(outreach): vitest config"
```

---

## Task 3: Prisma schema + client

**Files:** Create `prisma/schema.prisma`, `api/outreach/_lib/prisma.ts`

- [ ] **Step 1: Write the schema (full model set for all phases)**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

enum EmailDirection { OUTBOUND INBOUND }
enum EmailEventType { DELIVERED OPEN CLICK REPLY BOUNCE COMPLAINT UNSUBSCRIBE }
enum GmailAccountStatus { CONNECTED EXPIRED REVOKED ERROR }
enum SuppressionReason { UNSUBSCRIBED BOUNCED COMPLAINED MANUAL }
enum EnrollmentStatus { ACTIVE PAUSED COMPLETED STOPPED }
enum ScheduledSendStatus { PENDING SENT SKIPPED FAILED }

model AdminUser {
  id           String         @id @default(cuid())
  email        String         @unique
  name         String?
  createdAt    DateTime       @default(now())
  gmailAccounts GmailAccount[]
  prospects    Prospect[]
}

model GmailAccount {
  id              String             @id @default(cuid())
  email           String             @unique
  ownerId         String
  owner           AdminUser          @relation(fields: [ownerId], references: [id])
  refreshTokenEnc String
  accessToken     String?
  tokenExpiry     DateTime?
  scopes          String[]
  lastHistoryId   String?
  dailySentCount  Int                @default(0)
  status          GmailAccountStatus @default(CONNECTED)
  createdAt       DateTime           @default(now())
  updatedAt       DateTime           @updatedAt
  messages        EmailMessage[]
}

model Prospect {
  id           String         @id @default(cuid())
  name         String
  domain       String?
  city         String?
  state        String?
  stage        String         @default("new")
  assignedToId String?
  assignedTo   AdminUser?     @relation(fields: [assignedToId], references: [id])
  notes        String?
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt
  contacts     Contact[]
  messages     EmailMessage[]
  enrollments  SequenceEnrollment[]
  @@index([domain])
}

model Contact {
  id          String         @id @default(cuid())
  prospectId  String
  prospect    Prospect       @relation(fields: [prospectId], references: [id])
  firstName   String?
  lastName    String?
  email       String         @unique
  role        String?
  phone       String?
  isPrimary   Boolean        @default(false)
  createdAt   DateTime       @default(now())
  messages    EmailMessage[]
  enrollments SequenceEnrollment[]
}

model EmailMessage {
  id             String         @id @default(cuid())
  direction      EmailDirection
  prospectId     String
  prospect       Prospect       @relation(fields: [prospectId], references: [id])
  contactId      String
  contact        Contact        @relation(fields: [contactId], references: [id])
  gmailAccountId String
  gmailAccount   GmailAccount   @relation(fields: [gmailAccountId], references: [id])
  enrollmentId   String?
  enrollment     SequenceEnrollment? @relation(fields: [enrollmentId], references: [id])
  gmailMessageId String         @unique
  gmailThreadId  String
  subject        String
  bodyHtml       String
  bodyText       String
  fromEmail      String
  toEmail        String
  openToken      String?        @unique
  sentAt         DateTime?
  receivedAt     DateTime?
  createdAt      DateTime       @default(now())
  events         EmailEvent[]
  trackedLinks   TrackedLink[]
  @@index([gmailThreadId])
  @@index([prospectId, direction])
}

model EmailEvent {
  id             String         @id @default(cuid())
  emailMessageId String
  emailMessage   EmailMessage   @relation(fields: [emailMessageId], references: [id])
  type           EmailEventType
  occurredAt     DateTime       @default(now())
  ipAddress      String?
  userAgent      String?
  linkUrl        String?
  metadata       Json?
  @@index([emailMessageId, type])
}

model TrackedLink {
  id             String       @id @default(cuid())
  emailMessageId String
  emailMessage   EmailMessage @relation(fields: [emailMessageId], references: [id])
  token          String       @unique
  originalUrl    String
  createdAt      DateTime     @default(now())
}

model Suppression {
  id        String            @id @default(cuid())
  email     String            @unique
  reason    SuppressionReason
  note      String?
  createdAt DateTime          @default(now())
}

model Sequence {
  id          String               @id @default(cuid())
  name        String
  isActive    Boolean              @default(true)
  createdAt   DateTime             @default(now())
  steps       SequenceStep[]
  enrollments SequenceEnrollment[]
}

model SequenceStep {
  id          String   @id @default(cuid())
  sequenceId  String
  sequence    Sequence @relation(fields: [sequenceId], references: [id])
  order       Int
  waitDays    Int
  subject     String
  bodyHtml    String
  @@unique([sequenceId, order])
}

model SequenceEnrollment {
  id           String           @id @default(cuid())
  sequenceId   String
  sequence     Sequence         @relation(fields: [sequenceId], references: [id])
  prospectId   String
  prospect     Prospect         @relation(fields: [prospectId], references: [id])
  contactId    String
  contact      Contact          @relation(fields: [contactId], references: [id])
  status       EnrollmentStatus @default(ACTIVE)
  currentStep  Int              @default(0)
  createdAt    DateTime         @default(now())
  scheduled    ScheduledSend[]
  messages     EmailMessage[]
}

model ScheduledSend {
  id           String              @id @default(cuid())
  enrollmentId String
  enrollment   SequenceEnrollment  @relation(fields: [enrollmentId], references: [id])
  stepOrder    Int
  dueAt        DateTime
  status       ScheduledSendStatus @default(PENDING)
  createdAt    DateTime            @default(now())
  @@index([status, dueAt])
}
```

- [ ] **Step 2: Write the Prisma client singleton**

Create `api/outreach/_lib/prisma.ts`:

```ts
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
```

- [ ] **Step 3: Generate the client and migrate** (needs `DATABASE_URL` + `DIRECT_URL`)

Run: `npm run db:generate && npx prisma migrate dev --name init_outreach`
Expected: client generated; one migration created and applied; no error.

- [ ] **Step 4: Add Prisma generate to build so Vercel regenerates the client**

In `package.json`, change `"build"` from `"vite build"` to:

```json
"build": "prisma generate && vite build"
```

- [ ] **Step 5: Verify typecheck**

Run: `npm run lint`  (this is `tsc --noEmit`)
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add prisma/schema.prisma prisma/migrations api/outreach/_lib/prisma.ts package.json
git commit -m "feat(outreach): prisma schema + client singleton"
```

---

## Task 4: Env reader

**Files:** Create `api/outreach/_lib/env.ts`

- [ ] **Step 1: Write the reader**

```ts
export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}
```

- [ ] **Step 2: Commit**

```bash
git add api/outreach/_lib/env.ts
git commit -m "feat(outreach): required-env reader"
```

---

## Task 5: Crypto utilities (TDD)

**Files:** Create `api/outreach/_lib/crypto.ts`, `api/outreach/_lib/crypto.test.ts`

- [ ] **Step 1: Write failing tests**

Create `api/outreach/_lib/crypto.test.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { encryptSecret, decryptSecret, signToken, verifyToken, randomToken } from './crypto';

beforeAll(() => {
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  process.env.SESSION_SECRET = 'test-session-secret';
});

describe('encryptSecret/decryptSecret', () => {
  it('round-trips a value', () => {
    const enc = encryptSecret('refresh-token-123');
    expect(enc).not.toContain('refresh-token-123');
    expect(decryptSecret(enc)).toBe('refresh-token-123');
  });

  it('rejects tampered ciphertext', () => {
    const enc = encryptSecret('x');
    const parts = enc.split('.');
    parts[2] = Buffer.from('tampered').toString('base64');
    expect(() => decryptSecret(parts.join('.'))).toThrow();
  });
});

describe('signToken/verifyToken', () => {
  it('round-trips a payload', () => {
    const t = signToken({ adminId: 'a1' });
    expect(verifyToken<{ adminId: string }>(t)?.adminId).toBe('a1');
  });

  it('returns null for a bad signature', () => {
    const t = signToken({ adminId: 'a1' });
    expect(verifyToken(t.slice(0, -2) + 'zz')).toBeNull();
  });
});

describe('randomToken', () => {
  it('produces unique url-safe tokens', () => {
    expect(randomToken()).not.toBe(randomToken());
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — `./crypto` not found / exports missing.

- [ ] **Step 3: Implement**

Create `api/outreach/_lib/crypto.ts`:

```ts
import crypto from 'node:crypto';

const ALGO = 'aes-256-gcm';

function encKey(): Buffer {
  const key = Buffer.from(process.env.ENCRYPTION_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes (base64)');
  return key;
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, encKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join('.');
}

export function decryptSecret(payload: string): string {
  const [ivB, tagB, encB] = payload.split('.');
  if (!ivB || !tagB || !encB) throw new Error('malformed ciphertext');
  const decipher = crypto.createDecipheriv(ALGO, encKey(), Buffer.from(ivB, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(encB, 'base64')), decipher.final()]).toString('utf8');
}

function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('Missing SESSION_SECRET');
  return s;
}

export function signToken(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken<T>(token: string): T | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', sessionSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: all crypto tests PASS.

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/crypto.ts api/outreach/_lib/crypto.test.ts
git commit -m "feat(outreach): crypto utils (aes-gcm encryption, hmac tokens)"
```

---

## Task 6: Session & state cookies (TDD)

**Files:** Create `api/outreach/_lib/session.ts`, `api/outreach/_lib/session.test.ts`

- [ ] **Step 1: Write failing tests**

Create `api/outreach/_lib/session.test.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { sessionCookie, clearSessionCookie, readAdminId, stateCookie, readState } from './session';

beforeAll(() => {
  process.env.SESSION_SECRET = 'test-session-secret';
});

describe('session cookies', () => {
  it('sets an httpOnly cookie and reads the admin id back', () => {
    const setCookie = sessionCookie('admin-1');
    expect(setCookie).toMatch(/HttpOnly/i);
    const cookieHeader = setCookie.split(';')[0]; // "oa_session=...."
    const value = cookieHeader.split('=').slice(1).join('=');
    expect(readAdminId({ oa_session: value })).toBe('admin-1');
  });

  it('returns null when no cookie present', () => {
    expect(readAdminId({})).toBeNull();
  });

  it('clear cookie expires it', () => {
    expect(clearSessionCookie()).toMatch(/Max-Age=0/i);
  });

  it('state cookie round-trips', () => {
    const set = stateCookie('xyz');
    const value = set.split(';')[0].split('=').slice(1).join('=');
    expect(readState({ oa_oauth_state: value })).toBe('xyz');
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — `./session` not found.

- [ ] **Step 3: Implement**

Create `api/outreach/_lib/session.ts`:

```ts
import { signToken, verifyToken } from './crypto';

const SESSION = 'oa_session';
const STATE = 'oa_oauth_state';
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

export function sessionCookie(adminId: string): string {
  const token = signToken({ adminId });
  return `${SESSION}=${token}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${60 * 60 * 24 * 7}`;
}

export function clearSessionCookie(): string {
  return `${SESSION}=; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=0`;
}

export function readAdminId(cookies: Record<string, string | undefined>): string | null {
  const raw = cookies[SESSION];
  if (!raw) return null;
  return verifyToken<{ adminId: string }>(raw)?.adminId ?? null;
}

export function stateCookie(state: string): string {
  return `${STATE}=${state}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=600`;
}

export function clearStateCookie(): string {
  return `${STATE}=; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=0`;
}

export function readState(cookies: Record<string, string | undefined>): string | null {
  return cookies[STATE] ?? null;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: all session tests PASS.

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/session.ts api/outreach/_lib/session.test.ts
git commit -m "feat(outreach): session + oauth-state cookies"
```

---

## Task 7: Google OAuth client helper

**Files:** Create `api/outreach/_lib/google.ts`

- [ ] **Step 1: Implement**

```ts
import { google } from 'googleapis';
import { requireEnv } from './env';

export const WORKSPACE_DOMAIN = 'tryarryve.com';

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export function makeOAuthClient() {
  return new google.auth.OAuth2(
    requireEnv('GOOGLE_CLIENT_ID'),
    requireEnv('GOOGLE_CLIENT_SECRET'),
    `${requireEnv('APP_BASE_URL')}/api/outreach/auth/google/callback`,
  );
}

export function consentUrl(state: string): string {
  return makeOAuthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: SCOPES,
    state,
    hd: WORKSPACE_DOMAIN,
  });
}

export type GoogleIdentity = { email: string; hd?: string; name?: string };

export async function exchangeAndIdentify(code: string) {
  const client = makeOAuthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const { data } = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();
  const identity: GoogleIdentity = {
    email: data.email ?? '',
    hd: data.hd ?? undefined,
    name: data.name ?? undefined,
  };
  return { tokens, identity };
}

export function isWorkspaceUser(identity: GoogleIdentity): boolean {
  return identity.hd === WORKSPACE_DOMAIN && identity.email.endsWith(`@${WORKSPACE_DOMAIN}`);
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint`
Expected: no errors.

```bash
git add api/outreach/_lib/google.ts
git commit -m "feat(outreach): google oauth client helper"
```

---

## Task 8: OAuth start endpoint

**Files:** Create `api/outreach/auth/google/start.ts`

- [ ] **Step 1: Implement**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { consentUrl } from '../../_lib/google';
import { randomToken } from '../../_lib/crypto';
import { stateCookie } from '../../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  try {
    const state = randomToken(16);
    res.setHeader('Set-Cookie', stateCookie(state));
    res.redirect(consentUrl(state));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/auth/google/start.ts
git commit -m "feat(outreach): oauth start endpoint"
```

---

## Task 9: OAuth callback endpoint

**Files:** Create `api/outreach/auth/google/callback.ts`

- [ ] **Step 1: Implement**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../../_lib/prisma';
import { exchangeAndIdentify, isWorkspaceUser } from '../../_lib/google';
import { encryptSecret } from '../../_lib/crypto';
import { sessionCookie, clearStateCookie, readState } from '../../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const expectedState = readState(req.cookies);
  if (!code || !state || !expectedState || state !== expectedState) {
    return res.status(400).send('Invalid OAuth state');
  }

  try {
    const { tokens, identity } = await exchangeAndIdentify(code);
    if (!isWorkspaceUser(identity)) {
      return res.status(403).send('Only tryarryve.com Workspace accounts are allowed.');
    }

    const admin = await prisma.adminUser.upsert({
      where: { email: identity.email },
      create: { email: identity.email, name: identity.name },
      update: { name: identity.name },
    });

    const base = {
      accessToken: tokens.access_token ?? null,
      tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      scopes: tokens.scope ? tokens.scope.split(' ') : [],
      status: 'CONNECTED' as const,
    };

    await prisma.gmailAccount.upsert({
      where: { email: identity.email },
      create: {
        email: identity.email,
        ownerId: admin.id,
        // refresh_token is only returned on first consent; prompt=consent forces it
        refreshTokenEnc: encryptSecret(tokens.refresh_token ?? ''),
        ...base,
      },
      update: {
        ...base,
        ...(tokens.refresh_token ? { refreshTokenEnc: encryptSecret(tokens.refresh_token) } : {}),
      },
    });

    res.setHeader('Set-Cookie', [clearStateCookie(), sessionCookie(admin.id)]);
    res.redirect('/outreach');
  } catch (err) {
    res.status(500).send(`OAuth error: ${(err as Error).message}`);
  }
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/auth/google/callback.ts
git commit -m "feat(outreach): oauth callback — domain check, store account, set session"
```

---

## Task 10: Session, logout, mailboxes endpoints

**Files:** Create `api/outreach/auth/session.ts`, `api/outreach/auth/logout.ts`, `api/outreach/mailboxes.ts`

- [ ] **Step 1: Session endpoint**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../_lib/prisma';
import { readAdminId } from '../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.cookies);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });
  const admin = await prisma.adminUser.findUnique({
    where: { id: adminId },
    select: { id: true, email: true, name: true },
  });
  if (!admin) return res.status(401).json({ error: 'unauthenticated' });
  return res.status(200).json({ user: admin });
}
```

- [ ] **Step 2: Logout endpoint**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { clearSessionCookie } from '../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  res.setHeader('Set-Cookie', clearSessionCookie());
  return res.status(204).end();
}
```

- [ ] **Step 3: Mailboxes endpoint**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from './_lib/prisma';
import { readAdminId } from './_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.cookies);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });
  const accounts = await prisma.gmailAccount.findMany({
    select: { id: true, email: true, status: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  return res.status(200).json({ accounts });
}
```

- [ ] **Step 4: Typecheck + commit**

Run: `npm run lint` → no errors.

```bash
git add api/outreach/auth/session.ts api/outreach/auth/logout.ts api/outreach/mailboxes.ts
git commit -m "feat(outreach): session, logout, mailboxes endpoints"
```

---

## Task 11: Frontend entry + auth-gated shell

**Files:** Create `outreach.html`, `src/outreach/main.tsx`, `src/outreach/OutreachApp.tsx`, `src/outreach/SignIn.tsx`, `src/outreach/Shell.tsx`, `src/outreach/api.ts`, `src/outreach/outreach.css`; modify `vite.config.ts`, `vercel.json`

- [ ] **Step 1: HTML entry**

Create `outreach.html` (mirror `index.html`'s head for fonts; minimal body):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Arryve Outreach</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/outreach/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: CSS**

Create `src/outreach/outreach.css`:

```css
@import '../index.css';
```

- [ ] **Step 3: API helpers**

Create `src/outreach/api.ts`:

```ts
export type SessionUser = { id: string; email: string; name: string | null };
export type Mailbox = { id: string; email: string; status: string; createdAt: string };

export async function getSession(): Promise<SessionUser | null> {
  const r = await fetch('/api/outreach/auth/session');
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('session check failed');
  return (await r.json()).user as SessionUser;
}

export async function getMailboxes(): Promise<Mailbox[]> {
  const r = await fetch('/api/outreach/mailboxes');
  if (!r.ok) throw new Error('mailboxes failed');
  return (await r.json()).accounts as Mailbox[];
}

export async function logout(): Promise<void> {
  await fetch('/api/outreach/auth/logout', { method: 'POST' });
}
```

- [ ] **Step 4: Sign-in screen**

Create `src/outreach/SignIn.tsx`:

```tsx
export function SignIn() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-neutral-900">Arryve Outreach</h1>
        <p className="mt-2 text-sm text-neutral-500">
          Team-only. Sign in with your tryarryve.com Google account.
        </p>
        <a
          href="/api/outreach/auth/google/start"
          className="mt-6 flex h-11 items-center justify-center rounded-xl bg-neutral-900 px-4 font-medium text-white transition hover:bg-neutral-700"
        >
          Sign in with Google
        </a>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Shell**

Create `src/outreach/Shell.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { getMailboxes, logout, type Mailbox, type SessionUser } from './api';

export function Shell({ user, onSignOut }: { user: SessionUser; onSignOut: () => void }) {
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);

  useEffect(() => {
    getMailboxes().then(setMailboxes).catch(() => setMailboxes([]));
  }, []);

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
        <span className="font-semibold text-neutral-900">Arryve Outreach</span>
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
                <span className="text-xs font-medium text-emerald-600">{m.status}</span>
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
    </div>
  );
}
```

- [ ] **Step 6: App + auth gate**

Create `src/outreach/OutreachApp.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { getSession, type SessionUser } from './api';
import { SignIn } from './SignIn';
import { Shell } from './Shell';

export function OutreachApp() {
  const [state, setState] = useState<{ loading: boolean; user: SessionUser | null }>({
    loading: true,
    user: null,
  });

  useEffect(() => {
    getSession().then((user) => setState({ loading: false, user }));
  }, []);

  if (state.loading) {
    return <div className="min-h-screen flex items-center justify-center text-neutral-400">Loading…</div>;
  }
  if (!state.user) return <SignIn />;
  return <Shell user={state.user} onSignOut={() => setState({ loading: false, user: null })} />;
}
```

- [ ] **Step 7: Entry mount**

Create `src/outreach/main.tsx`:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OutreachApp } from './OutreachApp';
import './outreach.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OutreachApp />
  </StrictMode>,
);
```

- [ ] **Step 8: Add the Vite entry**

In `vite.config.ts`, add to `build.rollupOptions.input`:

```ts
          outreach: path.resolve(__dirname, 'outreach.html'),
```

- [ ] **Step 9: Vercel rewrite for the subdomain**

In `vercel.json`, replace the `rewrites` array with:

```json
  "rewrites": [
    { "source": "/form", "destination": "/form.html" },
    {
      "source": "/((?!api/|assets/).*)",
      "has": [{ "type": "host", "value": "outreach.tryarryve.com" }],
      "destination": "/outreach.html"
    }
  ]
```

- [ ] **Step 10: Typecheck + build**

Run: `npm run lint && npx vite build`
Expected: typecheck clean; build emits `dist/outreach.html`.

- [ ] **Step 11: Commit**

```bash
git add outreach.html src/outreach vite.config.ts vercel.json
git commit -m "feat(outreach): authed console entry + shell"
```

---

## Task 12: Live verification (needs prerequisites)

**Files:** none (manual)

- [ ] **Step 1: Set dev env** in `.env.local`: `DATABASE_URL`, `DIRECT_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_KEY`, `SESSION_SECRET`, `APP_BASE_URL=http://localhost:3000`.

- [ ] **Step 2: Apply schema** — `npx prisma migrate dev` (if not already). Confirm tables exist in Supabase.

- [ ] **Step 3: Run dev** — `npm run dev`, open `http://localhost:3000/outreach`.
  - Note: dev serves the entry at `/outreach.html`; with `cleanUrls` use `/outreach`. (The host-based subdomain rewrite only applies on Vercel.)

- [ ] **Step 4: Sign in** — click "Sign in with Google", complete consent with a `@tryarryve.com` account.
  - Expected: redirected back to `/outreach`, shell shows your email + the connected mailbox with status `CONNECTED`.

- [ ] **Step 5: Verify storage** — in Supabase, confirm one `AdminUser` row and one `GmailAccount` row; `refreshTokenEnc` is non-empty and NOT plaintext.

- [ ] **Step 6: Verify rejection** — attempt sign-in with a non-Workspace Google account.
  - Expected: 403 "Only tryarryve.com Workspace accounts are allowed."

- [ ] **Step 7: Verify session + logout** — refresh `/outreach` (stays signed in); click "Sign out" (returns to sign-in screen).

- [ ] **Step 8: Full test + typecheck gate**

Run: `npm test && npm run lint`
Expected: all unit tests pass; no type errors.

---

## Phase 1 completion

After Task 12 passes:
- **Announce:** "I'm using the finishing-a-development-branch skill to complete this work."
- **REQUIRED SUB-SKILL:** Use superpowers:finishing-a-development-branch — verify tests, present options, execute choice.

Then return to brainstorming/writing-plans for **Phase 2 (Inbox)**.
