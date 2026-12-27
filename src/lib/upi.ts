/** Paying the owner's UPI ID by hand. */
import type { PayPage } from '@/lib/schemas';

/**
 * Opens a UPI app with the amount filled in; the QR code holds the same. The order number shows up next
 * to the payment in the bank app. Apps want %20 for a space, so not URLSearchParams, and a plain "@".
 */
export const upiLink = (
  { id, name }: NonNullable<PayPage['upi']>,
  order: Pick<PayPage, 'id' | 'total'>,
) =>
  `upi://pay?pa=${id}&pn=${encodeURIComponent(name)}&am=${order.total.toFixed(2)}&cu=INR&tn=${order.id}`;
