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
                  <span>{formatRelativeTime(m.receivedAt ?? m.sentAt ?? m.createdAt)}</span>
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
