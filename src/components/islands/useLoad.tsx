/** Reading from the backend in the browser, for pages about one person: the account and the admin. */
import { useEffect, useState } from 'react';
import { messageOf } from '@/lib/api';

/**
 * `data` is undefined until it arrives. `key` names what is read: a new one reads again, null waits.
 * `reload` reads it again and keeps showing the old data meanwhile.
 */
export function useLoad<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; data?: T; error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (key === null) return;
    let current = true;
    load().then(
      (data) => current && setState({ key, data, error: '' }),
      (error: unknown) => {
        if (!current) return;
        setState((old) => ({
          key,
          data: old?.key === key ? old.data : undefined,
          error: messageOf(error),
        }));
      },
    );
    return () => {
      current = false;
    };
    // `key` stands for `load`, which is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const now = state?.key === key ? state : null;
  return {
    data: now?.data,
    error: now?.error ?? '',
    reload: () => setAttempt((n) => n + 1),
  };
}

export function LoadFailed({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-md border border-error bg-ivory p-lg">
      <p className="font-body text-body text-error">{error}</p>
      <button type="button" onClick={onRetry} className="btn btn-secondary mt-md min-h-[44px]">
        Try again
      </button>
    </div>
  );
}
