/**
 * Keeps what a page shows up to date without reloading it. It asks the backend for anything newer than
 * the `version` it shows; the answer waits until there is, or comes back empty after a while, and then
 * it asks again. While the tab is hidden it doesn't ask, and after a failure it waits a little longer
 * each time.
 */
import { useEffect, useRef, useState } from 'react';

export type Wait<T> = (seen: string, signal: AbortSignal) => Promise<{ page: T | null }>;

/** The longest pause after failures, in milliseconds. */
const MOST = 30_000;

/**
 * `first` is the page as it was read, `wait` asks for a newer one (null: not yet). Gives the newest
 * page, and a setter for a page that came another way, such as the answer to a sent message.
 */
export function useLive<T extends { version: string }>(first: T | undefined, wait: Wait<T> | null) {
  const [page, setPage] = useState(first);
  // Reading the page again replaces what is shown.
  const [given, setGiven] = useState(first);
  if (first !== given) {
    setGiven(first);
    setPage(first);
  }

  const seen = useRef('');
  const asks = useRef(wait);
  useEffect(() => {
    seen.current = page?.version ?? '';
    asks.current = wait;
  });

  const waiting = page !== undefined && wait !== null;
  useEffect(() => {
    if (!waiting) return;
    const stop = new AbortController();
    let call: AbortController | null = null;
    let wake = () => {};
    const pause = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') wake();
      else call?.abort();
    };
    document.addEventListener('visibilitychange', onVisibility);
    stop.signal.addEventListener('abort', () => {
      call?.abort();
      wake();
    });

    void (async () => {
      let failures = 0;
      while (!stop.signal.aborted) {
        if (document.visibilityState === 'hidden') {
          await pause(MOST);
          continue;
        }
        call = new AbortController();
        try {
          const { page: next } = await asks.current!(seen.current, call.signal);
          failures = 0;
          if (next && !stop.signal.aborted) {
            seen.current = next.version;
            setPage(next);
          }
        } catch {
          if (stop.signal.aborted || call.signal.aborted) continue;
          failures += 1;
          await pause(Math.min(MOST, 1000 * 2 ** failures));
        }
      }
    })();
    return () => {
      stop.abort();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [waiting]);

  const show = (next: T) => {
    seen.current = next.version;
    setPage(next);
  };
  return [page, show] as const;
}
