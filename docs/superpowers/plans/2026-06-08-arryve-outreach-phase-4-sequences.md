# Arryve Outreach — Phase 4: Drip Sequences Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the Arryve team define multi-step email drip sequences, enroll prospects, auto-send each step on schedule, and auto-stop a sequence the moment a prospect replies or unsubscribes.

**Architecture:** Pure template rendering (`personalize.ts`) + a sequence engine (`sequenceEngine.ts`) that enrolls contacts, materializes `ScheduledSend` rows, and on each tick sends due steps through the existing `sendEmail` orchestrator (extended to stamp `enrollmentId`). A Vercel Cron hits a `tick` endpoint hourly; the inbox sync halts active enrollments on reply. UI is a new `Sequences` surface in the Shell.

**Tech Stack:** Vite/React 19/Tailwind 4 SPA, Vercel serverless (`@vercel/node`), Prisma 6.19.2 + Postgres, Gmail API via `googleapis`. Models already exist in `prisma/schema.prisma` (`Sequence`, `SequenceStep`, `SequenceEnrollment`, `ScheduledSend`, enums `EnrollmentStatus`, `ScheduledSendStatus`).

**Verification posture:** Pure logic gets real TDD. Integration code (engine, endpoints, UI, schema) is type-checked (`npm run lint`) + built (`npx vite build`); live send/cron verification is deferred to the blocked gate (same prerequisites as P2.10/P3.7).

---

## File Structure

- Create: `api/outreach/_lib/personalize.ts` (+ `.test.ts`) — pure `{{token}}` rendering.
- Modify: `prisma/schema.prisma` — add `gmailAccountId` relation to `Sequence`, back-relation on `GmailAccount`.
- Modify: `api/outreach/_lib/send.ts` — `SendInput.enrollmentId?` stamped onto `EmailMessage`.
- Create: `api/outreach/_lib/sequenceEngine.ts` — `enrollContact`, `enrollByEmail`, `tickSequences`.
- Modify: `api/outreach/_lib/sync.ts` — stop ACTIVE enrollments for a contact when a REPLY is recorded.
- Create: `api/outreach/sequences/index.ts` — `GET` list, `POST` create.
- Create: `api/outreach/sequences/[id]/enroll.ts` — `POST` enroll by email.
- Create: `api/outreach/sequences/tick.ts` — `POST` run due sends (admin session OR `Bearer CRON_SECRET`).
- Modify: `vercel.json` — add hourly cron for the tick endpoint.
- Modify: `src/outreach/api.ts` — sequence types + client functions.
- Create: `src/outreach/Sequences.tsx` — list + create + enroll UI.
- Modify: `src/outreach/Shell.tsx` — add `sequences` view + nav tab.

---

### Task 1 (P4.1): Template personalization (TDD)

**Files:**
- Create: `api/outreach/_lib/personalize.ts`
- Test: `api/outreach/_lib/personalize.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { renderTemplate } from './personalize';

describe('renderTemplate', () => {
  it('substitutes known tokens', () => {
    expect(renderTemplate('Hi {{firstName}}!', { firstName: 'Jenni' })).toBe('Hi Jenni!');
  });

  it('replaces unknown or empty tokens with an empty string', () => {
    expect(renderTemplate('Hi {{firstName}} {{lastName}}', { firstName: 'Jenni' })).toBe('Hi Jenni ');
  });

  it('handles repeated tokens and surrounding whitespace in the tag', () => {
    expect(renderTemplate('{{ firstName }}/{{firstName}}', { firstName: 'A' })).toBe('A/A');
  });

  it('leaves text with no tokens untouched', () => {
    expect(renderTemplate('No tokens here', { firstName: 'X' })).toBe('No tokens here');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- personalize`
Expected: FAIL (cannot find module `./personalize`).

- [ ] **Step 3: Write minimal implementation**

