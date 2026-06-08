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
