export function SignIn() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-neutral-900">Arryve Outreach</h1>
        <p className="mt-2 text-sm text-neutral-500">
          Team-only. Sign in with your tryarryve.com Google account.
        </p>
        <a
          href="/api/outreach/auth/google/start"
          className="mt-6 flex h-11 items-center justify-center rounded-xl bg-neutral-900 px-4 font-medium text-white transition hover:bg-neutral-700"
        >
          Sign in with Google
        </a>
      </div>
    </div>
  );
}
