# Arryve Outreach — Setup & Go-Live Runbook

How to take the outreach platform from merged code to a running system at
`outreach.tryarryve.com`. The code is complete; everything here is the external
provisioning only you can do (Supabase, Google, Vercel, DNS).

**Architecture recap:** the outreach app is a separate entry (`outreach.html`)
inside the existing Vite project, served on the `outreach.tryarryve.com` host via
`vercel.json`. Its backend is the `api/outreach/*` Vercel serverless functions,
backed by Prisma + Supabase Postgres. Auth is Google OAuth restricted to the
`tryarryve.com` Workspace. No paid third-party services — tracking pixels,
click redirects, and reply detection are all self-hosted.

Work through the steps in order. Each one ends by giving you an env var value or
a piece of cloud config; collect the env vars as you go and set them in Vercel in
Step 7.

---

## 0. Accounts / access you need first

- **Supabase** account (free tier is fine).
- **Google Cloud Console** access for a project owned by the `tryarryve.com`
  Workspace, plus **Workspace admin** (or admin cooperation) to publish the OAuth
  app as *Internal*.
- **Vercel** project for this repo (already deploying the landing page).
- **DNS** control for `tryarryve.com`.
- Local `vercel` CLI (already a devDependency): `npx vercel login`.

---

## 1. Supabase Postgres → `DATABASE_URL` + `DIRECT_URL`

1. Create a new Supabase project. Pick a strong DB password and a region close
   to your Vercel region.
2. Project → **Connect** (or Settings → Database) and copy **two** connection
   strings:
   - **Transaction pooler** (pgBouncer, port **6543**) → this becomes
     `DATABASE_URL`. Append `?pgbouncer=true&connection_limit=1` — this is the
     serverless-safe one used at runtime.
   - **Direct connection** (port **5432**) → this becomes `DIRECT_URL`. Prisma
     uses it only for migrations.
3. Substitute your DB password into both strings.

```
DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
DIRECT_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres"
```

> Why both: Vercel functions are serverless and must connect through the pooler,
> but Prisma Migrate needs a direct connection. The schema already wires
> `url`/`directUrl` to these two vars (`prisma/schema.prisma`).

---

## 2. Generate app secrets → `ENCRYPTION_KEY`, `SESSION_SECRET`, `CRON_SECRET`

```bash
openssl rand -base64 32   # ENCRYPTION_KEY  (MUST decode to exactly 32 bytes)
openssl rand -base64 32   # SESSION_SECRET  (HMAC key for session cookies)
openssl rand -base64 32   # CRON_SECRET     (authorizes the sequence cron)
```

- `ENCRYPTION_KEY` encrypts Gmail refresh tokens at rest (AES-256-GCM). It must
  base64-decode to 32 bytes or the app throws on boot — `openssl rand -base64 32`
  gives exactly that.
- Keep all three out of git. They go in Vercel (Step 7) and your local `.env`.

---

## 3. Google OAuth client → `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`

1. In Google Cloud Console, select (or create) a project under the
   `tryarryve.com` org.
2. **APIs & Services → Library →** enable the **Gmail API**.
3. **OAuth consent screen:** set **User type = Internal**. Internal restricts
   sign-in to `tryarryve.com` Workspace users *and* skips Google's app-verification
   review for the restricted Gmail scopes. (External would force verification —
   avoid it.)
4. **Credentials → Create credentials → OAuth client ID → Web application.**
   Add **Authorized redirect URIs** (the callback path is fixed in code as
   `${APP_BASE_URL}/api/outreach/auth/google/callback`):
   - Production: `https://outreach.tryarryve.com/api/outreach/auth/google/callback`
   - Local dev:  `http://localhost:3000/api/outreach/auth/google/callback`
5. Copy the **Client ID** → `GOOGLE_CLIENT_ID` and **Client secret** →
   `GOOGLE_CLIENT_SECRET`.

The app requests these scopes (`api/outreach/_lib/google.ts`): `gmail.modify`,
`gmail.send`, `userinfo.email`, `userinfo.profile`. It forces
`access_type=offline` + `prompt=consent` so Google returns a **refresh token**
(needed for background sync and the cron). The callback rejects any account whose
domain isn't `tryarryve.com`.

---

## 4. `APP_BASE_URL`

The origin the app builds its OAuth callback from. Set per environment:

- Production: `https://outreach.tryarryve.com`
- Local dev:  `http://localhost:3000`

---

## 5. First database migration

The schema has never been migrated against a live DB. Run this **once** with the
Supabase URLs from Step 1 available in your shell (e.g. in local `.env`):

```bash
npx prisma migrate dev --name init   # creates the migration + applies it
npm run db:generate                  # prisma generate (also runs on every build)
```

For later deploys, production uses `npm run db:deploy` (`prisma migrate deploy`).

---

## 6. DNS for `outreach.tryarryve.com`