```ts
export type TemplateVars = Record<string, string | null | undefined>;

// Replace {{token}} (whitespace-tolerant) with the matching var, or '' if missing.
export function renderTemplate(template: string, vars: TemplateVars): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    const v = vars[key];
    return v == null ? '' : String(v);
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- personalize`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/personalize.ts api/outreach/_lib/personalize.test.ts
git commit -m "feat(outreach): sequence template personalization (TDD)"
```

---

### Task 2 (P4.2): Schema — sequence sending mailbox

**Files:**
- Modify: `prisma/schema.prisma:171-178` (`Sequence`), `prisma/schema.prisma:63-78` (`GmailAccount`)

No migration runs in this phase (DB not yet live; the single migration is deferred to the blocked gate). We only edit the schema and regenerate the client so types are available.

- [ ] **Step 1: Add the relation field to `Sequence`**

Replace the `Sequence` model body so it reads:

```prisma
model Sequence {
  id             String               @id @default(cuid())
  name           String
  isActive       Boolean              @default(true)
  gmailAccountId String
  gmailAccount   GmailAccount         @relation(fields: [gmailAccountId], references: [id])
  createdAt      DateTime             @default(now())
  steps          SequenceStep[]
  enrollments    SequenceEnrollment[]
}
```

- [ ] **Step 2: Add the back-relation to `GmailAccount`**

In the `GmailAccount` model, add this line after `messages        EmailMessage[]`:

```prisma
  sequences       Sequence[]
```

- [ ] **Step 3: Regenerate the Prisma client (offline)**

Run: `npx prisma generate`
Expected: "Generated Prisma Client" success (no DB connection needed).

- [ ] **Step 4: Commit**

```bash
git add prisma/schema.prisma
git commit -m "feat(outreach): add sending mailbox to Sequence schema"
```

---

### Task 3 (P4.3): Stamp enrollmentId on sent messages

**Files:**
- Modify: `api/outreach/_lib/send.ts:12-19` (`SendInput`), `api/outreach/_lib/send.ts:90-106` (`EmailMessage` create)

- [ ] **Step 1: Add `enrollmentId` to `SendInput`**

Replace the `SendInput` type with:

```ts
export type SendInput = {
  accountId: string;
  toEmail: string;
  subject: string;
  html: string;
  gmailThreadId?: string | null; // present for replies
  inReplyToMessageId?: string | null; // RFC Message-ID, optional
  enrollmentId?: string | null; // present for sequence sends
};
```

- [ ] **Step 2: Persist it on the EmailMessage create**

In the `prisma.emailMessage.create({ data: { ... } })` call, add this line right after `toEmail,`:

```ts
      enrollmentId: input.enrollmentId ?? null,
```

- [ ] **Step 3: Verify type-check**

Run: `npm run lint`
Expected: clean (tsc no errors).

- [ ] **Step 4: Commit**

```bash
git add api/outreach/_lib/send.ts
git commit -m "feat(outreach): attribute sent messages to a sequence enrollment"
```

---

### Task 4 (P4.4): Sequence engine

**Files:**
- Create: `api/outreach/_lib/sequenceEngine.ts`

The engine reuses prospect/contact resolution (same shape as `send.ts`/`sync.ts`). `waitDays` is the delay before a step relative to the moment its predecessor was processed (or to enrollment, for the first step). Step `order` is 1-based and assigned at creation. `currentStep` records the order of the most recently sent step.

- [ ] **Step 1: Create the engine**

```ts
import { prisma } from './prisma';
import { domainOf, displayNameParts } from './derive';
import { renderTemplate } from './personalize';
import { sendEmail } from './send';

const TICK_BATCH = 25;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dueAtFromNow(waitDays: number, now: Date): Date {
  return new Date(now.getTime() + Math.max(0, waitDays) * MS_PER_DAY);
}

async function resolveContact(email: string): Promise<string> {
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
  return contact.id;
}

export async function enrollContact(
  sequenceId: string,
  contactId: string,
  now: Date = new Date(),
): Promise<{ enrollmentId: string; status: string }> {
  const sequence = await prisma.sequence.findUnique({
    where: { id: sequenceId },
    include: { steps: { orderBy: { order: 'asc' } } },
  });
  if (!sequence) throw new Error('sequence not found');
  if (sequence.steps.length === 0) throw new Error('sequence has no steps');

  const contact = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contact) throw new Error('contact not found');

  const suppressed = await prisma.suppression.findUnique({ where: { email: contact.email } });
  if (suppressed) throw new Error('recipient is suppressed');

  // Idempotent: one active enrollment per (sequence, contact).
  const existing = await prisma.sequenceEnrollment.findFirst({
    where: { sequenceId, contactId, status: 'ACTIVE' },
  });
  if (existing) return { enrollmentId: existing.id, status: existing.status };

  const enrollment = await prisma.sequenceEnrollment.create({
    data: { sequenceId, contactId, prospectId: contact.prospectId, status: 'ACTIVE', currentStep: 0 },
  });

  const first = sequence.steps[0];
  await prisma.scheduledSend.create({
    data: {
      enrollmentId: enrollment.id,
      stepOrder: first.order,
      dueAt: dueAtFromNow(first.waitDays, now),
      status: 'PENDING',
    },
  });

  return { enrollmentId: enrollment.id, status: enrollment.status };
}

