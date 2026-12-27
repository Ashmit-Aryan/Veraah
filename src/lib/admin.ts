/** The admin's rules, shared by its screens and the backend: what may be saved, and the figures. */
import { z } from 'zod';
import { formatINR, toIsoDate } from '@/lib/format';
import {
  ORDER_STATUSES,
  discountSchema,
  type Order,
  type OrderTimelineStep,
  type Review,
} from '@/lib/schemas';

const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens');

/** A name as it appears in a web address: "Rosé Gold" → "rose-gold". */
export const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** The fields the product editor saves (also the rules its form checks). */
export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name'),
  description: z.string().trim().min(10, 'Write at least a sentence'),
  price: z
    .number({ error: 'Enter a price' })
    .int('Whole rupees only')
    .positive('Enter a price above ₹0'),
  collection: slug.or(z.literal('')),
  status: z.enum(['active', 'draft']),
  slug,
  metaTitle: z.string().trim().max(60, 'Keep it to 60 characters'),
  metaDescription: z.string().trim().max(160, 'Keep it to 160 characters'),
});
export type ProductForm = z.infer<typeof productFormSchema>;

/* Catalogue ---------------------------------------------------------------------------------- */

/**
 * Variant prices to save: only those set apart from the base price (old or new). The rest follow
 * the base, so changing the base moves every variant nobody priced on its own.
 */
export const keptVariantPrices = (
  prices: readonly (readonly [string, number])[],
  oldBase: number,
  newBase: number,
): Record<string, number> =>
  Object.fromEntries(prices.filter(([, n]) => n !== oldBase && n !== newBase));

/* Bundles ------------------------------------------------------------------------------------ */

/** Why a bundle price can't be saved, or null. A bundle has to cost less than its parts. */
export function bundlePriceError(price: number, worth: number): string | null {
  if (!Number.isInteger(price) || price <= 0) return 'Enter a whole-rupee price above ₹0';
  if (price >= worth)
    return `Keep it under ${formatINR(worth)}, the price of its parts bought alone`;
  return null;
}

/* Orders ------------------------------------------------------------------------------------- */

const STEPS: { step: OrderTimelineStep['step']; label: string; reachedAt: Order['status'][] }[] = [
  { step: 'placed', label: 'Order placed', reachedAt: [] },
  { step: 'packed', label: 'Packed at the atelier', reachedAt: ['packed', 'shipped', 'delivered'] },
  { step: 'shipped', label: 'Shipped', reachedAt: ['shipped', 'delivered'] },
  { step: 'out_for_delivery', label: 'Out for delivery', reachedAt: ['delivered'] },
  { step: 'delivered', label: 'Delivered', reachedAt: ['delivered'] },
];

/** Progress steps for a status. A cancelled or refunded order shows only that it was placed. */
export const timelineFor = (status: Order['status']): OrderTimelineStep[] =>
  STEPS.map(({ step, label, reachedAt }) => ({
    step,
    label,
    done: step === 'placed' || reachedAt.includes(status),
  }));

/**
 * Why a status can't be saved, or null: the same checks as the Mark as shipped and Issue refund
 * buttons, so the status menu can't skip them. An order already refunded may be saved again.
 */
export function statusError(
  order: Pick<Order, 'status' | 'paymentStatus'>,
  to: Order['status'],
  awb: string,
): { field: 'awb' | 'status'; message: string } | null {
  if (to === 'shipped' && !awb.trim()) {
    return { field: 'awb', message: 'Add the tracking number first' };
  }
  if (to === 'refunded' && order.status !== 'refunded' && order.paymentStatus !== 'paid') {
    return { field: 'status', message: 'Only a paid order can be refunded' };
  }
  if (to === 'cancelled' && order.status === 'delivered') {
    return { field: 'status', message: 'A delivered order can’t be cancelled' };
  }
  // Cancelling alone would keep the customer's money.
  if (to === 'cancelled' && order.status !== 'cancelled' && order.paymentStatus === 'paid') {
    return {
      field: 'status',
      message: 'This order is paid. Use Issue refund: it ends the order and returns the money',
    };
  }
  return null;
}

/** One packed box, in grams, until someone weighs it. */
export const PARCEL_GRAMS = 300;

export type StatusFilter = Order['status'] | 'all';

export function statusCounts(orders: Order[]): Record<StatusFilter, number> {
  const counts = Object.fromEntries(['all', ...ORDER_STATUSES].map((s) => [s, 0])) as Record<
    StatusFilter,
    number
  >;
  for (const order of orders) {
    counts.all += 1;
    counts[order.status] += 1;
  }
  return counts;
}

