/** Small pure helpers for the account pages. */
import type { Order, ReturnRequestInput } from '@/lib/schemas';

/** Orders placed with this email, newest first. Orders on this device from other emails stay hidden. */
export function ordersForEmail(orders: Order[], email: string): Order[] {
  const wanted = email.trim().toLowerCase();
  return orders
    .filter((order) => order.customer.email.trim().toLowerCase() === wanted)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** The order with this number, only if it was placed with this email (the number alone is not enough). */
export function findOrder(orders: Order[], orderNumber: string, email: string): Order | null {
  const id = orderNumber.trim().toUpperCase().replace(/^#/, '');
  return ordersForEmail(orders, email).find((order) => order.id === id) ?? null;
}

export const RETURN_REASON_LABELS: Record<ReturnRequestInput['reason'], string> = {
  'wrong-size': 'Wrong size',
  damaged: 'Arrived damaged',
  'not-as-described': 'Not as described',
  'changed-mind': 'Changed my mind',
};

export const RETURN_RESOLUTION_LABELS: Record<ReturnRequestInput['resolution'], string> = {
  'size-exchange': 'Exchange for another size',
  refund: 'Refund',
};

export const ORDER_STATUS_LABELS: Record<Order['status'], string> = {
  new: 'Placed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

/** "Ananya" from "ananya.mehta@example.com": a friendly name when none was given. */
export function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const word = local.split(/[._+-]/)[0] ?? '';
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : 'Friend';
}
