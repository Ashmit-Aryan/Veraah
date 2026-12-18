/**
 * Safe localStorage helpers — SSR-guarded, Zod-validated, versioned keys.
 * If storage is unavailable (private mode, quota, SSR) reads return the fallback
 * and writes fall back to an in-memory map for the current tab.
 */

import type { ZodType } from 'zod';

const memory = new Map<string, string>();
const listeners = new Map<string, Set<(value: string | null) => void>>();

function browserStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probe = '__veraah_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

/** True when persistent browser storage is usable. */
export function isStorageAvailable(): boolean {
  return browserStorage() !== null;
}

/** The stored text for a key, or null when missing. */
export function readRaw(key: string): string | null {
  try {
    const storage = browserStorage();
    return storage ? storage.getItem(key) : (memory.get(key) ?? null);
  } catch {
    return memory.get(key) ?? null;
  }
}

/** Read and validate a JSON value. Returns `fallback` when missing, corrupt or invalid. */
export function readJson<T>(key: string, schema: ZodType<T>, fallback: T): T {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : fallback;
  } catch {
    return fallback;
  }
}

/** Serialise and persist a JSON value. Returns false if it could not be persisted. */
export function writeJson(key: string, value: unknown): boolean {
  const serialised = JSON.stringify(value);
  memory.set(key, serialised);
  try {
    const storage = browserStorage();
    if (!storage) return false;
    storage.setItem(key, serialised);
    return true;
  } catch {
    return false;
  }
}

/** Remove a key from persistent storage and the in-memory fallback. */
export function removeKey(key: string): void {
  memory.delete(key);
  try {
    browserStorage()?.removeItem(key);
  } catch {
    // Ignore storage failures; the in-memory copy is already cleared.
  }
}

/**
 * Subscribe to changes for one key: other tabs notify through the `storage`
 * event, and same-tab code can push updates with `notifyKey`.
 * Returns an unsubscribe function.
 */
export function subscribeKey(key: string, callback: (value: string | null) => void): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(callback);

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) callback(event.newValue);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    set?.delete(callback);
    if (set && set.size === 0) listeners.delete(key);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/** Notify same-tab subscribers after a write. Called by writeJson/removeKey consumers. */
export function notifyKey(key: string, value: string | null): void {
  listeners.get(key)?.forEach((callback) => callback(value));
}

/** Storage key catalogue (bump the version suffix to invalidate old demo data). */
export const STORAGE_KEYS = {
  cart: 'veraah:cart:v1',
  wishlist: 'veraah:wishlist:v1',
  lastOrder: 'veraah:last-order:v1',
  recentSearches: 'veraah:recent-searches:v1',
  auth: 'veraah:auth:v1',
  account: 'veraah:account:v1',
  mockDb: 'veraah:mock-db:v1',
  mockDbUnreadable: 'veraah:mock-db:v1:unreadable', // copy of orders a newer schema couldn't read
  admin: 'veraah:admin:v1', // demo admin edits (milestone i); they never reach the shop
  adminGate: 'veraah:admin-gate', // sessionStorage: the demo passphrase was entered in this tab
} as const;

/**
 * Forget every order placed on this device. Checkout subtracts sold units from stock, and the
 * mock keeps all orders forever, so a tester who buys one set often enough sees it sell out.
 * shortcut: demo-only; remove with the mock order service when a backend exists.
 */
export function resetDemoOrders(): void {
  removeKey(STORAGE_KEYS.mockDb);
  removeKey(STORAGE_KEYS.mockDbUnreadable); // the copy of unreadable orders holds orders too
  removeKey(STORAGE_KEYS.lastOrder);
}

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
