/**
 * Demo admin (milestone i): what the admin has changed, and the pure rules for showing the
 * catalogue and orders with those changes applied.
 * shortcut: edits are saved in this browser only and never reach the shop or shoppers; replace
 * with the backend's admin API when one exists.
 */
import { z } from 'zod';
import { formatINR, toIsoDate } from '@/lib/format';
import {
  LENGTHS,
  discountSchema,
  type Bundle,
  type Discount,
  type Review,
  ORDER_STATUSES,
  SHAPES,
  collectionSlugSchema,
  lengthSchema,
  shapeSchema,
  type Length,
  type Order,
  type OrderTimelineStep,
  type Product,
  type Shape,
  type SizeSet,
} from '@/lib/schemas';

const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens');

/** The fields the product editor saves (also the rules its form checks). */
export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name'),
  description: z.string().trim().min(10, 'Write at least a sentence'),
  price: z
    .number({ error: 'Enter a price' })
    .int('Whole rupees only')
    .positive('Enter a price above ₹0'),
  collection: collectionSlugSchema.or(z.literal('')),
  status: z.enum(['active', 'draft']),
  slug,
  metaTitle: z.string().trim().max(60, 'Keep it to 60 characters'),
  metaDescription: z.string().trim().max(160, 'Keep it to 160 characters'),
});
export type ProductForm = z.infer<typeof productFormSchema>;

const productEditSchema = productFormSchema.partial().extend({
  variantPrices: z.record(z.string(), z.number().int().positive()).optional(),
});

/** A set made with "New set": not in the catalogue, so it is always a draft here. */
const draftSchema = z.object({
  slug,
  shapes: z.array(shapeSchema).min(1),
  lengths: z.array(lengthSchema).min(1),
});

const orderEditSchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  courier: z.string().optional(),
  awb: z.string().optional(),
  notes: z.string().max(1000).optional(),
});
export type OrderEdit = z.infer<typeof orderEditSchema>;

const stockLogSchema = z.object({
  at: z.string(),
  variantId: z.string(),
  label: z.string(),
  from: z.number().int(),
  to: z.number().int(),
});

export const adminStateSchema = z.object({
  products: z.record(z.string(), productEditSchema).default({}),
  drafts: z.array(draftSchema).default([]),
  // Units the admin added (+) or removed (-), so sales made after the change still count.
  // (Renamed from `stock`, which held a fixed count: an old count is dropped, not misread.)
  stockAdjust: z.record(z.string(), z.number().int()).default({}),
  stockLog: z.array(stockLogSchema).default([]),
  orders: z.record(z.string(), orderEditSchema).default({}),
  customerNotes: z.record(z.string(), z.string().max(1000)).default({}),
  discountStatus: z.record(z.string(), z.enum(['active', 'paused'])).default({}),
  newDiscounts: z.array(discountSchema).default([]),
  customRequests: z
    .record(
      z.string(),
      z.object({
        status: z.enum(['new', 'quoted', 'accepted', 'declined']),
        quote: z.number().int().positive().optional(),
        message: z.string().max(1000).optional(),
      }),
    )
    .default({}),
  reviews: z
    .record(
      z.string(),
      z.object({
        status: z.enum(['published', 'pending', 'hidden']).optional(),
        reply: z.string().max(600).optional(),
      }),
    )
    .default({}),
  // Bundle prices the admin set, by bundle slug. A bundle without one sells at its shop price.
  bundlePrices: z.record(z.string(), z.number().int().positive()).default({}),
});
export type AdminState = z.infer<typeof adminStateSchema>;
export const emptyAdminState: AdminState = {
  products: {},
  drafts: [],
  stockAdjust: {},
  stockLog: [],
  orders: {},
  customerNotes: {},
  discountStatus: {},
  newDiscounts: [],
  customRequests: {},
  reviews: {},
  bundlePrices: {},
};

/**
 * shortcut: the passphrase is printed on the gate and checked in the browser, so it keeps out
 * nobody; real sign-in arrives with the backend's admin.
 */
export const DEMO_PASSPHRASE = 'veraah-demo';

/* Catalogue ---------------------------------------------------------------------------------- */

export interface AdminVariant {
  id: string;
  sku: string;
  shape: Shape;
  length: Length;
  sizeSet: SizeSet;
  price: number;
  stock: number;
  /** Catalogue stock less units sold, before the admin's changes. Below 0 if oversold. */
  stockBase: number;
}

/** A product as the admin sees it: the catalogue record (or a draft) with the admin's edits. */
export interface AdminProduct extends ProductForm {
  key: string; // the catalogue slug, which edits are saved under (the slug field can change)
  category: Product['category'];
  image?: { src: string; alt: string };
  isNew: boolean;
  variants: AdminVariant[];
}

