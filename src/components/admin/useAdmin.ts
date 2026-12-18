/**
 * Shared admin hooks: the demo gate, and the catalogue and orders with the admin's edits applied.
 * Everything here waits for the browser (dates, stored edits), so screens render nothing
 * date- or storage-dependent while the page is built.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useStore } from '@nanostores/react';
import { getOrders, unitsSold, type AdminDemoOrder } from '@/lib/api';
import {
  adminProducts,
  datedDemoOrder,
  orderView,
  type AdminOrder,
  type AdminProduct,
} from '@/lib/admin';
import type { Order, Product } from '@/lib/schemas';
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

/** Orders placed in this browser's shop (null until read). */
function useShopOrders(): Order[] | null {
  const hydrated = useHydrated();
  const [orders, setOrders] = useState<Order[] | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    let current = true;
    void getOrders().then((found) => {
      if (current) setOrders(found);
    });
    return () => {
      current = false;
    };
  }, [hydrated]);
  return orders;
}

/** Products (drafts first) with edits, prices and stock left; null until loaded. */
export function useAdminProducts(catalogue: Product[]): AdminProduct[] | null {
  const state = useStore(adminStore);
  const shopOrders = useShopOrders();
  return useMemo(
    () => (shopOrders ? adminProducts(catalogue, state, unitsSold(shopOrders)) : null),
    [catalogue, state, shopOrders],
  );
}

/** Demo orders and this browser's orders, newest first, with the admin's changes; null until loaded. */
export function useAdminOrders(demo: AdminDemoOrder[]): AdminOrder[] | null {
  const state = useStore(adminStore);
  const shopOrders = useShopOrders();
  return useMemo(() => {
    if (!shopOrders) return null;
    const now = new Date();
    return [...shopOrders, ...demo.map((order) => datedDemoOrder(order, now))]
      .map((order) => orderView(order, state))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [demo, state, shopOrders]);
}
