/**
 * Shared admin hooks: the demo gate, and the catalogue and orders with the admin's edits applied.
 * Everything here waits for the browser (dates, stored edits), so screens render nothing
 * date- or storage-dependent while the page is built.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { useStore } from '@nanostores/react';
import type { AdminDemoOrder } from '@/lib/api';
import {
  adminProducts,
  datedDemoOrder,
  orderView,
  type AdminOrder,
  type AdminProduct,
} from '@/lib/admin';
import type { Product } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { adminStore } from '@/stores/admin';
import { useHydrated } from '../islands/useHydrated';

const gateListeners = new Set<() => void>();
let gateOpenFallback = false;
const readGate = (): boolean => {
  try {
    return sessionStorage.getItem(STORAGE_KEYS.adminGate) === 'open';
  } catch {
    return false;
  }
};

export function openGate(): void {
  try {
    sessionStorage.setItem(STORAGE_KEYS.adminGate, 'open');
  } catch {
    // Private mode without storage: the gate opens for this page view only.
  }
  gateOpenFallback = true;
  gateListeners.forEach((listener) => listener());
}

/** null while the page is built, then whether the demo passphrase was entered in this tab. */
export function useGateOpen(): boolean | null {
  return useSyncExternalStore(
    (listener) => {
      gateListeners.add(listener);
      return () => gateListeners.delete(listener);
    },
    () => gateOpenFallback || readGate(),
    () => null,
  );
}

/** Products (drafts first) with edits, prices and stock left; null until loaded. */
export function useAdminProducts(catalogue: Product[]): AdminProduct[] | null {
  const state = useStore(adminStore);
  const hydrated = useHydrated();
  return useMemo(
    () => (hydrated ? adminProducts(catalogue, state, new Map()) : null),
    [catalogue, state, hydrated],
  );
}

/** Demo orders, newest first, with the admin's changes; null until loaded. */
export function useAdminOrders(demo: AdminDemoOrder[]): AdminOrder[] | null {
  const state = useStore(adminStore);
  const hydrated = useHydrated();
  return useMemo(() => {
    if (!hydrated) return null;
    const now = new Date();
    return demo
      .map((order) => datedDemoOrder(order, now))
      .map((order) => orderView(order, state))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [demo, state, hydrated]);
}
