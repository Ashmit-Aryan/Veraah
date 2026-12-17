/**
 * The page's query string as React state. The server snapshot is empty so the
 * first client render matches the prerendered HTML; `setQuery` rewrites the URL
 * without adding history entries.
 */
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener('popstate', callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('popstate', callback);
  };
}

export function setQuery(params: URLSearchParams): void {
  const query = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  listeners.forEach((listener) => listener());
}

/** The raw query string ("?a=1"); parse it inside a `useMemo` keyed on this value. */
export function useUrlSearch(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => '',
  );
}
