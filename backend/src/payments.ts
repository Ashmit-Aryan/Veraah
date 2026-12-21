/**
 * Taking and returning money.
 *
 * PLACEHOLDER: only a pretend provider exists. A real one (Razorpay, Cashfree, ...) implements
 * `Payments` with your account's keys; see NEEDED-FROM-YOU.md. Nothing else has to change here,
 * but the shop's checkout then opens the provider's own page, so card numbers never reach us.
 */
import { randomUUID } from 'node:crypto';
import type { PaymentMethod } from '@/lib/schemas';

export type Prepaid = Exclude<PaymentMethod, 'cod'>;

export interface Payments {
  /** The payment's reference, or null when it was declined. `amount` is in whole rupees. */
  charge(payment: {
    orderId: string;
    amount: number;
    method: Prepaid;
    detail: string | undefined;
  }): Promise<string | null>;
  refund(paymentId: string, amount: number): Promise<void>;
}

/** Pretends every payment works, except a card ending 0002, like the shop's demo checkout. */
export const demoPayments: Payments = {
  charge: async ({ method, detail }) =>
    method === 'card' && detail === '0002' ? null : `demo_${randomUUID()}`,
  refund: async () => {},
};
