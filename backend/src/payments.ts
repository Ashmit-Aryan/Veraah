/**
 * Taking and returning money.
 *
 * PLACEHOLDER: only a pretend provider exists. A real one (Razorpay, Cashfree, ...) is more than keys:
 * the shopper pays on the provider's own page, so the order is first created unpaid, and becomes paid
 * when the provider's signed message says so. The team must also be able to record a refund made on the
 * provider's own site. That is still to be built; see NEEDED-FROM-YOU.md.
 */
import { randomUUID } from 'node:crypto';
import type { PaymentMethod } from '@/lib/schemas';

export type Prepaid = Exclude<PaymentMethod, 'cod'>;

export interface Payments {
  /**
   * The payment's reference, or null when it was declined. `amount` is in whole rupees.
   * Throws when it isn't known whether the shopper was charged, e.g. after a timeout.
   */
  charge(payment: {
    orderId: string;
    amount: number;
    method: Prepaid;
    detail: string | undefined;
  }): Promise<string | null>;
  refund(paymentId: string, amount: number): Promise<void>;
}

/**
 * shortcut: a gift card can be paid for, but no code is sent or accepted yet, so they are only for
 * trying out with pretend payments. Open them for real payments once codes are built.
 */
export const giftCardsOpen = (payments: Payments | null) => payments === demoPayments;

const DEMO = 'demo_';
/** Paid with pretend money: there is nothing to send back, whichever provider is on now. */
export const isDemoPayment = (paymentId: string) => paymentId.startsWith(DEMO);

/** Pretends every payment works, except a card ending 0002, like the shop's demo checkout. */
export const demoPayments: Payments = {
  charge: async ({ method, detail }) =>
    method === 'card' && detail === '0002' ? null : `${DEMO}${randomUUID()}`,
  refund: async () => {},
};
