/**
 * True once persisted stores (bag, last order…) have loaded in this tab. Islands
 * that show an empty state wait for it so the empty message never flashes
 * before saved data arrives.
 */
import { useSyncExternalStore } from 'react';
import { hydrateStores, storesHydrated, subscribeHydrated } from '@/stores/persist';

const subscribe = (listener: () => void) => {
  const unsubscribe = subscribeHydrated(listener);
  hydrateStores(); // idempotent; ToastHost also calls it
  return unsubscribe;
};

export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, storesHydrated, () => false);
}