export async function enrollByEmail(
  sequenceId: string,
  email: string,
  now: Date = new Date(),
): Promise<{ enrollmentId: string; status: string }> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('invalid email');
  const contactId = await resolveContact(normalized);
  return enrollContact(sequenceId, contactId, now);
}

export async function tickSequences(
  now: Date = new Date(),
): Promise<{ sent: number; skipped: number; failed: number }> {
  const due = await prisma.scheduledSend.findMany({
    where: { status: 'PENDING', dueAt: { lte: now } },
    orderBy: { dueAt: 'asc' },
    take: TICK_BATCH,
    include: {
      enrollment: {
        include: {
          contact: true,
          sequence: { include: { steps: { orderBy: { order: 'asc' } } } },
        },
      },
    },
  });

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const send of due) {
    const enrollment = send.enrollment;

    if (enrollment.status !== 'ACTIVE') {
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SKIPPED' } });
      skipped += 1;
      continue;
    }

    const suppressed = await prisma.suppression.findUnique({ where: { email: enrollment.contact.email } });
    if (suppressed) {
      await prisma.sequenceEnrollment.update({ where: { id: enrollment.id }, data: { status: 'STOPPED' } });
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SKIPPED' } });
      skipped += 1;
      continue;
    }

    const steps = enrollment.sequence.steps;
    const step = steps.find((s) => s.order === send.stepOrder);
    if (!step) {
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SKIPPED' } });
      skipped += 1;
      continue;
    }

    const vars = {
      firstName: enrollment.contact.firstName ?? '',
      lastName: enrollment.contact.lastName ?? '',
      email: enrollment.contact.email,
    };

    try {
      await sendEmail({
        accountId: enrollment.sequence.gmailAccountId,
        toEmail: enrollment.contact.email,
        subject: renderTemplate(step.subject, vars),
        html: renderTemplate(step.bodyHtml, vars),
        enrollmentId: enrollment.id,
      });
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SENT' } });

      const next = steps.find((s) => s.order > step.order);
      if (next) {
        await prisma.scheduledSend.create({
          data: {
            enrollmentId: enrollment.id,
            stepOrder: next.order,
            dueAt: dueAtFromNow(next.waitDays, now),
            status: 'PENDING',
          },
        });
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { currentStep: step.order },
        });
      } else {
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { currentStep: step.order, status: 'COMPLETED' },
        });
      }
      sent += 1;
    } catch {
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'FAILED' } });
      failed += 1;
    }
  }

  return { sent, skipped, failed };
}
```

- [ ] **Step 2: Verify type-check**

Run: `npm run lint`
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add api/outreach/_lib/sequenceEngine.ts
git commit -m "feat(outreach): sequence enrollment + tick engine"
```

---

### Task 5 (P4.5): Halt enrollments on reply

**Files:**
- Modify: `api/outreach/_lib/sync.ts:59-68`

- [ ] **Step 1: Stop active enrollments when recording a REPLY**

In `persistMessage`, replace the inbound-reply block:

```ts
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
```

with:

```ts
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
```

- [ ] **Step 2: Verify type-check**

