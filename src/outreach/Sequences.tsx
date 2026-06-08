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
