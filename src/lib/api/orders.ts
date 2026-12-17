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
import {
  checkoutInputSchema,
  orderSchema,
  type CartItem,
  type CheckoutInput,
  type Order,
} from '@/lib/schemas';
import { STORAGE_KEYS, readJson, writeJson } from '@/lib/storage';
import { getProduct } from './catalog';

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

/** An item can't be ordered (gone, sold out, or not orderable yet). */
export class OrderItemError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderItemError';
  }
}

export interface PriceChange {
  label: string;
  from: number;
  to: number;
}

/** Catalog prices differ from the bag; `items` holds the bag re-priced for the shopper to review. */
export class PriceChangedError extends OrderItemError {
  constructor(
    public readonly items: CartItem[],
    public readonly changes: PriceChange[],
  ) {
    super('Some prices in your bag have changed. We’ve updated them, so please review your total.');
    this.name = 'PriceChangedError';
  }
}

/**
 * The bag is stored in the browser, so its prices can be stale or edited. Prices
 * and stock are always taken from the catalog (the future server's job).
 */
async function priceFromCatalog(items: CartItem[]): Promise<CartItem[]> {
  return Promise.all(
    items.map(async (item) => {
      const label = [item.name, item.optionsLabel].filter(Boolean).join(' · ');
      if (item.kind === 'gift-card') {
        if (!item.giftCard) throw new OrderItemError(`${item.name} is missing its details.`);
        return { ...item, unitPrice: item.giftCard.amount };
      }
      if (item.kind === 'bundle') throw new OrderItemError(`${item.name} can’t be ordered yet.`);

      const product = item.productSlug ? await getProduct(item.productSlug) : null;
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!variant) throw new OrderItemError(`${label} is no longer available.`);
      if (variant.stock < item.qty) {
        throw new OrderItemError(
          variant.stock === 0 ? `${label} is sold out.` : `Only ${variant.stock} left of ${label}.`,
        );
      }
      return {
        ...item,
        unitPrice: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stock: variant.stock,
      };
    }),
  );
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

  // Checked as late as possible, right before saving, so the gap between check and save is tiny.
  // shortcut: stock is checked, not reserved. Nothing lowers stock in this mock, and two
  // overlapping orders for the last unit would both pass. A real backend must reserve atomically.
  const items = await priceFromCatalog(input.items);
  const changes = items.flatMap((item, i) => {
    const before = input.items[i];
    return before && item.unitPrice !== before.unitPrice
      ? [
          {
            label: [item.name, item.optionsLabel].filter(Boolean).join(' · '),
            from: before.unitPrice,
            to: item.unitPrice,
          },
        ]
      : [];
  });
  if (
    changes.length > 0 ||
    items.some((item, i) => item.compareAtPrice !== input.items[i]?.compareAtPrice)
  ) {
    throw new PriceChangedError(items, changes);
  }

  const totals = calculateTotals({
    items,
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
    items,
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
