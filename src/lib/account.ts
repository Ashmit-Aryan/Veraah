/** Small pure helpers for the account pages. */
import type { Order, ReturnRequestInput } from '@/lib/schemas';

/** Orders placed with this email, newest first. Other people's orders stay out. */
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
  cancel: 'I want to cancel it',
  damaged: 'It arrived damaged',
  'wrong-item': 'I got the wrong item',
  'not-arrived': 'It hasn’t arrived',
};

export const ORDER_STATUS_LABELS: Record<Order['status'], string> = {
  new: 'Placed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

export function paymentText({
  status,
  paymentStatus,
  utr,
}: Pick<Order, 'status' | 'paymentStatus' | 'utr'>): string {
  if (paymentStatus === 'paid') return 'Paid';
  if (paymentStatus === 'refunded') return 'Refunded';
  if (utr) return 'Payment being checked';
  return status === 'cancelled' ? 'Not paid' : 'Payment not confirmed';
}
