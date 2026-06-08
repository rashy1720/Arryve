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
  bodyHtml: string | null;
  bodyText: string | null;
  sentAt: string | null;
  receivedAt: string | null;
  createdAt: string;
  contact: { id: string; email: string; firstName: string | null; lastName: string | null } | null;
  events: { type: string; occurredAt: string }[];
};

export type ThreadFilter = { status?: ThreadStatus; mailboxId?: string; contactId?: string };

export async function getThreads(filter: ThreadFilter = {}): Promise<ThreadSummary[]> {
  const params = new URLSearchParams();
  if (filter.status) params.set('status', filter.status);
  if (filter.mailboxId) params.set('mailboxId', filter.mailboxId);
  if (filter.contactId) params.set('contactId', filter.contactId);
  const qs = params.toString();
  const r = await fetch(`/api/outreach/threads${qs ? `?${qs}` : ''}`);
  if (!r.ok) throw new Error('threads failed');
  return (await r.json()).threads as ThreadSummary[];
}

export async function getThread(
  gmailThreadId: string,
): Promise<{ gmailThreadId: string; messages: ThreadMessage[] }> {
  const r = await fetch(`/api/outreach/threads/${encodeURIComponent(gmailThreadId)}`);
  if (!r.ok) throw new Error('thread failed');
  return (await r.json()) as { gmailThreadId: string; messages: ThreadMessage[] };
}

export async function syncMailbox(accountId?: string): Promise<void> {
  const r = await fetch('/api/outreach/gmail/sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(accountId ? { accountId } : {}),
  });
  if (!r.ok) throw new Error('sync failed');
}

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
