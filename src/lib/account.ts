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

/** Cash is due at the door; anything else unpaid is a payment the provider hasn't confirmed. */
export function paymentText({
  status,
  paymentStatus,
  paymentLabel,
}: Pick<Order, 'status' | 'paymentStatus' | 'paymentLabel'>): string {
  if (paymentStatus === 'paid') return 'Paid';
  if (paymentStatus === 'refunded') return 'Refunded';
  if (status === 'cancelled') return 'Not paid';
  return /^cash/i.test(paymentLabel) ? 'Payment due on delivery' : 'Payment not confirmed';
}