Run: `npm run lint`
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add api/outreach/_lib/sync.ts
git commit -m "feat(outreach): stop drip sequences when a prospect replies"
```

---

### Task 6 (P4.6): Sequence endpoints + cron

**Files:**
- Create: `api/outreach/sequences/index.ts`
- Create: `api/outreach/sequences/[id]/enroll.ts`
- Create: `api/outreach/sequences/tick.ts`
- Modify: `vercel.json`

- [ ] **Step 1: List + create endpoint**

Create `api/outreach/sequences/index.ts`:

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { prisma } from '../_lib/prisma';

type StepInput = { waitDays: number; subject: string; bodyHtml: string };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  if (req.method === 'GET') {
    const sequences = await prisma.sequence.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        steps: { orderBy: { order: 'asc' } },
        _count: { select: { enrollments: true } },
      },
    });
    return res.status(200).json({
      sequences: sequences.map((s) => ({
        id: s.id,
        name: s.name,
        isActive: s.isActive,
        gmailAccountId: s.gmailAccountId,
        stepCount: s.steps.length,
        enrollmentCount: s._count.enrollments,
        steps: s.steps.map((st) => ({ order: st.order, waitDays: st.waitDays, subject: st.subject })),
      })),
    });
  }

  if (req.method === 'POST') {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    const gmailAccountId = typeof b.gmailAccountId === 'string' ? b.gmailAccountId : '';
    const rawSteps = Array.isArray(b.steps) ? (b.steps as unknown[]) : [];
    if (!name || !gmailAccountId || rawSteps.length === 0) {
      return res.status(400).json({ error: 'name, gmailAccountId, and at least one step required' });
    }

    const account = await prisma.gmailAccount.findUnique({ where: { id: gmailAccountId } });
    if (!account) return res.status(400).json({ error: 'mailbox not found' });

    const steps: StepInput[] = [];
    for (const raw of rawSteps) {
      const s = (raw ?? {}) as Record<string, unknown>;
      const subject = typeof s.subject === 'string' ? s.subject : '';
      const bodyHtml = typeof s.bodyHtml === 'string' ? s.bodyHtml : '';
      const waitDays = typeof s.waitDays === 'number' && s.waitDays >= 0 ? Math.floor(s.waitDays) : 0;
      if (!subject || !bodyHtml) return res.status(400).json({ error: 'each step needs subject and bodyHtml' });
      steps.push({ waitDays, subject, bodyHtml });
    }

    const sequence = await prisma.sequence.create({
      data: {
        name,
        gmailAccountId,
        steps: {
          create: steps.map((s, i) => ({
            order: i + 1,
            waitDays: s.waitDays,
            subject: s.subject,
            bodyHtml: s.bodyHtml,
          })),
        },
      },
      include: { steps: true },
    });
    return res.status(201).json({ id: sequence.id });
  }

  return res.status(405).json({ error: 'GET or POST only' });
}
```

- [ ] **Step 2: Enroll endpoint**

Create `api/outreach/sequences/[id]/enroll.ts`:

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../../_lib/session';
import { enrollByEmail } from '../../_lib/sequenceEngine';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const sequenceId = typeof req.query.id === 'string' ? req.query.id : '';
  const b = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof b.email === 'string' ? b.email : '';
  if (!sequenceId || !email) return res.status(400).json({ error: 'sequence id and email required' });

  try {
    const result = await enrollByEmail(sequenceId, email);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({ error: (err as Error).message });
  }
}
```

- [ ] **Step 3: Tick endpoint (admin session OR cron secret)**

Create `api/outreach/sequences/tick.ts`:

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { tickSequences } from '../_lib/sequenceEngine';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const cronSecret = process.env.CRON_SECRET;
  const authed =
    !!readAdminId(req.headers.cookie) ||
    (!!cronSecret && req.headers.authorization === `Bearer ${cronSecret}`);
  if (!authed) return res.status(401).json({ error: 'unauthenticated' });

  const result = await tickSequences();
  return res.status(200).json(result);
}
```

- [ ] **Step 4: Add the cron to `vercel.json`**

Add a top-level `"crons"` array (keep the existing `"rewrites"`):

```json
{
  "rewrites": [
    { "source": "/demo-request", "destination": "/demo-request.html" },
    { "source": "/thank-you", "destination": "/thank-you.html" },
    {
      "source": "/((?!api/|assets/).*)",
      "has": [{ "type": "host", "value": "outreach.tryarryve.com" }],
      "destination": "/outreach.html"
    }
  ],
  "crons": [{ "path": "/api/outreach/sequences/tick", "schedule": "0 * * * *" }]
}
```

- [ ] **Step 5: Verify type-check + build**

Run: `npm run lint && npx vite build`
Expected: typecheck clean; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add api/outreach/sequences/index.ts "api/outreach/sequences/[id]/enroll.ts" api/outreach/sequences/tick.ts vercel.json
git commit -m "feat(outreach): sequence list/create/enroll/tick endpoints + hourly cron"
```

---

### Task 7 (P4.7): Client API + Sequences UI + Shell nav

**Files:**
- Modify: `src/outreach/api.ts` (append after `sendEmail`)
- Create: `src/outreach/Sequences.tsx`
- Modify: `src/outreach/Shell.tsx`

- [ ] **Step 1: Add client functions to `api.ts`**

Append:

```ts
export type SequenceStepInput = { waitDays: number; subject: string; bodyHtml: string };

