# Arryve Outreach — Phase 5: Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the Arryve team a stats dashboard — a separate surface from the inbox — showing how outreach is performing: emails sent, open rate, reply rate, click rate, who opened, who replied, and per-sequence performance.

**Architecture:** A pure aggregation module (`stats.ts`) computes per-message outcome and a funnel (counts + rates) from event lists — fully unit-tested. A `dashboard/stats` endpoint runs the Prisma queries, feeds rows through the pure module, and returns funnel totals + recent activity + per-sequence rollups. A new `Dashboard` surface renders stat cards, a recent-activity table, and a sequence table; it becomes the default landing view in the Shell.

**Tech Stack:** Vite/React 19/Tailwind 4 SPA, Vercel serverless (`@vercel/node`), Prisma 6.19.2 + Postgres. All models already exist; no schema change.

**Verification posture:** Pure logic (`stats.ts`) gets real TDD. The endpoint + UI are type-checked (`npm run lint`) + built (`npx vite build`); live data verification is deferred to the blocked gate (same prerequisites as P3.7/P4.8).

---

## File Structure

- Create: `api/outreach/_lib/stats.ts` (+ `.test.ts`) — pure `messageOutcome` + `summarizeFunnel`.
- Create: `api/outreach/dashboard/stats.ts` — session-guarded GET returning funnel + recent + sequences.
- Modify: `src/outreach/api.ts` — dashboard types + `getDashboard()`.
- Create: `src/outreach/Dashboard.tsx` — stat cards + recent activity + sequence performance.
- Modify: `src/outreach/Shell.tsx` — add `dashboard` view, make it the default landing tab.

---

### Task 1 (P5.1): Stats aggregation (TDD)

**Files:**
- Create: `api/outreach/_lib/stats.ts`
- Test: `api/outreach/_lib/stats.test.ts`

`messageOutcome` collapses one OUTBOUND message's events to a single status with precedence replied > clicked > opened > delivered. `summarizeFunnel` counts, across messages, how many were opened (have an OPEN event), clicked (CLICK), replied (REPLY), and derives integer-percent rates over `sent`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { messageOutcome, summarizeFunnel } from './stats';

describe('messageOutcome', () => {
  it('ranks reply over click over open over delivered', () => {
    expect(messageOutcome([{ type: 'REPLY' }, { type: 'OPEN' }])).toBe('replied');
    expect(messageOutcome([{ type: 'CLICK' }, { type: 'OPEN' }])).toBe('clicked');
    expect(messageOutcome([{ type: 'OPEN' }])).toBe('opened');
    expect(messageOutcome([{ type: 'DELIVERED' }])).toBe('delivered');
    expect(messageOutcome([])).toBe('delivered');
  });
});