/** Orders matching a status tab, a search (number, name, email or city) and an earliest date. */
export function filterOrders<T extends Order>(
  orders: T[],
  {
    status = 'all',
    query = '',
    from = '',
  }: { status?: StatusFilter; query?: string; from?: string },
): T[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return orders.filter((order) => {
    if (status !== 'all' && order.status !== status) return false;
    if (from && toIsoDate(order.createdAt) < from) return false;
    const haystack = [order.id, order.customer.name, order.customer.email, order.customer.city]
      .join(' ')
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Waits for the admin to look for the money in the bank. */
export const needsPaymentCheck = ({ paymentStatus, utr }: Pick<Order, 'paymentStatus' | 'utr'>) =>
  paymentStatus === 'pending' && utr !== undefined;

/* Dashboard ---------------------------------------------------------------------------------- */

/** Unpaid, cancelled and refunded orders bring in nothing. */
const earns = ({ status, paymentStatus }: Order) =>
  paymentStatus === 'paid' && status !== 'cancelled' && status !== 'refunded';
const DAY = 24 * 60 * 60 * 1000;

/** Takings per day (India dates) for the last `days` days, oldest first, today last. */
export function salesSeries(
  orders: Order[],
  now: Date,
  days: number,
): { date: string; total: number }[] {
  const series = Array.from({ length: days }, (_, i) => ({
    date: toIsoDate(new Date(now.getTime() - (days - 1 - i) * DAY)),
    total: 0,
  }));
  const byDate = new Map(series.map((day) => [day.date, day]));
  for (const order of orders.filter(earns)) {
    const day = byDate.get(toIsoDate(order.createdAt));
    if (day) day.total += order.total;
  }
  return series;
}

/** Takings, order count and average order for the last `days` days. */
export function salesSummary(orders: Order[], now: Date, days: number) {
  const series = salesSeries(orders, now, days);
  const first = series[0]?.date ?? '';
  const inRange = orders.filter((order) => earns(order) && toIsoDate(order.createdAt) >= first);
  const revenue = series.reduce((sum, day) => sum + day.total, 0);
  return {
    series,
    revenue,
    orders: inRange.length,
    average: inRange.length ? Math.round(revenue / inRange.length) : 0,
  };
}

/** Best sellers by units, across paid orders that were not cancelled. */
export function topProducts(orders: Order[], limit = 5): { name: string; units: number }[] {
  const units = new Map<string, number>();
  for (const order of orders.filter(earns)) {
    for (const item of order.items) units.set(item.name, (units.get(item.name) ?? 0) + item.qty);
  }
  return [...units]
    .map(([name, count]) => ({ name, units: count }))
    .sort((a, b) => b.units - a.units || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Demo orders (`npm run task demo` in the backend) are dated in days before now. */
export const datedDemoOrder = <T extends Order & { daysAgo: number }>(
  order: T,
  now: Date,
): Order => {
  const { daysAgo, ...rest } = order;
  return {
    ...rest,
    createdAt: new Date(now.getTime() - daysAgo * DAY - 2 * 60 * 60 * 1000).toISOString(),
  };
};

/* Customers ---------------------------------------------------------------------------------- */

export interface Customer {
  email: string;
  name: string;
  phone: string;
  city: string;
  orders: Order[]; // newest first
  spend: number; // paid orders that were not cancelled
  sizes: string[]; // nail set options they ordered, e.g. "Almond · Medium · Size M"
}

const SIZE_LABEL = (size: string) =>
  size === '24-Nail Full Set' || size === 'Custom' ? size : `Size ${size}`;
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** One customer per email, from their orders; biggest spenders first. */
export function customersFrom(orders: Order[]): Customer[] {
  const byEmail = new Map<string, Customer>();
  for (const order of [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const email = order.customer.email.toLowerCase();
    const customer =
      byEmail.get(email) ??
      byEmail
        .set(email, {
          email,
          name: order.customer.name,
          phone: order.customer.phone,
          city: order.customer.city,
          orders: [],
          spend: 0,
          sizes: [],
        })
        .get(email)!;
    customer.orders.push(order);
    if (earns(order)) customer.spend += order.total;
    for (const item of order.items) {
      const [productId, shape, length, size] = (item.variantId ?? '').split(':');
      if (!productId?.startsWith('set-') || !shape || !length || !size) continue; // tools have no sizes
      const label = `${cap(shape)} · ${cap(length)} · ${SIZE_LABEL(size)}`;
      if (!customer.sizes.includes(label)) customer.sizes.push(label);
    }
  }
  return [...byEmail.values()].sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name));
}

/* Discounts ---------------------------------------------------------------------------------- */

/** The rules the create form checks, on top of the shop's own discount rules. */
export const discountFormSchema = discountSchema
  .extend({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{4,20}$/, 'Use 4 to 20 letters or numbers, no spaces'),
    value: z
      .number({ error: 'Enter an amount' })
      .int('Whole numbers only')
      .positive('Enter an amount above 0'),
    minOrder: z
      .number({ error: 'Enter a minimum, or 0' })
      .int('Whole rupees only')
      .nonnegative('Enter 0 or more'),
  })
  .refine((d) => d.type !== 'percent' || d.value <= 90, {
    path: ['value'],
    message: 'Keep a percentage at 90 or below',
  })
  .refine((d) => !d.startsAt || !d.endsAt || d.endsAt >= d.startsAt, {
    path: ['endsAt'],
    message: 'End on or after the start date',
  });

export type DiscountForm = z.infer<typeof discountFormSchema>;

/* Custom orders ------------------------------------------------------------------------------- */

export const CUSTOM_STATUS_LABELS = {
  new: 'New',
  quoted: 'Waiting for payment',
  accepted: 'Accepted',
  declined: 'Declined',
} as const;
export type CustomStatus = keyof typeof CUSTOM_STATUS_LABELS;

/** Accepting a request: whole rupees within reason, the time it takes, and a note for the customer. */
export const quoteSchema = z.object({
  quote: z
    .number({ error: 'Enter a price' })
    .int('Whole rupees only')
    .min(500, 'Quotes start at ₹500')
    .max(50000, 'Check the price: over ₹50,000'),
  makingDays: z
    .number({ error: 'Enter how many days' })
    .int('Whole days only')
    .min(1, 'Enter 1 or more')
    .max(60, 'Keep it to 60 days'),
  message: z.string().trim().min(10, 'Add a short note for the customer').max(1000),
});
export const declineSchema = quoteSchema.pick({ message: true });

/* Reviews ------------------------------------------------------------------------------------ */

export function filterReviews<T extends Review>(
  list: T[],
  {
    status = 'all',
    rating = 0,
    product = '',
  }: { status?: Review['status'] | 'all'; rating?: number; product?: string },
): T[] {
  return list.filter(
    (r) =>
      (status === 'all' || r.status === status) &&
      (!rating || r.rating === rating) &&
      (!product || r.productSlug === product),
  );
}
