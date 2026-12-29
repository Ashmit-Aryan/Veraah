/** The order just placed, for the confirmation page. */
import { orderSchema, type Order } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const lastOrderStore = persistedAtom(STORAGE_KEYS.lastOrder, orderSchema.nullable(), null);

/** The confirmation page shows the order for an hour, so a later visitor on a shared device never sees it. */
const CONFIRMATION_WINDOW_MS = 60 * 60 * 1000;

function ageMs(order: Order, now: number): number {
  return now - Date.parse(order.createdAt);
}

/** The server says when it was placed, so on a phone whose clock is behind it can be in the future. */
export function isRecentOrder(order: Order | null, now: number): order is Order {
  return order !== null && Math.abs(ageMs(order, now)) < CONFIRMATION_WINDOW_MS;
}

/** Milliseconds until the stored order stops being shown (0 if it already has). */
export function msUntilOrderExpires(order: Order, now: number): number {
  return Math.max(0, CONFIRMATION_WINDOW_MS - ageMs(order, now));
}

/** Forget a stored order that is too old to show. Runs on every page load (see ToastHost). */
export function purgeStaleOrder(now = Date.now()): void {
  const order = lastOrderStore.get();
  if (order && !isRecentOrder(order, now)) lastOrderStore.set(null);
}