export type SequenceSummary = {
  id: string;
  name: string;
  isActive: boolean;
  gmailAccountId: string;
  stepCount: number;
  enrollmentCount: number;
  steps: { order: number; waitDays: number; subject: string }[];
};

export async function getSequences(): Promise<SequenceSummary[]> {
  const r = await fetch('/api/outreach/sequences');
  if (!r.ok) throw new Error('sequences failed');
  return (await r.json()).sequences as SequenceSummary[];
}

export async function createSequence(input: {
  name: string;
  gmailAccountId: string;
  steps: SequenceStepInput[];
}): Promise<void> {
  const r = await fetch('/api/outreach/sequences', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'create failed');
  }
}

export async function enrollInSequence(sequenceId: string, email: string): Promise<void> {
  const r = await fetch(`/api/outreach/sequences/${encodeURIComponent(sequenceId)}/enroll`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'enroll failed');
  }
}
```

- [ ] **Step 2: Create `src/outreach/Sequences.tsx`**

```tsx
import { useEffect, useState } from 'react';
import {
  getSequences,
  createSequence,
  enrollInSequence,
  getMailboxes,
  type SequenceSummary,
  type SequenceStepInput,
  type Mailbox,
} from './api';

type DraftStep = { waitDays: string; subject: string; bodyHtml: string };

const EMPTY_STEP: DraftStep = { waitDays: '0', subject: '', bodyHtml: '' };

export function Sequences() {
  const [sequences, setSequences] = useState<SequenceSummary[]>([]);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [creating, setCreating] = useState(false);

  function refresh() {
    getSequences().then(setSequences).catch(() => setSequences([]));
  }

  useEffect(refresh, []);
  useEffect(() => {
    getMailboxes().then(setMailboxes).catch(() => setMailboxes([]));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-neutral-900">Sequences</h2>
        <button
          onClick={() => setCreating((v) => !v)}
          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
        >
          {creating ? 'Close' : 'New sequence'}
        </button>
      </div>

      {creating && (
        <SequenceForm
          mailboxes={mailboxes}
          onCreated={() => { setCreating(false); refresh(); }}
        />
      )}

      {sequences.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">No sequences yet. Create one to start a drip.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {sequences.map((s) => (
            <SequenceCard key={s.id} sequence={s} />
          ))}
        </ul>
      )}
    </main>
  );
}

