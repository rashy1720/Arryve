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