1. In the Vercel project → **Settings → Domains**, add `outreach.tryarryve.com`.
2. Create the DNS record Vercel asks for (usually a `CNAME` →
   `cname.vercel-dns.com`).
3. Wait for it to verify + issue TLS.

Routing is already handled: `vercel.json` rewrites every non-`/api`, non-`/assets`
request on that host to `/outreach.html`.

---

## 7. Set env vars in Vercel

Project → **Settings → Environment Variables**. Add all eight (Production, and
Preview if you want preview deploys to work). Use a localhost-flavored set in your
local `.env` for `vercel dev`.

| Var | Secret? | Value source |
|-----|:------:|--------------|
| `DATABASE_URL` | yes | Supabase pooled string (Step 1) |
| `DIRECT_URL` | yes | Supabase direct string (Step 1) |
| `ENCRYPTION_KEY` | yes | `openssl rand -base64 32` (Step 2) |
| `SESSION_SECRET` | yes | `openssl rand -base64 32` (Step 2) |
| `CRON_SECRET` | yes | `openssl rand -base64 32` (Step 2) |
| `GOOGLE_CLIENT_ID` | no | Google OAuth client (Step 3) |
| `GOOGLE_CLIENT_SECRET` | yes | Google OAuth client (Step 3) |
| `APP_BASE_URL` | no | `https://outreach.tryarryve.com` (Step 4) |

> `CRON_SECRET` does double duty: Vercel automatically sends it as
> `Authorization: Bearer <CRON_SECRET>` on scheduled cron calls, and the tick
> endpoint accepts that header (or a logged-in admin session).

---

## 8. Deploy

Push to the deploy branch / trigger a Vercel deploy. The build runs
`prisma generate && vite build`. Confirm the deploy is green and
`https://outreach.tryarryve.com` loads the sign-in screen.

---

## 9. Connect the first mailbox

1. Visit `https://outreach.tryarryve.com` and sign in with **contact@tryarryve.com**
   (must be a `tryarryve.com` Workspace account — others are rejected).
2. Approve the Google consent screen. On success you land on the **Dashboard**.
3. The mailbox now shows under **Mailboxes**. Add more team mailboxes later via
   "Connect another mailbox" — the platform is multi-mailbox.

---

## 10. End-to-end verification

This is the live check that was blocked pre-deploy. Walk each phase:

- **Phase 1 — Access:** sign-in works; a non-`tryarryve.com` Google account is
  refused; signing out clears the session.
- **Phase 2 — Inbox:** click **Sync** on the mailbox (or `POST
  /api/outreach/gmail/sync`). Threads appear in the inbox; opening one shows the
  message thread; contacts get derived from real participants.
- **Phase 3 — Send & tracking:** compose + send a test email to an address you
  control. Confirm it arrives, then: opening it registers an **OPEN** (1×1
  pixel), clicking a link registers a **CLICK** (redirect), and the unsubscribe
  link adds a suppression. Replying to it should flip the thread to **replied**
  on the next sync. (Daily send cap is 200 per mailbox.)
- **Phase 4 — Sequences:** create a sequence (pick the sending mailbox, add steps
  with wait-days + subject + body), enroll a test contact by email. Trigger the
  tick manually to send step 1 without waiting for the hourly cron:
  ```bash
  curl -X POST https://outreach.tryarryve.com/api/outreach/sequences/tick \
    -H "Authorization: Bearer $CRON_SECRET"
  ```
  Verify a reply **stops** the enrollment (no further steps send).
- **Phase 5 — Dashboard:** the funnel (sent / open / reply / click rates), recent
  activity, and per-sequence performance reflect the test sends above.

---

## Local development

`npm run dev` runs **Vite only** — it does *not* serve the `api/outreach/*`
functions, so OAuth, sync, send, etc. won't work under it. For full-stack local
testing use the Vercel CLI, which runs the SPA and the serverless functions
together and loads your local `.env`:

```bash
npx vercel dev          # serves on http://localhost:3000
```

Use the `http://localhost:3000/...` redirect URI from Step 3 and the localhost
`APP_BASE_URL` for local OAuth.

Run the unit tests anytime (no DB or network needed):

```bash
npm test
```

---

## Gotchas

- **Refresh token only on first consent.** Google returns it once; the app forces
  `prompt=consent` so it's always issued, and stores it encrypted. If you ever
  revoke access in Google, reconnect to mint a new one.
- **Pooled vs direct URL.** Runtime must use the pooled (6543) `DATABASE_URL`;
  migrations use the direct (5432) `DIRECT_URL`. Swapping them causes connection
  exhaustion on serverless or migration failures.
- **Internal OAuth app.** Keep the consent screen *Internal*. Switching to
  External triggers Google's restricted-scope verification (weeks of review) for
  the Gmail scopes.
- **Cron cadence.** Sequence steps advance hourly (`0 * * * *` in `vercel.json`).
  A step's wait-days is the earliest it can send, not an exact time.
