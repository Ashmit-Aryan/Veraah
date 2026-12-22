/**
 * Persisted nanostores helper.
 *
 * SSR and first client render always start from the safe `initial` value so
 * markup matches the prerendered HTML. `hydrateStores()` (called once from
 * `ToastHost` after mount) loads and validates persisted values from
 * localStorage; every later mutation is written back and synced across tabs.
 *
 * Two ordering pitfalls are handled explicitly:
 * - Nanostores invokes subscribers immediately on registration, so the first
 *   callback is skipped (it is not a mutation).
 * - A store module imported by a late island chunk may evaluate after
 *   `hydrateStores()` already ran; it hydrates itself on creation.
 */
import { atom, type WritableAtom } from 'nanostores';
import type { ZodType } from 'zod';
import { forgetDemoData, readJson, subscribeKey, writeJson } from '@/lib/storage';

type Hydrator = () => void;
const hydrators: Hydrator[] = [];
let hydrated = false;
const hydrationListeners = new Set<() => void>();

export function persistedAtom<T>(key: string, schema: ZodType<T>, initial: T): WritableAtom<T> {
  const store = atom<T>(initial);
  let writing = false;

  const hydrate: Hydrator = () => {
    const value = readJson(key, schema, initial);
    writing = true;
    store.set(value);
    writing = false;
  };

  if (typeof window !== 'undefined') {
    let subscribed = false;
    store.subscribe((value) => {
      if (!subscribed) {
        subscribed = true;
        return;
      }
      if (!hydrated || writing) return;
      writeJson(key, value);
    });

    subscribeKey(key, (raw) => {
      if (!hydrated) return;
      if (raw === null) {
        writing = true;
        store.set(initial);
        writing = false;
        return;
      }
      try {
        const result = schema.safeParse(JSON.parse(raw));
        if (!result.success) return;
        writing = true;
        store.set(result.data);
        writing = false;
      } catch {
        // Ignore corrupt cross-tab payloads; the next valid write replaces them.
      }
    });
  }

  if (hydrated) {
    hydrate();
  } else {
    hydrators.push(hydrate);
  }

  return store;
}

/** Load persisted values into every registered store. Safe to call repeatedly. */
export function hydrateStores(): void {
  if (typeof window === 'undefined' || hydrated) return;
  hydrated = true;
  forgetDemoData();
  for (const hydrate of hydrators) hydrate();
  hydrationListeners.forEach((listener) => listener());
}

/** Notify when persisted values finish loading (for `useHydrated`). */
export function subscribeHydrated(listener: () => void): () => void {
  hydrationListeners.add(listener);
  return () => hydrationListeners.delete(listener);
}

/** True once persisted values have been loaded in this tab. */
export function storesHydrated(): boolean {
  return hydrated;
}
