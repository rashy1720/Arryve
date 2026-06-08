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
