# Arryve Outreach Platform — Design Spec

**Date:** 2026-06-08
**Status:** Approved design (pre-plan)
**Owner:** Arryve founders (Rakhmatjon, Nurislombek)

## Goal

A team-only email outreach console at `outreach.tryarryve.com` that lets the Arryve
team run and monitor cold outreach to hotels: connect their Google Workspace
mailboxes, send and manage email, run automated follow-up sequences, and watch a
dashboard of opens / clicks / replies. Built inside the existing Landing page
project so it shares the brand and deploy.

## Why

The earlier embedded CRM (in the separate Next.js app) was rejected — too heavy and
not what the team wanted. This is a focused, standalone tool whose single job is
**making outreach visible and manageable**: who did we email, did they open it, did
they reply, and what follow-up is queued.

## Non-goals (v1)

- No CSV lead import. Contacts are created from real email activity (start empty).
- No phone/SMS, no shared team chat, no billing.
- No multi-tenant / external customers — internal Arryve team only.
- No A/B testing of subject lines, no AI-generated copy (can come later).

## Users & access

- Small internal team (starts with 2 founders, grows with diaspora hires).
- Access gated by **Sign in with Google**, restricted to the `tryarryve.com`
  Google Workspace domain. Anyone outside the domain is rejected.
- The same Google OAuth consent grants Gmail scopes, so signing in and connecting a
  mailbox are one flow. A user may connect more than one mailbox.

## Architecture

### Frontend
- Lives in the existing Vite SPA (`Landing page/src/`). Tailwind 4 + Fraunces/Inter,
  so it matches the marketing brand automatically.
- **Dedicated entry:** the console is its own Vite entry (`outreach.html` →
  `src/outreach.tsx` → `OutreachApp`), added to `vite.config.ts`
  `build.rollupOptions.input` — matching the existing multi-entry pattern
  (`pitch.html`, `form.html`, …). A Vercel rewrite serves `outreach.tryarryve.com`
  from `outreach.html`, and the subdomain is added as a domain alias on the same
  Vercel project. The marketing site is untouched.
- Internal console navigation (inbox / dashboard / sequences) uses lightweight
  client-side routing added for this entry only.

### Backend
- Vercel **serverless functions** under `Landing page/api/outreach/*`, using the same
  `@vercel/node` handler signature as the existing `api/` functions
  (`export default async function handler(req, res)`).
- Unlike the existing functions (which HMAC-proxy to `api.tryarryve.com`), these own
  their data directly through a Prisma client against the platform's own Postgres.
- All Gmail calls, token handling, tracking endpoints, the sequence runner, and data
  reads/writes are serverless. Nothing requires a long-running server.

### Data
- **Prisma + a dedicated Postgres** provisioned for this platform (Supabase free
  tier). Prisma is added to this project (it has no DB today); the client runs inside
  the serverless functions and connects through Supabase's **connection pooler**
  (PgBouncer) so it is safe for serverless cold starts. `prisma generate` runs at
  build, `prisma migrate` against the direct connection.
- The data models are **re-created in a new Prisma schema in this project**, with
  field definitions adapted from the other (Next.js) project's schema as a reference.
  This platform does not share that project's database.
- The platform starts with empty contact/email data and fills as mailboxes sync.

### Auth session
- After Google OAuth, the callback issues an httpOnly, Secure session cookie scoped
  to `outreach.tryarryve.com`. Session maps to an `AdminUser`.
- Serverless functions validate the session cookie on every request.

## Data model

This project's new Prisma schema defines these models (field definitions adapted from
the other project's `prisma/schema.prisma` as a reference). The ones this platform
uses:

- **AdminUser** — a team member. Linked to the Google identity used to sign in.
- **GmailAccount** — a connected mailbox. Fields: `email`, `refreshTokenEnc`
  (encrypted), `accessToken`, `tokenExpiry`, `scopes`, `lastHistoryId`,
  `dailySentCount`, `status` (`CONNECTED | EXPIRED | REVOKED | ERROR`). Multiple per
  team; multiple per user allowed.
- **Prospect** — a hotel/company. Derived from a contact's email domain on sync, or
  added manually. Fields incl. `name`, `domain`, `city`, `state`, `stage`,
  `assignedToId`, `notes`.
- **Contact** — a person. Fields incl. `firstName`, `lastName`, `email`, `role`,
  `isPrimary`. Created from synced threads (by email address) or manually.
- **EmailMessage** — one email, inbound or outbound. Key fields: `direction`
  (`OUTBOUND | INBOUND`), `prospectId`, `contactId`, `gmailAccountId`,
  `gmailMessageId` (unique), `gmailThreadId`, `subject`, `bodyHtml`, `bodyText`,
  `fromEmail`, `toEmail`, `openToken` (unique, nullable), `sentAt`, `receivedAt`.
  Indexed on `gmailThreadId` and `(prospectId, direction)`.