const stockBaseOf = (variant: { id: string; stock: number }, sold: Map<string, number>) =>
  variant.stock - (sold.get(variant.id) ?? 0);

/** Stock left: catalogue stock, less units sold in this browser, plus the admin's adjustments. */
export const stockOf = (
  variant: { id: string; stock: number },
  state: AdminState,
  sold: Map<string, number>,
): number => Math.max(0, stockBaseOf(variant, sold) + (state.stockAdjust[variant.id] ?? 0));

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

const DRAFT_SIZES: SizeSet[] = ['XS', 'S', 'M', 'L'];

/** The catalogue plus drafts, with the admin's edits, prices and stock applied. */
export function adminProducts(
  catalogue: Product[],
  state: AdminState,
  sold: Map<string, number>,
): AdminProduct[] {
  const fromCatalogue = catalogue.map((product) => {
    const edit = state.products[product.slug] ?? {};
    return {
      key: product.slug,
      category: product.category,
      image: product.images[0],
      isNew: false,
      name: edit.name ?? product.name,
      description: edit.description ?? product.description,
      price: edit.price ?? product.price,
      collection: edit.collection ?? product.collectionSlugs[0] ?? '',
      status: edit.status ?? 'active',
      slug: edit.slug ?? product.slug,
      metaTitle: edit.metaTitle ?? '',
      metaDescription: edit.metaDescription ?? '',
      variants: product.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        shape: variant.shape,
        length: variant.length,
        sizeSet: variant.sizeSet,
        price: edit.variantPrices?.[variant.id] ?? edit.price ?? variant.price, // follows the base price unless set
        stock: stockOf(variant, state, sold),
        stockBase: stockBaseOf(variant, sold),
      })),
    };
  });
  const drafts = state.drafts.map((draft) => {
    const edit = state.products[draft.slug] ?? {};
    const price = edit.price ?? 1499;
    const code = draft.slug.slice(0, 3).toUpperCase();
    return {
      key: draft.slug,
      category: 'sets' as const,
      isNew: true,
      name: edit.name ?? 'Untitled set',
      description: edit.description ?? '',
      price,
      collection: edit.collection ?? '',
      status: 'draft' as const,
      slug: edit.slug ?? draft.slug,
      metaTitle: edit.metaTitle ?? '',
      metaDescription: edit.metaDescription ?? '',
      variants: draft.shapes.flatMap((shape) =>
        draft.lengths.flatMap((length) =>
          DRAFT_SIZES.map((sizeSet) => {
            const id = `draft-${draft.slug}:${shape}:${length}:${sizeSet}`;
            return {
              id,
              sku: `VRH-${code}-${shape[0]}${length[0]}${sizeSet}`.toUpperCase(),
              shape,
              length,
              sizeSet,
              price: edit.variantPrices?.[id] ?? price,
              stock: stockOf({ id, stock: 0 }, state, sold),
              stockBase: stockBaseOf({ id, stock: 0 }, sold),
            };
          }),
        ),
      ),
    };
  });
  return [...drafts, ...fromCatalogue];
}

/** Add an empty draft set with a slug no other product uses. */
export function addDraft(state: AdminState, taken: string[]): { state: AdminState; slug: string } {
  let n = state.drafts.length + 1;
  while (taken.includes(`new-set-${n}`)) n += 1;
  const draftSlug = `new-set-${n}`;
  return {
    slug: draftSlug,
    state: {
      ...state,
      drafts: [
        ...state.drafts,
        { slug: draftSlug, shapes: [...SHAPES.slice(0, 2)], lengths: [...LENGTHS.slice(0, 2)] },
      ],
    },
  };
}

const LOG_LIMIT = 50;

/**
 * Set a variant's stock (never below 0) and note the change at the top of the history.
 * Saved as an adjustment from `stockBase`, so sales made later still come off it.
 */
export function setStock(
  state: AdminState,
  variant: { id: string; stock: number; stockBase: number },
  label: string,
  next: number,
  at = new Date(),
): AdminState {
  const to = Math.max(0, Math.round(next));
  if (!Number.isFinite(to) || to === variant.stock) return state;
  return {
    ...state,
    stockAdjust: { ...state.stockAdjust, [variant.id]: to - variant.stockBase },
    stockLog: [
      { at: at.toISOString(), variantId: variant.id, label, from: variant.stock, to },
      ...state.stockLog,
    ].slice(0, LOG_LIMIT),
  };
}

export interface StockRow {
  product: AdminProduct;
  variant: AdminVariant;
}

