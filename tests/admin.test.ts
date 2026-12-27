import { describe, expect, it } from 'vitest';
import {
  bundlePriceError,
  customersFrom,
  datedDemoOrder,
  discountFormSchema,
  filterOrders,
  filterReviews,
  keptVariantPrices,
  quoteSchema,
  salesSummary,
  statusCounts,
  statusError,
  topProducts,
} from '../src/lib/admin';
import type { Order, Review } from '../src/lib/schemas';

const now = new Date('2026-12-18T12:00:00+05:30');

const line = (name: string, optionsLabel = 'Almond · Medium · Size S', qty = 1) => ({
  kind: 'variant',
  key: name,
  variantId: `${name}:${optionsLabel}`,
  productSlug: name.toLowerCase().replaceAll(' ', '-'),
  name,
  optionsLabel,
  qty,
  unitPrice: 1000,
});
const order = (id: string, createdAt: string, extra: object = {}) =>
  ({
    id,
    createdAt,
    status: 'new',
    paymentStatus: 'paid',
    total: 1000,
    customer: { name: 'Rhea Shah', email: 'rhea@example.com', phone: '9', city: 'Bengaluru' },
    items: [line('Velvet Oxblood')],
    ...extra,
  }) as unknown as Order;
const tara = { name: 'Tara Menon', email: 'tara@example.com', phone: '8', city: 'New Delhi' };

describe('products', () => {
  it('keeps only variant prices set apart from the base, old or new', () => {
    const prices = [
      ['untouched', 999],
      ['own', 1299],
      ['same-as-new', 1099],
    ] as const;
    // Base moves 999 → 1099: the untouched variant follows it, and so does one equal to it.
    expect(keptVariantPrices(prices, 999, 1099)).toEqual({ own: 1299 });
  });
});

describe('orders', () => {
  it('the status menu needs a tracking number to ship and a paid order to refund', () => {
    const paid = { status: 'packed', paymentStatus: 'paid' } as const;
    const cod = { status: 'packed', paymentStatus: 'pending' } as const;
    expect(statusError(paid, 'shipped', '  ')).toMatchObject({ field: 'awb' });
    expect(statusError(paid, 'shipped', '1234')).toBeNull();
    expect(statusError(cod, 'refunded', '')).toMatchObject({ field: 'status' });
    expect(statusError(paid, 'refunded', '')).toBeNull();
    // Saving notes on an order already refunded is fine.
    expect(
      statusError({ status: 'refunded', paymentStatus: 'refunded' }, 'refunded', ''),
    ).toBeNull();
    expect(statusError(cod, 'cancelled', '')).toBeNull();
    // Cancelling a paid order would keep the money; notes on one already cancelled can be saved.
    expect(statusError(paid, 'cancelled', '')?.message).toContain('Issue refund');
    expect(statusError({ ...paid, status: 'cancelled' }, 'cancelled', '')).toBeNull();
  });

  it('a delivered order can no longer be cancelled; one sent out still can', () => {
    const delivered = { status: 'delivered', paymentStatus: 'paid' } as const;
    expect(statusError(delivered, 'cancelled', '1234')).toMatchObject({ field: 'status' });
    expect(statusError(delivered, 'refunded', '1234')).toBeNull();
    const sent = { status: 'shipped', paymentStatus: 'pending' } as const;
    expect(statusError(sent, 'cancelled', '1234')).toBeNull(); // refused at the door
  });

  it('filters by status, every search word and earliest date together', () => {
    const orders = [
      order('VRH-1', '2026-12-18T04:00:00Z'),
      order('VRH-2', '2026-12-16T04:00:00Z', { customer: tara, status: 'shipped' }),
      order('VRH-3', '2026-12-01T04:00:00Z', { customer: tara }),
    ];
    const ids = (filters: Parameters<typeof filterOrders>[1]) =>
      filterOrders(orders, filters).map((o) => o.id);
    expect(statusCounts(orders)).toMatchObject({ all: 3, new: 2, shipped: 1, refunded: 0 });
    expect(ids({ query: 'tara delhi' })).toEqual(['VRH-2', 'VRH-3']);
    expect(ids({ query: 'tara mumbai' })).toEqual([]);
    expect(ids({ status: 'shipped' })).toEqual(['VRH-2']);
    expect(ids({ query: 'tara', from: '2026-12-15' })).toEqual(['VRH-2']);
  });

  it('dates a demo order in days before now', () => {
    const { createdAt } = datedDemoOrder({ ...order('VRH-1', ''), daysAgo: 3 }, now);
    expect(createdAt.slice(0, 10)).toBe('2026-12-15');
  });
});

