/** Small pure helpers for the account pages. */
import type { Order } from '@/lib/schemas';

/** Orders placed with this email, newest first. Orders on this device from other emails stay hidden. */
export function ordersForEmail(orders: Order[], email: string): Order[] {
  const wanted = email.trim().toLowerCase();
  return orders
    .filter((order) => order.customer.email.trim().toLowerCase() === wanted)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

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
