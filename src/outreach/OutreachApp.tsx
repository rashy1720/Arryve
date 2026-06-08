import { useEffect, useState } from 'react';
import { getSession, type SessionUser } from './api';
import { SignIn } from './SignIn';
import { Shell } from './Shell';

export function OutreachApp() {
  const [state, setState] = useState<{ loading: boolean; user: SessionUser | null }>({
    loading: true,
    user: null,
  });

  useEffect(() => {
    getSession().then((user) => setState({ loading: false, user }));
  }, []);

  if (state.loading) {
    return <div className="min-h-screen flex items-center justify-center text-neutral-400">Loading…</div>;
  }
  if (!state.user) return <SignIn />;
  return <Shell user={state.user} onSignOut={() => setState({ loading: false, user: null })} />;
}
