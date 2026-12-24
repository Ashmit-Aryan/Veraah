/** Stops the newsletter for whoever has this link. Needs a tap: mail programs open links by themselves. */
import { useState } from 'react';
import { messageOf, unsubscribeNewsletter } from '@/lib/api';
import { ErrorText } from './formKit';
import { useHydrated } from './useHydrated';

export default function Unsubscribe() {
  const hydrated = useHydrated();
  // After "#", so it never reaches a server's log.
  const token = hydrated ? window.location.hash.slice(1) : '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const stop = async () => {
    setBusy(true);
    setError('');
    try {
      setDone((await unsubscribeNewsletter(token)).message);
    } catch (problem) {
      setError(messageOf(problem));
    }
    setBusy(false);
  };

  return (
    <>
      <div role="status">{done && <p className="font-body text-body text-success">{done}</p>}</div>
      {!done &&
        (hydrated && !token ? (
          <p className="font-body text-body text-charcoal-muted">
            Open this page with the link at the end of a newsletter. Or{' '}
            <a className="text-burgundy underline" href="/contact/">
              write to us
            </a>{' '}
            and we take you off the list.
          </p>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !hydrated}
            onClick={() => void stop()}
          >
            Stop the newsletter
          </button>
        ))}
      <ErrorText alert message={error} />
    </>
  );
}