- **EmailEvent** — a tracked event on a message: `type`
  (`DELIVERED | OPEN | CLICK | REPLY | BOUNCE | COMPLAINT | UNSUBSCRIBE`),
  `occurredAt`, `ipAddress`, `userAgent`, `linkUrl`, `metadata`.
- **TrackedLink** — `token` (unique), `originalUrl`, `emailMessageId`. Powers click
  redirects.
- **Sequence / SequenceStep / SequenceEnrollment / ScheduledSend** — drip
  automation. A Sequence has ordered steps (each: wait offset + template). Enrolling
  a contact creates ScheduledSend rows for upcoming steps.
- **Suppression** — `email` (unique), `reason`
  (`UNSUBSCRIBED | BOUNCED | COMPLAINED | MANUAL`). Checked before every send.

Derivation rule on sync: for an email address `jane@grandhotel.com`, find-or-create
a **Prospect** by domain (`grandhotel.com`) and a **Contact** by address. This keeps
`EmailMessage.prospectId` / `contactId` populated without manual data entry.

## Features (v1)

### 1. Connect mailboxes
- "Connect a mailbox" → Google OAuth (offline access) → store `GmailAccount` with
  encrypted refresh token. First account is `contact@tryarryve.com`.
- A status indicator per account (`CONNECTED` / needs reconnect).
- All connected mailboxes aggregate into one inbox and one dashboard.

### 2. Unified inbox & email management
- **Sync:** a serverless function pulls messages via the Gmail **History API**
  (incremental, using `lastHistoryId`) and upserts `EmailMessage` rows; inbound
  messages on an existing thread also create an `EmailEvent(REPLY)`.
- **View:** threaded conversations across all connected mailboxes, filterable by
  mailbox, contact, and status (opened / replied / no-reply).
- **Compose / reply / send:** send via the Gmail API from the chosen connected
  mailbox. On send, the body is processed for tracking (below) and an
  `EmailMessage(OUTBOUND)` + `EmailEvent(DELIVERED)` are recorded.
- **Daily send cap** per `GmailAccount` (configurable, default conservative) to
  respect Gmail limits and protect deliverability.

### 3. Contacts
- Start empty. Auto-created from synced threads; manual add/edit also supported.
- Contact detail shows the full email history and tracking timeline for that person.

### 4. Sequences (drip)
- Build a sequence: ordered steps, each with a **wait** (e.g. Day 0, Day 3, Day 7)
  and an email template (subject + body, with `{{firstName}}`-style merge fields).
- **Enroll** contacts into a sequence → `ScheduledSend` rows for each future step.
- **Stop conditions:** a contact's enrollment halts automatically when they reply
  (detected on sync) or are added to `Suppression` (unsubscribe/bounce).
- **Runner:** a scheduled serverless function processes due `ScheduledSend` rows —
  for each, re-check stop conditions, then send the step and schedule the next.

### 5. Tracking (self-hosted, no paid services)
- **Opens:** each outbound email embeds a 1×1 pixel
  `…/api/outreach/track/open/{openToken}`. A request records `EmailEvent(OPEN)` with
  IP/UA, then returns a transparent GIF.
- **Clicks:** links in the body are rewritten to
  `…/api/outreach/track/click/{token}`; the endpoint records `EmailEvent(CLICK)`
  then 302-redirects to the original URL stored in `TrackedLink`.
- **Replies:** detected via Gmail thread sync → `EmailEvent(REPLY)`.
- **Unsubscribe:** every outbound email includes a tokenized unsubscribe link →
  adds the address to `Suppression(UNSUBSCRIBED)` and halts any active sequence.

### 6. Stats dashboard (separate page)
- A distinct page from the inbox, per the clarity requirement.
- Top-line metrics: emails sent, open rate, click rate, reply rate (over a selected
  date range, filterable by mailbox and sequence).
- **Who opened** and **who replied** — lists of contacts with last-activity time and
  a link to the thread.
- Per-sequence performance (sent / opened / replied by step).

## Serverless endpoints (`api/outreach/*`)

