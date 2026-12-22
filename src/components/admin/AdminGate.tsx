/**
 * Wraps every admin screen: asks for the admin's email and password, then shows the screen. This only
 * decides what to show. What keeps others out is the backend, which checks every call.
 */
import { useEffect, useId, useState, type ReactNode, type SyntheticEvent } from 'react';
import { adminSignIn, adminSignOut, getMe, messageOf, signedOut } from '@/lib/api';
import { showToast } from '@/stores/ui';
import { ErrorText } from '../islands/formKit';
import { LoadFailed, useLoad } from '../islands/useLoad';

export default function AdminGate({ children }: { children: ReactNode }) {
  const { data: user, error, reload } = useLoad('me', getMe);
  const [opened, setOpened] = useState(false);
  const isAdmin = user?.role === 'admin';
  if (isAdmin && !opened) setOpened(true);

  useEffect(() => {
    signedOut.addEventListener('change', reload);
    return () => signedOut.removeEventListener('change', reload);
  }, [reload]);

  if (user === undefined) {
    return error ? (
      <LoadFailed error={error} onRetry={reload} />
    ) : (
      <p className="font-body text-body text-charcoal-muted">Loading admin…</p>
    );
  }

  const signOut = async () => {
    try {
      await adminSignOut();
      window.location.reload(); // so nothing of the shop's data stays on the screen
    } catch (cause) {
      showToast(messageOf(cause), 'error');
    }
  };
  return (
    <>
      {isAdmin ? (
        <div className="mb-lg flex flex-wrap items-center justify-between gap-sm rounded-sm border border-champagne-gold/60 bg-ivory px-md py-xs font-body text-small text-charcoal-muted">
          <p>
            Signed in as <strong className="font-medium text-burgundy">{user.name}</strong>. What
            you save here shows in the shop.
          </p>
          <button type="button" className="btn btn-text" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      ) : (
        <SignIn onDone={reload} notAdmin={user?.email} />
      )}
      {/* Kept while signed out, so a sign-in that ended doesn't lose what was being typed. */}
      {opened && <div hidden={!isAdmin}>{children}</div>}
    </>
  );
}

function SignIn({ onDone, notAdmin }: { onDone: () => void; notAdmin: string | undefined }) {
  const id = useId();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const user = await adminSignIn({
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      });
      setError(user.role === 'admin' ? '' : 'This account can’t open the admin');
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  const problem = error || (notAdmin ? `${notAdmin} can’t open the admin` : '');

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="flex max-w-[28rem] flex-col gap-md rounded-md border border-blush-mauve bg-ivory p-lg"
    >
      <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">Sign in to the admin</h2>
      <div>
        <label htmlFor={`${id}-email`} className="field-label">
          Email
        </label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="username"
          required
          className="field-input"
          aria-describedby={problem ? `${id}-error` : undefined}
        />
      </div>
      <div>
        <label htmlFor={`${id}-password`} className="field-label">
          Password
        </label>
        <input
          id={`${id}-password`}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="field-input"
          aria-describedby={problem ? `${id}-error` : undefined}
        />
      </div>
      <ErrorText id={`${id}-error`} alert message={problem} />
      <button type="submit" className="btn btn-primary self-start" disabled={busy}>
        Sign in
      </button>
    </form>
  );
}