function SequenceCard({ sequence }: { sequence: SequenceSummary }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  async function onEnroll() {
    if (!email.trim()) return;
    setMsg(null);
    try {
      await enrollInSequence(sequence.id, email.trim());
      setEmail('');
      setMsg('Enrolled.');
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <li className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-neutral-900">{sequence.name}</span>
        <span className="text-xs text-neutral-500">
          {sequence.stepCount} steps · {sequence.enrollmentCount} enrolled
        </span>
      </div>
      <ol className="mt-2 space-y-1">
        {sequence.steps.map((st) => (
          <li key={st.order} className="text-xs text-neutral-600">
            Day {st.waitDays}: {st.subject || '(no subject)'}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center gap-2">
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enroll email address"
          className="flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-800"
        />
        <button
          onClick={onEnroll}
          disabled={!email.trim()}
          className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          Enroll
        </button>
      </div>
      {msg && <p className="mt-1 text-xs text-neutral-500">{msg}</p>}
    </li>
  );
}

function SequenceForm({
  mailboxes,
  onCreated,
}: {
  mailboxes: Mailbox[];
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [gmailAccountId, setGmailAccountId] = useState('');
  const [steps, setSteps] = useState<DraftStep[]>([{ ...EMPTY_STEP }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mailboxes[0]) setGmailAccountId((prev) => prev || mailboxes[0].id);
  }, [mailboxes]);

  function updateStep(i: number, patch: Partial<DraftStep>) {
    setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }

  async function onSave() {
    if (!name.trim() || !gmailAccountId) return;
    const payload: SequenceStepInput[] = steps.map((s) => ({
      waitDays: Number(s.waitDays) || 0,
      subject: s.subject,
      bodyHtml: s.bodyHtml,
    }));
    if (payload.some((s) => !s.subject.trim() || !s.bodyHtml.trim())) {
      setError('Each step needs a subject and body.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createSequence({ name: name.trim(), gmailAccountId, steps: payload });
      onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-neutral-200 bg-white p-4">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Sequence name"
        className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
      />
      <div className="flex items-center gap-2 text-xs text-neutral-500">
        <span>Send from</span>
        <select
          value={gmailAccountId}
          onChange={(e) => setGmailAccountId(e.target.value)}
          className="rounded-lg border border-neutral-300 px-2 py-1.5 text-sm text-neutral-800"
        >
          {mailboxes.length === 0 ? (
            <option value="">No mailbox connected</option>
          ) : (
            mailboxes.map((m) => (
              <option key={m.id} value={m.id}>{m.email}</option>
            ))
          )}
        </select>
      </div>

      {steps.map((s, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-neutral-100 bg-neutral-50 p-3">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span>Step {i + 1}</span>
            {steps.length > 1 && (
              <button
                onClick={() => setSteps((prev) => prev.filter((_, idx) => idx !== i))}
                className="text-neutral-400 hover:text-neutral-700"
              >
                Remove
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <span>Wait</span>
            <input
              type="number"
              min={0}
              value={s.waitDays}
              onChange={(e) => updateStep(i, { waitDays: e.target.value })}
              className="w-16 rounded-lg border border-neutral-300 px-2 py-1 text-sm text-neutral-800"
            />
            <span>days, then send</span>
          </div>
          <input
            value={s.subject}
            onChange={(e) => updateStep(i, { subject: e.target.value })}
            placeholder="Subject (use {{firstName}})"
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800"
          />
          <textarea
            value={s.bodyHtml}
            onChange={(e) => updateStep(i, { bodyHtml: e.target.value })}
            rows={4}
            placeholder="Body HTML (use {{firstName}}, {{lastName}})"
            className="w-full rounded-lg border border-neutral-300 p-2 text-sm text-neutral-800"
          />
        </div>
      ))}

      <button
        onClick={() => setSteps((prev) => [...prev, { ...EMPTY_STEP }])}
        className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
      >
        Add step
      </button>

      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-end">
        <button
          onClick={onSave}
          disabled={saving || !name.trim() || !gmailAccountId}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Create sequence'}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Wire `Sequences` into the Shell**

In `src/outreach/Shell.tsx`: add the import, extend the `View` union, add a nav tab, and render the view.

Change the import line:

```tsx
import { Inbox } from './Inbox';
import { Sequences } from './Sequences';
```

Change the `View` type:

```tsx
type View = 'inbox' | 'sequences' | 'mailboxes';
```

Add the tab between the inbox and mailboxes tabs:

```tsx
            {tab('inbox', 'Inbox')}
            {tab('sequences', 'Sequences')}
            {tab('mailboxes', 'Mailboxes')}
```

Replace the final render line:

```tsx
      {view === 'inbox' ? <Inbox /> : view === 'sequences' ? <Sequences /> : <Mailboxes />}
```

- [ ] **Step 4: Verify type-check + build**

Run: `npm run lint && npx vite build`
Expected: typecheck clean; build emits the `outreach` chunk.

- [ ] **Step 5: Commit**

```bash
git add src/outreach/api.ts src/outreach/Sequences.tsx src/outreach/Shell.tsx
git commit -m "feat(outreach): sequences ui (list, create, enroll) + shell nav"
```

---

### Task 8 (P4.8): Phase 4 gate + live verify (offline now, live BLOCKED)

**Files:** none (verification only)

- [ ] **Step 1: Offline gate (runnable now)**

Run: `npm test && npm run lint && npx vite build`
Expected: all tests pass; tsc clean; build emits `dist/outreach.html` + an `outreach-*.js` chunk.

- [ ] **Step 2 (BLOCKED — live): Migrate + seed**

Blocked on Supabase `DATABASE_URL`/`DIRECT_URL`. When available: `npx prisma migrate dev --name init` (single migration for all phases), then connect a mailbox via OAuth.

- [ ] **Step 3 (BLOCKED — live): End-to-end drip**

With `APP_BASE_URL`, `CRON_SECRET`, and a connected mailbox: create a 2-step sequence (Day 0 + Day 0 for fast test), enroll a test address, `POST /api/outreach/sequences/tick`, confirm step 1 sends and step 2 is scheduled; tick again, confirm step 2 sends and enrollment COMPLETES.

- [ ] **Step 4 (BLOCKED — live): Reply halt**

Reply to a drip message from the test address, run sync, confirm the enrollment flips to STOPPED and no further steps send.