| Endpoint | Method | Purpose |
|---|---|---|
| `auth/google/start` | GET | Begin OAuth (offline, domain-restricted) |
| `auth/google/callback` | GET | Exchange code, store `GmailAccount`, set session cookie |
| `auth/session` | GET | Return current signed-in user |
| `auth/logout` | POST | Clear session |
| `mailboxes` | GET | List connected accounts + status |
| `gmail/sync` | POST | Incremental thread/message sync for an account |
| `gmail/send` | POST | Send (or reply); inject tracking; record message |
| `contacts` | GET/POST | List / create contacts |
| `contacts/:id` | GET/PATCH | Contact detail / edit |
| `threads/:id` | GET | Thread with messages + events |
| `sequences` | GET/POST | List / create sequences |
| `sequences/:id/enroll` | POST | Enroll contacts |
| `track/open/:token` | GET | Open pixel → `EmailEvent(OPEN)` → GIF |
| `track/click/:token` | GET | Click → `EmailEvent(CLICK)` → 302 |
| `unsubscribe/:token` | GET | Add to `Suppression`, halt sequences |
| `cron/process-sends` | POST | Scheduled drip runner (auth via secret header) |
| `stats` | GET | Dashboard aggregates |

## Scheduling (no paid services)

Drip steps are **day-granularity**, so high-frequency cron is unnecessary. A free
**Vercel Cron** job (daily on the free tier) triggers `cron/process-sends`, which
sends all steps due that day. If finer cadence is ever needed, a free external
pinger (e.g. a GitHub Actions scheduled workflow) can hit the same secured endpoint —
no paid plan required either way. The endpoint authenticates the caller with a shared
secret header.

## Testing

The project has no test runner today, so the build adds **Vitest**. Split:

- **Unit-tested** (pure logic): refresh-token encryption round-trip, session-token
  sign/verify, OAuth state generation, tracking-token + link rewriting,
  open/click event recording, merge-field rendering, sequence due-date and
  stop-condition logic, suppression checks.
- **Manually verified** (need real Google auth / a browser): OAuth sign-in and
  mailbox connect, Gmail send + sync, the inbox and dashboard UIs.
- `tsc --noEmit` (the existing `lint` script) plus `vitest run` gate each phase.

## Security

- **Refresh tokens encrypted at rest** (`refreshTokenEnc`) using an app
  `ENCRYPTION_KEY` env var; access tokens are short-lived and refreshed on demand.
- **Domain-restricted auth** — only `tryarryve.com` Workspace identities admitted.
- Session cookie is httpOnly + Secure + SameSite.
- **No secrets/PII in URLs** beyond opaque tokens. Tracking tokens are random and map
  server-side to the message/link.
- `cron/process-sends` requires a secret header so it can't be triggered publicly.
- **CAN-SPAM hygiene:** every cold email carries a working unsubscribe link and a
  physical mailing address in the footer.

## External prerequisites (team must provide)

These are account-level and can't be done from code:

1. **Postgres database** — a Supabase project (free tier). Gives a pooled connection
   string (serverless runtime) and a direct connection string (migrations).
2. **Google Cloud project** with the Gmail API enabled, an OAuth consent screen
   (Internal, for the Workspace), and OAuth client credentials
   (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`). Scopes:
   `gmail.send`, `gmail.readonly` (or `gmail.modify`), `userinfo.email`,
   `userinfo.profile`, with offline access for refresh tokens.
3. **DNS:** `outreach.tryarryve.com` CNAME/alias pointing at Vercel; add the domain
   to the Vercel project.
4. **Deliverability:** SPF, DKIM, and DMARC configured for the sending domain so cold
   email lands in inboxes, not spam.
5. **Env vars** in Vercel: `DATABASE_URL` (pooled), `DIRECT_URL` (direct, for
   migrations), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_KEY`,
   `SESSION_SECRET`, `CRON_SECRET`, `APP_BASE_URL`.

## Honest caveats

- **Open tracking is approximate.** Image proxying (Gmail caches pixels) and
  image-blocking make opens an indicative signal, not exact. Clicks and replies are
  reliable; opens are labeled as indicative in the UI.
- **Cold-email deliverability** depends on sender reputation and volume. Start with a
  low daily cap and warm up; this is operational, not just code.

## Success criteria (v1)

1. A team member signs in with their `tryarryve.com` Google account and connects
   `contact@tryarryve.com`.
2. Existing and new email on that mailbox appears, threaded, in the unified inbox.
3. They send an email from the console; it arrives, and an open (when images load),
   any link click, and a reply are recorded.
4. They build a 3-step sequence, enroll a contact, and the follow-ups send on
   schedule and stop automatically when the contact replies.
5. The dashboard shows accurate sent / click / reply totals and lists who opened and
   who replied.

## Future (post-v1)

- Import the existing 372-hotel leads list as enrollable contacts.
- Per-mailbox warmup automation and reputation monitoring.
- Subject-line A/B testing and AI-assisted drafting.
- Finer-grained scheduling if same-day multi-send cadence is needed.