export const stockRows = (products: AdminProduct[]): StockRow[] =>
  products.flatMap((product) => product.variants.map((variant) => ({ product, variant })));

/** Variants at or below the threshold, emptiest first. Drafts are left out: they are not on sale. */
export const lowStock = (products: AdminProduct[], threshold: number): StockRow[] =>
  stockRows(products)
    .filter((row) => !row.product.isNew && row.variant.stock <= threshold)
    .sort((a, b) => a.variant.stock - b.variant.stock);

/* Bundles ------------------------------------------------------------------------------------ */

/** A bundle with the admin's price applied; the saving is worked out again from it. */
export function bundleView(bundle: Bundle, state: AdminState) {
  const price = state.bundlePrices[bundle.slug] ?? bundle.price;
  const worth = bundle.compareAtPrice ?? price;
  return { ...bundle, price, savings: worth - price, edited: bundle.slug in state.bundlePrices };
}

/** Why a bundle price can't be saved, or null. A bundle has to cost less than its parts. */
export function bundlePriceError(price: number, worth: number): string | null {
  if (!Number.isInteger(price) || price <= 0) return 'Enter a whole-rupee price above ₹0';
  if (price >= worth)
    return `Keep it under ${formatINR(worth)}, the price of its parts bought alone`;
  return null;
}

/** Save a bundle price. The shop's own price is not stored, so the bundle simply follows it. */
export function setBundlePrice(state: AdminState, bundle: Bundle, price: number): AdminState {
  const bundlePrices = { ...state.bundlePrices, [bundle.slug]: price };
  if (price === bundle.price) delete bundlePrices[bundle.slug];
  return { ...state, bundlePrices };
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

export type AdminOrder = Order & { notes: string };

/** The order with the admin's changes (status, payment, tracking, notes) applied. */
export function orderView(order: Order, state: AdminState): AdminOrder {
  const edit = state.orders[order.id] ?? {};
  const status = edit.status ?? order.status;
  const courier = edit.courier ?? order.tracking?.courier;
  const awb = edit.awb ?? order.tracking?.awb;
  return {
    ...order,
    status,
    paymentStatus: status === 'refunded' ? 'refunded' : order.paymentStatus,
    tracking: courier && awb ? { courier, awb } : undefined,
    timeline: edit.status ? timelineFor(status) : order.timeline,
    notes: edit.notes ?? '',
  };
}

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
  return null;
}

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
export function filterOrders(
  orders: Order[],
  {
    status = 'all',
    query = '',
    from = '',
  }: { status?: StatusFilter; query?: string; from?: string },
): Order[] {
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

/* Dashboard ---------------------------------------------------------------------------------- */

/** Cancelled and refunded orders bring in nothing. */
const earns = (order: Order) => order.status !== 'cancelled' && order.status !== 'refunded';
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

/** Best sellers by units, across orders that were not cancelled or refunded. */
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

/** Demo orders are dated in days before now; give each a time today minus that many days. */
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
  spend: number; // orders that were not cancelled or refunded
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

/** The shop's codes and the admin's new ones, with the admin's pauses applied. */
export const discountList = (base: Discount[], state: AdminState): Discount[] =>
  [...state.newDiscounts, ...base].map((d) => ({
    ...d,
    status: state.discountStatus[d.code] ?? d.status,
  }));

/* Custom orders ------------------------------------------------------------------------------- */

export type CustomStatus = AdminState['customRequests'][string]['status'];
export const CUSTOM_STATUS_LABELS: Record<CustomStatus, string> = {
  new: 'New',
  quoted: 'Quote sent',
  accepted: 'Accepted',
  declined: 'Declined',
};

/** A quote: whole rupees within reason, and a note for the customer. */
export const quoteSchema = z.object({
  quote: z
    .number({ error: 'Enter a price' })
    .int('Whole rupees only')
    .min(500, 'Quotes start at ₹500')
    .max(50000, 'Check the price: over ₹50,000'),
  message: z.string().trim().min(10, 'Add a short note for the customer').max(1000),
});

/* Reviews ------------------------------------------------------------------------------------ */

export type AdminReview = Review & { reply: string };

export const reviewView = (review: Review, state: AdminState): AdminReview => ({
  ...review,
  status: state.reviews[review.id]?.status ?? review.status,
  reply: state.reviews[review.id]?.reply ?? '',
});

export function filterReviews(
  list: AdminReview[],
  {
    status = 'all',
    rating = 0,
    product = '',
  }: { status?: Review['status'] | 'all'; rating?: number; product?: string },
): AdminReview[] {
  return list.filter(
    (r) =>
      (status === 'all' || r.status === status) &&
      (!rating || r.rating === rating) &&
      (!product || r.productSlug === product),
  );
}
