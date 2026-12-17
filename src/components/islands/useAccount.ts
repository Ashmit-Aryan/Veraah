/**
 * Shared bits for the account pages: a gate that sends signed-out visitors to the sign-in page
 * (and back afterwards), and the signed-in shopper's orders.
 */
import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { getOrders } from '@/lib/api';
import { ordersForEmail } from '@/lib/account';
import { loginUrlFor } from '@/lib/redirect';
import type { Order } from '@/lib/schemas';
import { authStore, endSession } from '@/stores/auth';
import { useHydrated } from './useHydrated';

let signingOut = false;

/** Sign out and go to the home page (not the sign-in page the gate would otherwise pick). */
export function signOut(): void {
  signingOut = true;
  endSession();
  window.location.assign('/');
}

/** `user` is null until stores load; a signed-out visitor is sent to sign in, then back here. */
export function useAccountUser() {
  const hydrated = useHydrated();
  const { user } = useStore(authStore);
  useEffect(() => {
    if (hydrated && !user && !signingOut) {
      window.location.replace(loginUrlFor(window.location.pathname + window.location.search));
    }
  }, [hydrated, user]);
  return hydrated ? user : null;
}

/** This shopper's orders (null while loading). */
export function useAccountOrders(email: string | undefined): Order[] | null {
  const [orders, setOrders] = useState<Order[] | null>(null);
  useEffect(() => {
    if (!email) return;
    let current = true;
    void getOrders().then((all) => {
      if (current) setOrders(ordersForEmail(all, email));
    });
    return () => {
      current = false;
    };
  }, [email]);
  return orders;
}
