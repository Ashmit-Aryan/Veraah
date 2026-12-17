/** Recent searches: max 5, de-duplicated, newest first. */
import { z } from 'zod';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const recentSearchesStore = persistedAtom<string[]>(
  STORAGE_KEYS.recentSearches,
  z.array(z.string()),
  [],
);

export function rememberSearch(query: string): void {
  const term = query.trim();
  if (!term) return;
  const rest = recentSearchesStore.get().filter((q) => q.toLowerCase() !== term.toLowerCase());
  recentSearchesStore.set([term, ...rest].slice(0, 5));
}

export function clearRecentSearches(): void {
  recentSearchesStore.set([]);
}
