/**
 * Safe localStorage helpers — SSR-guarded, Zod-validated, versioned keys.
 * If storage is unavailable (private mode, quota, SSR) reads return the fallback
 * and writes fall back to an in-memory map for the current tab.
 */

import type { ZodType } from 'zod';

const memory = new Map<string, string>();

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

/** Calls back when another tab changes this key. */
export function subscribeKey(key: string, callback: (value: string | null) => void): void {
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) callback(event.newValue);
  });
}

/** Storage key catalogue (a new version suffix forgets what browsers have saved). */
export const STORAGE_KEYS = {
  cart: 'veraah:cart:v1',
  wishlist: 'veraah:wishlist:v1',
  lastOrder: 'veraah:last-order:v1',
  recentSearches: 'veraah:recent-searches:v1',
} as const;

/** What the demo kept in the browser before there was a backend: orders, names and addresses. */
const DEMO_KEYS = [
  'veraah:mock-db:v1',
  'veraah:mock-db:v1:unreadable',
  'veraah:auth:v1',
  'veraah:account:v1',
  'veraah:admin:v1',
];
export const forgetDemoData = () => DEMO_KEYS.forEach(removeKey);