describe('dashboard figures', () => {
  it('leaves out cancelled and refunded orders, and counts a late-evening order on its India day', () => {
    const today = now.toISOString();
    const orders = [
      order('A', '2026-12-17T18:00:00Z', { total: 700 }), // 23:30 in India
      order('B', today, { total: 300, items: [line('Rose Wax French', undefined, 2)] }),
      order('C', today, { total: 9000, status: 'cancelled', items: [line('Lavender Mist')] }),
      order('D', today, { total: 9000, status: 'refunded' }),
      order('E', '2026-12-01T04:00:00Z', { total: 50 }), // before this week
      order('F', today, { total: 9000, paymentStatus: 'pending' }), // nobody has paid yet
    ];
    const week = salesSummary(orders, now, 7);
    expect(week.series).toHaveLength(7);
    expect(week.series.at(-1)).toMatchObject({ date: '2026-12-18', total: 300 });
    expect(week.series.at(-2)).toMatchObject({ date: '2026-12-17', total: 700 });
    expect(week).toMatchObject({ revenue: 1000, orders: 2, average: 500 });
    expect(topProducts(orders).map((t) => [t.name, t.units])).toEqual([
      ['Rose Wax French', 2],
      ['Velvet Oxblood', 2],
    ]);
  });
});

describe('customers', () => {
  it('groups orders by email (any case) and counts spend without cancelled or refunded', () => {
    const customers = customersFrom([
      order('VRH-1', '2026-12-01T04:00:00Z'),
      order('VRH-2', '2026-12-10T04:00:00Z', {
        status: 'cancelled',
        customer: { name: 'Rhea Shah', email: 'RHEA@example.com', phone: '9', city: 'Bengaluru' },
      }),
      order('VRH-3', '2026-12-05T04:00:00Z', { customer: tara, total: 5000 }),
    ]);
    expect(customers.map((c) => [c.name, c.spend])).toEqual([
      ['Tara Menon', 5000], // biggest spender first
      ['Rhea Shah', 1000],
    ]);
    expect(customers[1]!.orders.map((o) => o.id)).toEqual(['VRH-2', 'VRH-1']); // newest first
  });
});

describe('discounts', () => {
  it('accepts a good code (upper-cased) and refuses bad ones with a reason', () => {
    const valid = {
      code: 'diwali15',
      type: 'percent',
      value: 15,
      minOrder: 0,
      appliesTo: 'all',
      status: 'active',
    };
    expect(discountFormSchema.parse(valid).code).toBe('DIWALI15');
    const issue = (extra: object) =>
      discountFormSchema.safeParse({ ...valid, ...extra }).error?.issues[0]?.message;
    expect(issue({ code: 'no spaces' })).toMatch(/4 to 20 letters/);
    expect(issue({ value: 95 })).toMatch(/90 or below/);
    expect(issue({ type: 'fixed', value: 95 })).toBeUndefined();
    expect(issue({ startsAt: '2026-12-20', endsAt: '2026-12-19' })).toMatch(/on or after/);
  });
});

describe('custom requests and reviews', () => {
  it('checks a quote', () => {
    const message = 'Happy to make this for you.';
    const answer = { quote: 2800, makingDays: 7, message };
    expect(quoteSchema.safeParse(answer).success).toBe(true);
    expect(quoteSchema.safeParse({ ...answer, makingDays: 0 }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...answer, quote: 200 }).error?.issues[0]?.message).toMatch(
      /₹500/,
    );
  });
  it('filters reviews by status, rating and product together', () => {
    const reviews = (
      [
        ['match', 'published', 5, 'velvet-oxblood'],
        ['waiting', 'pending', 5, 'velvet-oxblood'],
        ['fewer-stars', 'published', 4, 'velvet-oxblood'],
        ['other-set', 'published', 5, 'lavender-mist'],
      ] as const
    ).map(([id, status, rating, productSlug]) => ({ id, status, rating, productSlug }) as Review);
    const filters = { status: 'published', rating: 5, product: 'velvet-oxblood' } as const;
    expect(filterReviews(reviews, filters).map((r) => r.id)).toEqual(['match']);
  });
});

describe('bundles', () => {
  it('needs a whole-rupee price under the parts bought alone', () => {
    expect(bundlePriceError(2999, 3000)).toBeNull();
    expect(bundlePriceError(3000, 3000)).toMatch(/under ₹3,000/);
    expect(bundlePriceError(0, 3000)).toMatch(/above ₹0/);
    expect(bundlePriceError(99.5, 3000)).toMatch(/whole-rupee/);
  });
});