describe('summarizeFunnel', () => {
  it('returns zeroes for no messages', () => {
    expect(summarizeFunnel([])).toEqual({
      sent: 0, opened: 0, clicked: 0, replied: 0, openRate: 0, clickRate: 0, replyRate: 0,
    });
  });

  it('counts distinct engaged messages and computes integer-percent rates', () => {
    const funnel = summarizeFunnel([
      { events: [{ type: 'DELIVERED' }, { type: 'OPEN' }] },
      { events: [{ type: 'DELIVERED' }, { type: 'OPEN' }, { type: 'CLICK' }] },
      { events: [{ type: 'DELIVERED' }, { type: 'OPEN' }, { type: 'REPLY' }] },
      { events: [{ type: 'DELIVERED' }] },
    ]);
    expect(funnel).toEqual({
      sent: 4, opened: 3, clicked: 1, replied: 1, openRate: 75, clickRate: 25, replyRate: 25,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- stats`
Expected: FAIL (cannot find module `./stats`).

- [ ] **Step 3: Write minimal implementation**

```ts
export type Outcome = 'replied' | 'clicked' | 'opened' | 'delivered';

export function messageOutcome(events: { type: string }[]): Outcome {
  if (events.some((e) => e.type === 'REPLY')) return 'replied';
  if (events.some((e) => e.type === 'CLICK')) return 'clicked';
  if (events.some((e) => e.type === 'OPEN')) return 'opened';
  return 'delivered';
}

export type Funnel = {
  sent: number;
  opened: number;
  clicked: number;
  replied: number;
  openRate: number;
  clickRate: number;
  replyRate: number;
};

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

export function summarizeFunnel(messages: { events: { type: string }[] }[]): Funnel {
  const sent = messages.length;
  let opened = 0;
  let clicked = 0;
  let replied = 0;
  for (const m of messages) {
    if (m.events.some((e) => e.type === 'OPEN')) opened += 1;
    if (m.events.some((e) => e.type === 'CLICK')) clicked += 1;
    if (m.events.some((e) => e.type === 'REPLY')) replied += 1;
  }
  return {
    sent,
    opened,
    clicked,
    replied,
    openRate: pct(opened, sent),
    clickRate: pct(clicked, sent),
    replyRate: pct(replied, sent),
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- stats`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/outreach/_lib/stats.ts api/outreach/_lib/stats.test.ts
git commit -m "feat(outreach): dashboard stats aggregation (TDD)"
```

---

### Task 2 (P5.2): Dashboard stats endpoint

**Files:**
- Create: `api/outreach/dashboard/stats.ts`

- [ ] **Step 1: Create the endpoint**

```ts
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readAdminId } from '../_lib/session';
import { prisma } from '../_lib/prisma';
import { messageOutcome, summarizeFunnel } from '../_lib/stats';

const RECENT_LIMIT = 25;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const adminId = readAdminId(req.headers.cookie);
  if (!adminId) return res.status(401).json({ error: 'unauthenticated' });

  const outbound = await prisma.emailMessage.findMany({
    where: { direction: 'OUTBOUND' },
    orderBy: { sentAt: 'desc' },
    select: {
      id: true,
      subject: true,
      toEmail: true,
      sentAt: true,
      events: { select: { type: true } },
      contact: { select: { firstName: true, lastName: true } },
    },
  });

  const funnel = summarizeFunnel(outbound.map((m) => ({ events: m.events })));

  const recent = outbound.slice(0, RECENT_LIMIT).map((m) => ({
    id: m.id,
    toEmail: m.toEmail,
    name: [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' ') || null,
    subject: m.subject,
    sentAt: m.sentAt ? m.sentAt.toISOString() : null,
    outcome: messageOutcome(m.events),
  }));

  const unsubscribed = await prisma.suppression.count({ where: { reason: 'UNSUBSCRIBED' } });

  const sequenceRows = await prisma.sequence.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      _count: { select: { enrollments: true } },
      enrollments: { select: { messages: { select: { events: { select: { type: true } } } } } },
    },
  });

  const sequences = sequenceRows.map((s) => {
    const messages = s.enrollments.flatMap((e) => e.messages);
    const f = summarizeFunnel(messages.map((m) => ({ events: m.events })));
    return {
      id: s.id,
      name: s.name,
      enrolled: s._count.enrollments,
      sent: f.sent,
      replied: f.replied,
      replyRate: f.replyRate,
    };
  });

  return res.status(200).json({ funnel, unsubscribed, recent, sequences });
}
```

- [ ] **Step 2: Verify type-check**

Run: `npm run lint`
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add api/outreach/dashboard/stats.ts
git commit -m "feat(outreach): dashboard stats endpoint"
```

---

### Task 3 (P5.3): Client API + Dashboard UI

**Files:**
- Modify: `src/outreach/api.ts` (append after `enrollInSequence`)
- Create: `src/outreach/Dashboard.tsx`

- [ ] **Step 1: Add client types + fetch to `api.ts`**

```ts
export type DashboardFunnel = {
  sent: number;
  opened: number;
  clicked: number;
  replied: number;
  openRate: number;
  clickRate: number;
  replyRate: number;
};

export type DashboardActivity = {
  id: string;
  toEmail: string;
  name: string | null;
  subject: string;
  sentAt: string | null;
  outcome: 'replied' | 'clicked' | 'opened' | 'delivered';
};

export type DashboardSequence = {
  id: string;
  name: string;
  enrolled: number;
  sent: number;
  replied: number;
  replyRate: number;
};

export type Dashboard = {
  funnel: DashboardFunnel;
  unsubscribed: number;
  recent: DashboardActivity[];
  sequences: DashboardSequence[];
};

export async function getDashboard(): Promise<Dashboard> {
  const r = await fetch('/api/outreach/dashboard/stats');
  if (!r.ok) throw new Error('dashboard failed');
  return (await r.json()) as Dashboard;
}
```

- [ ] **Step 2: Create `src/outreach/Dashboard.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { getDashboard, type Dashboard as DashboardData, type DashboardActivity } from './api';
import { formatRelativeTime } from './format';

const OUTCOME_LABEL: Record<DashboardActivity['outcome'], { label: string; cls: string }> = {
  replied: { label: 'Replied', cls: 'text-emerald-600' },
  clicked: { label: 'Clicked', cls: 'text-sky-600' },
  opened: { label: 'Opened', cls: 'text-amber-600' },
  delivered: { label: 'Sent', cls: 'text-neutral-400' },
};

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-neutral-900">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-neutral-500">{sub}</div>}
    </div>
  );
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDashboard().then(setData).catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <main className="mx-auto max-w-5xl px-6 py-10"><p className="text-sm text-red-600">{error}</p></main>;
  if (!data) return <main className="mx-auto max-w-5xl px-6 py-10"><p className="text-sm text-neutral-400">Loading…</p></main>;

  const f = data.funnel;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
      <section>
        <h2 className="text-lg font-semibold text-neutral-900">Overview</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard label="Sent" value={String(f.sent)} />
          <StatCard label="Open rate" value={`${f.openRate}%`} sub={`${f.opened} opened`} />
          <StatCard label="Reply rate" value={`${f.replyRate}%`} sub={`${f.replied} replied`} />
          <StatCard label="Click rate" value={`${f.clickRate}%`} sub={`${f.clicked} clicked`} />
        </div>
        <p className="mt-2 text-xs text-neutral-400">{data.unsubscribed} unsubscribed</p>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-neutral-900">Recent activity</h3>
        {data.recent.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No emails sent yet.</p>
        ) : (
          <div className="mt-3 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Recipient</th>
                  <th className="px-4 py-2 font-medium">Subject</th>
                  <th className="px-4 py-2 font-medium">Sent</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r) => {
                  const o = OUTCOME_LABEL[r.outcome];
                  return (
                    <tr key={r.id} className="border-t border-neutral-100">
                      <td className="px-4 py-2 text-neutral-800">{r.name || r.toEmail}</td>
                      <td className="px-4 py-2 text-neutral-600">{r.subject || '(no subject)'}</td>
                      <td className="px-4 py-2 text-neutral-500">{r.sentAt ? formatRelativeTime(r.sentAt) : '—'}</td>
                      <td className={`px-4 py-2 font-medium ${o.cls}`}>{o.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h3 className="text-sm font-semibold text-neutral-900">Sequence performance</h3>
        {data.sequences.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No sequences yet.</p>
        ) : (
          <div className="mt-3 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Sequence</th>
                  <th className="px-4 py-2 font-medium">Enrolled</th>
                  <th className="px-4 py-2 font-medium">Sent</th>
                  <th className="px-4 py-2 font-medium">Replies</th>
                  <th className="px-4 py-2 font-medium">Reply rate</th>
                </tr>
              </thead>
              <tbody>
                {data.sequences.map((s) => (
                  <tr key={s.id} className="border-t border-neutral-100">
                    <td className="px-4 py-2 text-neutral-800">{s.name}</td>
                    <td className="px-4 py-2 text-neutral-600">{s.enrolled}</td>
                    <td className="px-4 py-2 text-neutral-600">{s.sent}</td>
                    <td className="px-4 py-2 text-neutral-600">{s.replied}</td>
                    <td className="px-4 py-2 text-neutral-600">{s.replyRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
```

- [ ] **Step 3: Verify type-check + build**

Run: `npm run lint && npx vite build`
Expected: clean; build emits the outreach chunk.

- [ ] **Step 4: Commit**

```bash
git add src/outreach/api.ts src/outreach/Dashboard.tsx
git commit -m "feat(outreach): dashboard ui (funnel, recent activity, sequence perf)"
```

---

### Task 4 (P5.4): Shell — dashboard tab as default landing

**Files:**
- Modify: `src/outreach/Shell.tsx`

- [ ] **Step 1: Import and wire the dashboard as the default view**

Add the import alongside the others:

```tsx
import { Dashboard } from './Dashboard';
```

Change the `View` type to include dashboard and make it first:

```tsx
type View = 'dashboard' | 'inbox' | 'sequences' | 'mailboxes';
```

Change the initial state to land on the dashboard:

```tsx
  const [view, setView] = useState<View>('dashboard');
```

Add the tab as the first nav item:

```tsx
            {tab('dashboard', 'Dashboard')}
            {tab('inbox', 'Inbox')}
            {tab('sequences', 'Sequences')}
            {tab('mailboxes', 'Mailboxes')}
```

Replace the render expression:

```tsx
      {view === 'dashboard' ? (
        <Dashboard />
      ) : view === 'inbox' ? (
        <Inbox />
      ) : view === 'sequences' ? (
        <Sequences />
      ) : (
        <Mailboxes />
      )}
```

- [ ] **Step 2: Verify type-check + build**

Run: `npm run lint && npx vite build`
Expected: clean; build emits `dist/outreach.html` + an `outreach-*.js` chunk.

- [ ] **Step 3: Commit**

```bash
git add src/outreach/Shell.tsx
git commit -m "feat(outreach): make dashboard the default outreach landing view"
```

---

### Task 5 (P5.5): Phase 5 gate + live verify (offline now, live BLOCKED)

**Files:** none (verification only)

- [ ] **Step 1: Offline gate (runnable now)**

Run: `npm test && npm run lint && npx vite build`
Expected: all tests pass; tsc clean; build emits `dist/outreach.html` + an `outreach-*.js` chunk.

- [ ] **Step 2 (BLOCKED — live): Real-data smoke**

Blocked on the live prerequisites (Supabase, OAuth, secrets, DNS, connected mailbox). When available: sign in, send a couple of tracked emails, open one, reply to one, run a sequence tick, then load the dashboard and confirm Sent/Open rate/Reply rate and the recent-activity statuses match reality.
