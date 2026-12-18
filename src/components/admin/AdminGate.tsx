/**
 * Wraps every admin screen: a loading line while the page is built, the demo passphrase form
 * until it is entered in this tab, then the screen.
 */
import { useId, useState, type SyntheticEvent, type ReactNode } from 'react';
import { DEMO_PASSPHRASE } from '@/lib/admin';
import { ErrorText } from '../islands/formKit';
import { openGate, useGateOpen } from './useAdmin';

export default function AdminGate({ children }: { children: () => ReactNode }) {
  const open = useGateOpen();
  const id = useId();
  const [error, setError] = useState('');

  if (open === null) {
    return <p className="font-body text-body text-charcoal-muted">Loading admin…</p>;
  }
  if (open) return <>{children()}</>;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('passphrase');
    if (String(value ?? '').trim() === DEMO_PASSPHRASE) openGate();
    else setError('That is not the demo passphrase');
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="max-w-[28rem] rounded-md border border-blush-mauve bg-ivory p-lg"
    >
      <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">Open the demo admin</h2>
      <p className="mt-sm font-body text-small text-charcoal-muted">
        This gate is not secure: the passphrase is{' '}
        <strong className="font-medium text-charcoal">{DEMO_PASSPHRASE}</strong>. Real sign-in comes
        with the store&rsquo;s backend.
      </p>
      <label htmlFor={id} className="field-label mt-md">
        Passphrase
      </label>
      <input
        id={id}
        name="passphrase"
        type="password"
        autoComplete="off"
        className="field-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <ErrorText id={`${id}-error`} message={error} />
      <button type="submit" className="btn btn-primary mt-md">
        Open admin
      </button>
    </form>
  );
}
