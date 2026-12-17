/** The order just placed, read by the confirmation page. Mock data only. */
import { orderSchema, type Order } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const lastOrderStore = persistedAtom(STORAGE_KEYS.lastOrder, orderSchema.nullable(), null);

/** The confirmation page shows the order for an hour, so a later visitor on a shared device never sees it. */
const CONFIRMATION_WINDOW_MS = 60 * 60 * 1000;

export function isRecentOrder(order: Order | null, now: number): order is Order {
  return order !== null && now - Date.parse(order.createdAt) <= CONFIRMATION_WINDOW_MS;
}
