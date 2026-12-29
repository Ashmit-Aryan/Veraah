/** Placing and finding orders. The backend decides every amount and keeps the stock. */
import { z } from 'zod';
import {
  accountCustomOrderSchema,
  accountOrderSchema,
  orderSchema,
  payPageSchema,
  trackedOrderSchema,
  type AccountCustomOrder,
  type AccountOrder,
  type CheckoutInput,
  type Order,
  type TrackedOrder,
  type TrackOrderInput,
} from '@/lib/schemas';
import { request, requestOrNull } from './http';

const billSchema = z.object({ order: orderSchema, signature: z.string().nullable() });

/**
 * `expectedTotal` is the total the shopper was shown: if the real one differs, nothing is bought.
 * `key` (see src/lib/order-key.ts) is the same for every try, so a retry never buys twice.
 * A refusal is an ApiError whose `code` says what to do (backend/API.md, "Placing an order").
 */
export const createOrder = (
  input: CheckoutInput,
  expectedTotal: number,
  key: string,
): Promise<Order> =>
  request('orders', orderSchema, {
    method: 'POST',
    body: { ...input, expectedTotal },
    headers: { 'Idempotency-Key': key },
  });

/** The orders of the signed-in shopper and of their email address, newest first. */
export const getMyOrders = (): Promise<AccountOrder[]> =>
  request('account/orders', z.array(accountOrderSchema));
/** Their custom order requests, newest first. */
export const getMyCustomOrders = (): Promise<AccountCustomOrder[]> =>
  request('account/custom-orders', z.array(accountCustomOrderSchema));

/** How far an order is; null when no order has that number and email. */
export const trackOrder = (input: TrackOrderInput): Promise<TrackedOrder | null> =>
  requestOrNull('orders/track', trackedOrderSchema, { method: 'POST', body: input });

/** Where and how to pay for an order by hand. `token` is the order's `billToken`. */
export const getPayPage = (token: string) =>
  request('pay', payPageSchema, { method: 'POST', body: { token } });
export const sendUtr = (token: string, utr: string) =>
  request('pay/utr', payPageSchema, { method: 'POST', body: { token, utr } });

/** The order behind a bill's private link, and the owner's signature if there is one. */
export const getBill = (token: string) =>
  request('bill', billSchema, { method: 'POST', body: { token } });
