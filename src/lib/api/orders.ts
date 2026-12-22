/**
 * Mock order service. Orders persist in the `mock-db` localStorage key. Totals
 * are recomputed here from the items (never trusted from the form), so the
 * confirmation always matches the pricing rules.
 *
 * Demo payment: a card ending 0002 is declined so the failure/retry flow can be
 * tried. Only the last four digits ever reach this service.
 */
import { z } from 'zod';
import { formatDate } from '@/lib/format';
import { calculateTotals, deliveryWindowLabel, type PricingRules } from '@/lib/pricing';
import {
  checkoutInputSchema,
  orderSchema,
  trackOrderInputSchema,
  type CartItem,
  type CheckoutInput,
  type Order,
  type TrackOrderInput,
} from '@/lib/schemas';
import { findOrder } from '@/lib/account';
import { STORAGE_KEYS, readJson, readRaw, writeJson } from '@/lib/storage';
import { getPricingRules } from './cart';
import { bundleLine, getBundle, getProduct, getProducts } from './catalog';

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

/** Catalog prices differ from the bag; `items` is the re-priced bag and `changes` is never empty. */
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
 * and stock are always taken from the catalog (the future server's job). Stock is
 * only read here; `reserveStock` enforces it when the order is saved.
 */
async function priceFromCatalog(items: CartItem[]): Promise<CartItem[]> {
  return Promise.all(
    items.map(async (item) => {
      const label = [item.name, item.optionsLabel].filter(Boolean).join(' · ');
      if (item.kind === 'gift-card') {
        // shortcut: a delivery date that passed while the card sat in the bag is accepted, and a
        // gift-card-only order still asks for a postal address; fix both when cards are really emailed.
        if (!item.giftCard) throw new OrderItemError(`${item.name} is missing its details.`);
        return { ...item, unitPrice: item.giftCard.amount };
      }
      if (item.kind === 'bundle') {
        const bundle = await getBundle(item.key.replace(/^bundle:/, ''));
        if (!bundle) throw new OrderItemError(`${item.name} is no longer available.`);
        return bundleLine(bundle, await getProducts(), item.qty);
      }

      const product = item.productSlug ? await getProduct(item.productSlug) : null;
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!variant) throw new OrderItemError(`${label} is no longer available.`);
      return {
        ...item,
        unitPrice: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stock: variant.stock,
      };
    }),
  );
}

/** The catalogue variants one unit of a line takes from stock (a bundle takes each of its parts). */
export const unitsOf = (item: CartItem): string[] =>
  item.kind === 'bundle' ? (item.bundleItems ?? []) : item.variantId ? [item.variantId] : [];

/** Units of each variant taken by orders (bundle parts included). The admin shows stock with these taken off too. */
export function unitsSold(orders: Order[]): Map<string, number> {
  const sold = new Map<string, number>();
  for (const order of orders) {
    for (const item of order.items) {
      for (const id of unitsOf(item)) sold.set(id, (sold.get(id) ?? 0) + item.qty);
    }
  }
  return sold;
}

/** Catalogue stock for every variant the lines take, bundle parts included. */
async function stockFor(items: CartItem[]): Promise<Map<string, number>> {
  const ids = [...new Set(items.flatMap(unitsOf))];
  const variants = (await getProducts()).flatMap((product) => product.variants);
  return new Map(ids.map((id) => [id, variants.find((v) => v.id === id)?.stock ?? 0]));
}

/**
 * Refuse lines that exceed what is left: catalog stock minus units already sold in saved
 * orders. This runs in the same synchronous step that reads and writes the order list (no
 * `await` between them), so two orders placed at the same moment cannot both take the last unit.
 */
function reserveStock(items: CartItem[], savedOrders: Order[], stock: Map<string, number>): void {
  const sold = unitsSold(savedOrders);
  const wanted = new Map<string, number>(); // a variant may be on two lines, or in a bundle too
  for (const item of items) {
    for (const id of unitsOf(item)) {
      const total = (wanted.get(id) ?? 0) + item.qty;
      wanted.set(id, total);
      const left = (stock.get(id) ?? 0) - (sold.get(id) ?? 0);
      if (total > left) {
        const label = [item.name, item.kind === 'bundle' ? '' : item.optionsLabel]
          .filter(Boolean)
          .join(' · ');
        throw new OrderItemError(
          left <= 0 ? `${label} is sold out.` : `Only ${left} left of ${label}.`,
        );
      }
    }
  }
}

export interface CreateOrderOptions {
  /** Simulated processing time; tests pass 0. */
  delayMs?: number;
  now?: Date;
}

/**
 * Saved orders. Text that doesn't match the schema (say, after a schema change) reads as empty, and
 * the next order would overwrite it, so a copy is kept first. Restoring it is a manual step.
 */
function readDb(): z.infer<typeof mockDbSchema> {
  const raw = readRaw(STORAGE_KEYS.mockDb);
  const db = readJson(STORAGE_KEYS.mockDb, mockDbSchema, emptyDb);
  if (raw !== null && db === emptyDb) writeJson(STORAGE_KEYS.mockDbUnreadable, raw);
  return db;
}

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

/** When the order arrives: the shipping window, or for gift cards alone, the days they are emailed. */
function etaLabel(
  items: CartItem[],
  now: Date,
  method: CheckoutInput['shippingMethod'],
  shipping: PricingRules['shipping'],
): string {
  if (items.some((item) => item.kind !== 'gift-card')) {
    return deliveryWindowLabel(now, method, shipping);
  }
  const dates = [...new Set(items.map((item) => item.giftCard?.deliveryDate ?? ''))].sort();
  return `by email on ${dates.map(formatDate).join(', ')}`;
}

export async function createOrder(
  rawInput: CheckoutInput,
  { delayMs = 1200, now = new Date() }: CreateOrderOptions = {},
): Promise<Order> {
  const input = checkoutInputSchema.parse(rawInput);
  if (input.paymentMethod === 'card' && !/^\d{4}$/.test(input.paymentDetail ?? '')) {
    throw new Error('Card payments need the last four digits.');
  }
  if (input.paymentMethod === 'cod' && input.items.every((item) => item.kind === 'gift-card')) {
    throw new Error('Gift cards are emailed, so they cannot be paid cash on delivery.');
  }

  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (input.paymentMethod === 'card' && input.paymentDetail === DECLINED_CARD_LAST4) {
    throw new PaymentFailedError();
  }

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
  // Only a change to what the shopper pays needs their review. A changed crossed-out "was" price
  // doesn't alter the total, so the order goes ahead with the catalog's current value.
  if (changes.length > 0) throw new PriceChangedError(items, changes);

  const rules = await getPricingRules();
  const totals = calculateTotals({
    items,
    promoCode: input.promoCode,
    shippingMethod: input.shippingMethod,
    paymentMethod: input.paymentMethod,
    rules,
  });

  const stock = await stockFor(items);
  // From here to `writeJson` nothing awaits, so the stock check and the save are one step.
  // shortcut: stock left = catalog stock minus units in this browser's saved orders. Another
  // browser or device can't see them; a real backend must reserve against shared stock.
  const db = readDb();
  reserveStock(items, db.orders, stock);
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
    etaLabel: etaLabel(items, now, input.shippingMethod, rules.shipping),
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

/** Order tracking: an order placed in this browser, matched by number and email. */
export async function trackOrder(input: TrackOrderInput): Promise<Order | null> {
  const { orderNumber, email } = trackOrderInputSchema.parse(input);
  return findOrder(readDb().orders, orderNumber, email);
}
