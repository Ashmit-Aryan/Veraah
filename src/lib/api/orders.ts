/**
 * Mock order service. Orders persist in the `mock-db` localStorage key. Totals
 * are recomputed here from the items (never trusted from the form), so the
 * confirmation always matches the pricing rules.
 *
 * Demo payment: a card ending 0002 is declined so the failure/retry flow can be
 * tried. Only the last four digits ever reach this service.
 */
import { z } from 'zod';
import { calculateTotals, deliveryWindowLabel } from '@/lib/pricing';
import { checkoutInputSchema, orderSchema, type CheckoutInput, type Order } from '@/lib/schemas';
import { STORAGE_KEYS, readJson, writeJson } from '@/lib/storage';

const mockDbSchema = z.object({ orders: z.array(orderSchema) });
const emptyDb: z.infer<typeof mockDbSchema> = { orders: [] };

/** VRH-2048 is the demo fixture (milestone h), so new orders start after it. */
const FIRST_ORDER_NUMBER = 2049;
export const DECLINED_CARD_LAST4 = '0002';

export class PaymentFailedError extends Error {
  constructor() {
    super('Your card was declined. Please try another card or payment method.');
    this.name = 'PaymentFailedError';
  }
}

export interface CreateOrderOptions {
  /** Simulated processing time; tests pass 0. */
  delayMs?: number;
  now?: Date;
}

const readDb = () => readJson(STORAGE_KEYS.mockDb, mockDbSchema, emptyDb);

function paymentLabel(input: CheckoutInput): string {
  const detail = input.paymentDetail?.trim();
  switch (input.paymentMethod) {
    case 'upi':
      return detail ? `UPI (${detail})` : 'UPI';
    case 'card':
      return `Card ending ${detail}`;
    case 'wallet':
      return detail ? `Wallet (${detail})` : 'Wallet';
    case 'cod':
      return 'Cash on Delivery';
  }
}

export async function createOrder(
  rawInput: CheckoutInput,
  { delayMs = 1200, now = new Date() }: CreateOrderOptions = {},
): Promise<Order> {
  const input = checkoutInputSchema.parse(rawInput);
  if (input.paymentMethod === 'card' && !/^\d{4}$/.test(input.paymentDetail ?? '')) {
    throw new Error('Card payments need the last four digits.');
  }

  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (input.paymentMethod === 'card' && input.paymentDetail === DECLINED_CARD_LAST4) {
    throw new PaymentFailedError();
  }

  const totals = calculateTotals({
    items: input.items,
    promoCode: input.promoCode,
    shippingMethod: input.shippingMethod,
    paymentMethod: input.paymentMethod,
  });

  const db = readDb();
  const lastNumber = db.orders.reduce((max, o) => Math.max(max, Number(o.id.slice(4))), 0);
  const number = Math.max(FIRST_ORDER_NUMBER, lastNumber + 1);
  const created = now.toISOString();

  const order: Order = {
    id: `VRH-${number}`,
    createdAt: created,
    status: 'new',
    paymentStatus: input.paymentMethod === 'cod' ? 'pending' : 'paid',
    paymentLabel: paymentLabel(input),
    customer: {
      name: `${input.shippingAddress.firstName} ${input.shippingAddress.lastName}`,
      email: input.email,
      phone: input.phone,
      city: input.shippingAddress.city,
    },
    shippingAddress: input.shippingAddress,
    shippingMethod: input.shippingMethod,
    items: input.items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    shipping: totals.shipping,
    codFee: totals.codFee,
    total: totals.total,
    promoCode: totals.discountCode ?? undefined,
    etaLabel: deliveryWindowLabel(now, input.shippingMethod),
    timeline: [
      { step: 'placed', label: 'Order placed', timestamp: created, done: true },
      { step: 'packed', label: 'Packed at the atelier', done: false },
      { step: 'shipped', label: 'Shipped', done: false },
      { step: 'out_for_delivery', label: 'Out for delivery', done: false },
      { step: 'delivered', label: 'Delivered', done: false },
    ],
    invoiceNumber: `INV-${number}`,
  };

  writeJson(STORAGE_KEYS.mockDb, { ...db, orders: [order, ...db.orders] });
  return order;
}

/** Newest first. */
export async function getOrders(): Promise<Order[]> {
  return readDb().orders;
}

export async function getOrder(id: string): Promise<Order | null> {
  return readDb().orders.find((order) => order.id === id) ?? null;
}
