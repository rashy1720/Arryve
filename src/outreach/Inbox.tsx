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
