import { useEffect, useState } from 'react';
import { getMailboxes, logout, syncMailbox, type Mailbox, type SessionUser } from './api';
import { Inbox } from './Inbox';
import { Sequences } from './Sequences';
import { Dashboard } from './Dashboard';

type View = 'dashboard' | 'inbox' | 'sequences' | 'mailboxes';

function Mailboxes() {
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);

  useEffect(() => {
    getMailboxes().then(setMailboxes).catch(() => setMailboxes([]));
  }, []);

  return (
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
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-emerald-600">{m.status}</span>
                <button
                  onClick={() => syncMailbox(m.id)}
                  className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                >
                  Sync
                </button>
              </div>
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
  );
}

export function Shell({ user, onSignOut }: { user: SessionUser; onSignOut: () => void }) {
  const [view, setView] = useState<View>('dashboard');

  const tab = (v: View, label: string) => (
    <button
      onClick={() => setView(v)}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
        view === v ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-neutral-900">Arryve Outreach</span>
          <nav className="flex items-center gap-1">
            {tab('dashboard', 'Dashboard')}
            {tab('inbox', 'Inbox')}
            {tab('sequences', 'Sequences')}
            {tab('mailboxes', 'Mailboxes')}
          </nav>
        </div>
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

      {view === 'dashboard' ? (
        <Dashboard />
      ) : view === 'inbox' ? (
        <Inbox />
      ) : view === 'sequences' ? (
        <Sequences />
      ) : (
        <Mailboxes />
      )}
    </div>
  );
}
