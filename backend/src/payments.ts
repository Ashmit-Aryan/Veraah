/**
 * Taking and returning money.
 *
 * By hand: the shopper pays the owner's own UPI ID, and the owner says whether the money came (upi.ts).
 * PLACEHOLDER: the only provider is a pretend one. A real one (Razorpay, Cashfree, ...) is more than keys:
 * the shopper pays on the provider's own page, so the order is first created unpaid, and becomes paid
 * when the provider's signed message says so. That is still to be built; see PLACEHOLDERS.md.
 */
import { randomUUID } from 'node:crypto';
import { PAYMENT_METHODS, type PaymentMethod } from '@/lib/schemas';

interface Provider {
  /**
   * The payment's reference, or null when it was declined. `amount` is in whole rupees.
   * Throws when it isn't known whether the shopper was charged, e.g. after a timeout.
   */
  charge(payment: {
    orderId: string;
    amount: number;
    method: PaymentMethod;
    detail: string | undefined;
  }): Promise<string | null>;
  refund(paymentId: string, amount: number): Promise<void>;
}
interface ByHand {
  upi: { id: string; name: string };
}
export type Payments = Provider | ByHand;

export const methodsOf = (payments: Payments | null): readonly PaymentMethod[] =>
  !payments ? [] : 'upi' in payments ? ['upi'] : PAYMENT_METHODS;

/**
 * shortcut: a gift card can be paid for, but no code is sent or accepted yet, so they are only for
 * trying out with pretend payments. Open them for real payments once codes are built.
 */
export const giftCardsOpen = (payments: Payments | null) => payments === demoPayments;

const DEMO = 'demo_';
/** Paid with pretend money: there is nothing to send back, whichever provider is on now. */
export const isDemoPayment = (paymentId: string) => paymentId.startsWith(DEMO);

const BY_HAND = 'utr_';
/** The reference of a payment the owner has seen in the bank. */
export const paymentIdOf = (utr: string) => `${BY_HAND}${utr}`;
/** No provider can send the money back: it was never real, or the owner does it from the UPI app. */
export const isRefundedByHand = (paymentId: string) =>
  isDemoPayment(paymentId) || paymentId.startsWith(BY_HAND);

/** Pretends every payment works, except a card ending 0002, like the shop's demo checkout. */
export const demoPayments: Provider = {
  charge: async ({ method, detail }) =>
    method === 'card' && detail === '0002' ? null : `${DEMO}${randomUUID()}`,
  refund: async () => {},
};
