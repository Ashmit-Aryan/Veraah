import { useStore } from '@nanostores/react';
import { authStore } from '@/stores/auth';
import { useHydrated } from './useHydrated';

/** True once stores have loaded and someone is signed in (no redirect, unlike `useAccountUser`). */
export function useAccountUserReady(): boolean {
  const hydrated = useHydrated();
  const { user } = useStore(authStore);
  return hydrated && user !== null;
}
