import { describe, expect, it } from 'vitest';
import {
  addDraft,
  customersFrom,
  discountFormSchema,
  discountList,
  filterReviews,
  quoteSchema,
  reviewView,
  adminProducts,
  bundlePriceError,
  bundleView,
  adminStateSchema,
  datedDemoOrder,
  emptyAdminState,
  filterOrders,
  lowStock,
  keptVariantPrices,
  orderView,
  statusError,
  salesSummary,
  setBundlePrice,
  setStock,
  stockOf,
  statusCounts,
  topProducts,
  type AdminState,
} from '../src/lib/admin';
import {
  getAdminDemoOrders,
  getAdminDiscounts,
  getAdminReviews,
  getProducts,
  unitsSold,
  getBundles,
} from '../src/lib/api';
import type { Order } from '../src/lib/schemas';

const now = new Date('2026-12-18T12:00:00+05:30');
const demo = async () => (await getAdminDemoOrders()).map((order) => datedDemoOrder(order, now));

describe('admin demo orders', () => {
  it('builds every demo order from real catalogue products, priced like checkout', async () => {
    const orders = await demo();
    expect(orders.length).toBeGreaterThan(5);
    for (const order of orders) {
      expect(order.items.length).toBeGreaterThan(0);
      expect(order.total).toBe(order.subtotal - order.discount + order.shipping + order.codFee);
      expect(order.id).toMatch(/^VRH-20[0-4]\d$/); // below VRH-2049, where browser orders start
    }
    expect(
      orders.find((o) => o.paymentLabel === 'Cash on delivery' && o.status === 'packed'),
    ).toMatchObject({ paymentStatus: 'pending' });
  });
});

describe('stock', () => {
  it('takes units sold off catalogue stock, and keeps counting sales after an admin count', async () => {
    const catalogue = await getProducts();
    const variant = catalogue[0]!.variants[0]!;
    const sold = new Map([[variant.id, 3]]);
    const row = () =>
      adminProducts(catalogue, state, sold).find((p) => p.key === catalogue[0]!.slug)!.variants[0]!;
    const left = () => row().stock;
    let state: AdminState = emptyAdminState;
    expect(left()).toBe(variant.stock - 3);
    state = setStock(state, row(), 'x', 20);
    expect(left()).toBe(20);
    sold.set(variant.id, 4); // a sale after the count was set still comes off it
    expect(left()).toBe(19);

    // The shop never sees admin counts, so it can sell past one: the count shows 0, not below.
    state = setStock(state, row(), 'x', 1);
    sold.set(variant.id, 7);
    expect(left()).toBe(0);
    state = setStock(state, row(), 'x', 5); // a recount after that still lands exactly
    expect(left()).toBe(5);
  });

  it('counts bundle parts as sold, like checkout does', () => {
    const order = {
      items: [
        { kind: 'bundle', qty: 2, bundleItems: ['a', 'b'] },
        { kind: 'variant', variantId: 'a', qty: 1 },
      ],
    } as unknown as Order;
    expect(Object.fromEntries(unitsSold([order]))).toEqual({ a: 3, b: 2 });
  });

  it('keeps only variant prices set apart from the base, old or new', () => {
    const prices = [
      ['untouched', 999],
      ['own', 1299],
      ['same-as-new', 1099],
    ] as const;
    // Base moves 999 → 1099: the untouched variant follows it, and so does one equal to it.
    expect(keptVariantPrices(prices, 999, 1099)).toEqual({ own: 1299 });
  });

  it('never goes below zero, ignores no-change, and logs newest first (at most 50)', () => {
    const v = { id: 'v1', stock: 2, stockBase: 2 };
    expect(setStock(emptyAdminState, v, 'V1', 2)).toBe(emptyAdminState);
    const s1 = setStock(emptyAdminState, v, 'V1', -4);
    expect(stockOf(v, s1, new Map())).toBe(0);
    expect(s1.stockLog[0]).toMatchObject({ from: 2, to: 0, label: 'V1' });
    let s = s1;
    for (let i = 1; i <= 60; i += 1)
      s = setStock(s, { id: 'v1', stock: i - 1, stockBase: 2 }, 'V1', i);
    expect(s.stockLog).toHaveLength(50);
    expect(s.stockLog[0]!.to).toBe(60);
  });

  it('lists low stock emptiest first', async () => {
    const catalogue = await getProducts();
    const [a, b] = catalogue[0]!.variants;
    let state = setStock(emptyAdminState, { ...a!, stockBase: a!.stock }, 'a', 4);
    state = setStock(state, { ...b!, stockBase: b!.stock }, 'b', 1);
    const rows = lowStock(adminProducts(catalogue, state, new Map()), 5);
    const ids = rows.map((r) => r.variant.id);
    expect(ids.indexOf(b!.id)).toBeLessThan(ids.indexOf(a!.id));
    expect(rows.map((r) => r.variant.stock)).toEqual(
      rows.map((r) => r.variant.stock).sort((x, y) => x - y),
    );
    expect(rows.every((r) => r.variant.stock <= 5)).toBe(true);
  });
});

describe('drafts', () => {
  it('adds a draft set with a free slug and shape × length × size variants', async () => {
    const catalogue = await getProducts();
    const { state, slug } = addDraft(emptyAdminState, ['new-set-1']);
    expect(slug).toBe('new-set-2');
    const draft = adminProducts(catalogue, state, new Map())[0]!;
    expect(draft).toMatchObject({ key: slug, isNew: true, status: 'draft' });
    expect(draft.variants).toHaveLength(2 * 2 * 4);
    expect(new Set(draft.variants.map((v) => v.id)).size).toBe(draft.variants.length);
    expect(adminStateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(
      lowStock(adminProducts(catalogue, state, new Map()), 5).some((r) => r.product.isNew),
    ).toBe(false); // drafts are not on sale
  });
});

describe('orders', () => {
  it('applies status, payment and tracking edits; tracking needs both courier and number', async () => {
    const [order] = await demo();
    const state: AdminState = {
      ...emptyAdminState,
      orders: { [order!.id]: { status: 'shipped', courier: 'BlueDart', notes: 'Gift wrap' } },
    };
    const view = orderView(order!, state);
    expect(view.status).toBe('shipped');
    expect(view.notes).toBe('Gift wrap');
    expect(view.timeline.find((s) => s.step === 'shipped')!.done).toBe(true);
    expect(view.tracking).toBeUndefined(); // no AWB yet
    expect(view.paymentStatus).toBe(order!.paymentStatus);
    state.orders[order!.id]!.status = 'refunded';
    expect(orderView(order!, state).paymentStatus).toBe('refunded'); // a refunded order is never "Paid"
    state.orders[order!.id]!.awb = '123';
    expect(orderView(order!, state).tracking).toEqual({ courier: 'BlueDart', awb: '123' });
  });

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
  });

  it('a delivered order can no longer be cancelled; one sent out still can', () => {
    const delivered = { status: 'delivered', paymentStatus: 'paid' } as const;
    expect(statusError(delivered, 'cancelled', '1234')).toMatchObject({ field: 'status' });
    expect(statusError(delivered, 'refunded', '1234')).toBeNull();
    const sent = { status: 'shipped', paymentStatus: 'pending' } as const;
    expect(statusError(sent, 'cancelled', '1234')).toBeNull(); // refused at the door
  });

  it('filters by status, every search word and earliest date together', async () => {
    const orders = await demo();
    expect(statusCounts(orders).all).toBe(orders.length);
    expect(filterOrders(orders, { query: 'tara delhi' }).map((o) => o.id)).toEqual(['VRH-2046']);
    expect(filterOrders(orders, { query: 'tara mumbai' })).toEqual([]);
    expect(filterOrders(orders, { status: 'shipped' }).every((o) => o.status === 'shipped')).toBe(
      true,
    );
    const recent = filterOrders(orders, { from: '2026-12-15' });
    expect(recent.map((o) => o.id).sort()).toEqual(['VRH-2046', 'VRH-2047']);
  });
});

describe('dashboard figures', () => {
  it('leaves out cancelled and refunded orders, and counts a late-evening order on its India day', async () => {
    const orders = await demo();
    const lateEvening = {
      ...orders[0]!,
      id: 'X',
      status: 'new' as const,
      total: 1000,
      createdAt: '2026-12-17T18:00:00Z',
    }; // 23:30 in India
    const cancelledToday = {
      ...lateEvening,
      id: 'Y',
      status: 'cancelled' as const,
      createdAt: now.toISOString(),
    };
    const week = salesSummary([...orders, lateEvening, cancelledToday], now, 7);
    const today = orders.filter((o) => o.createdAt.startsWith('2026-12-18') && o.status === 'new');
    expect(week.series.at(-1)!.total).toBe(today.reduce((sum, o) => sum + o.total, 0));
    expect(week.series).toHaveLength(7);
    expect(week.series.at(-1)!.date).toBe('2026-12-18');
    expect(week.series.find((d) => d.date === '2026-12-17')!.total).toBe(1000);
    const counted = [...orders, lateEvening].filter(
      (o) => !['cancelled', 'refunded'].includes(o.status) && o.createdAt >= '2026-12-11T18:30:00Z',
    );
    expect(week.revenue).toBe(counted.reduce((sum, o) => sum + o.total, 0));
    expect(week.orders).toBe(counted.length);
    const top = topProducts(orders);
    expect(top.map((t) => t.name)).not.toContain('Lavender Mist'); // only in a cancelled order
    expect(top[0]!.units).toBeGreaterThanOrEqual(top.at(-1)!.units);
  });
});

describe('customers', () => {
  it('groups orders by email (any case), counts spend without cancelled or refunded, and lists set sizes only', async () => {
    const orders = await demo();
    const shouty = {
      ...orders.find((o) => o.id === 'VRH-2045')!,
      id: 'VRH-2050',
      customer: {
        ...orders.find((o) => o.id === 'VRH-2045')!.customer,
        email: 'KAVYA.IYER@example.com',
      },
      status: 'cancelled' as const,
    };
    const customers = customersFrom([...orders, shouty]);
    const rhea = customers.find((c) => c.email === 'rhea.shah@example.com')!;
    expect(rhea.orders.map((o) => o.id)).toEqual(['VRH-2047', 'VRH-2040']); // newest first
    const kavya = customers.find((c) => c.email === 'kavya.iyer@example.com')!;
    expect(kavya.orders).toHaveLength(2);
    expect(kavya.spend).toBe(orders.find((o) => o.id === 'VRH-2045')!.total); // the cancelled one adds nothing
    expect(kavya.sizes).toEqual(['Coffin · Medium · Size XS']); // the adhesive tabs (a tool) add no size
    expect(customers.map((c) => c.spend)).toEqual(
      customers.map((c) => c.spend).sort((a, b) => b - a),
    );
  });
});

describe('discounts', () => {
  const valid = {
    code: 'diwali15',
    type: 'percent',
    value: 15,
    minOrder: 0,
    appliesTo: 'all',
    status: 'active',
  };
  it('accepts a good code (upper-cased) and refuses bad ones with a reason', () => {
    expect(discountFormSchema.parse(valid).code).toBe('DIWALI15');
    const issue = (extra: object) =>
      discountFormSchema.safeParse({ ...valid, ...extra }).error?.issues[0]?.message;
    expect(issue({ code: 'no spaces' })).toMatch(/4 to 20 letters/);
    expect(issue({ value: 95 })).toMatch(/90 or below/);
    expect(issue({ type: 'fixed', value: 95 })).toBeUndefined();
    expect(issue({ startsAt: '2026-12-20', endsAt: '2026-12-19' })).toMatch(/on or after/);
  });
  it('lists new codes first and applies pauses to shop codes', async () => {
    const base = await getAdminDiscounts();
    const list = discountList(base, {
      ...emptyAdminState,
      newDiscounts: [discountFormSchema.parse(valid)],
      discountStatus: { VERAAH10: 'paused' },
    });
    expect(list[0]!.code).toBe('DIWALI15');
    expect(list.find((d) => d.code === 'VERAAH10')!.status).toBe('paused');
    expect(base.find((d) => d.code === 'VERAAH10')!.status).toBe('active'); // the shop's list is untouched
  });
});

describe('custom requests and reviews', () => {
  it('checks a quote', () => {
    expect(
      quoteSchema.safeParse({ quote: 2800, message: 'Happy to make this for you.' }).success,
    ).toBe(true);
    expect(
      quoteSchema.safeParse({ quote: 200, message: 'Happy to make this for you.' }).error?.issues[0]
        ?.message,
    ).toMatch(/₹500/);
  });
  it('moderates reviews and filters by status, rating and product together', async () => {
    const state: AdminState = {
      ...emptyAdminState,
      reviews: { 'rev-pending-zoya': { status: 'hidden', reply: 'Sorry about the fit.' } },
    };
    const list = (await getAdminReviews()).map((r) => reviewView(r, state));
    expect(list.filter((r) => r.status === 'pending').map((r) => r.id)).toEqual([
      'rev-pending-kiara',
    ]);
    expect(list.find((r) => r.id === 'rev-pending-zoya')).toMatchObject({
      status: 'hidden',
      reply: 'Sorry about the fit.',
    });
    const hits = filterReviews(list, { status: 'published', rating: 5, product: 'velvet-oxblood' });
    expect(hits.length).toBeGreaterThan(0);
    expect(
      hits.every(
        (r) => r.status === 'published' && r.rating === 5 && r.productSlug === 'velvet-oxblood',
      ),
    ).toBe(true);
  });
});

describe('bundles', () => {
  it('applies the admin price, recomputes the saving, and stores only a changed price', async () => {
    const [bundle] = await getBundles();
    const worth = bundle!.compareAtPrice!;
    let state = setBundlePrice(emptyAdminState, bundle!, worth - 100);
    expect(bundleView(bundle!, state)).toMatchObject({
      price: worth - 100,
      savings: 100,
      edited: true,
    });
    state = setBundlePrice(state, bundle!, bundle!.price); // back to the shop price
    expect(state.bundlePrices).toEqual({});
    expect(bundleView(bundle!, state)).toMatchObject({ price: bundle!.price, edited: false });
  });

  it('needs a whole-rupee price under the parts bought alone', () => {
    expect(bundlePriceError(2999, 3000)).toBeNull();
    expect(bundlePriceError(3000, 3000)).toMatch(/under ₹3,000/);
    expect(bundlePriceError(0, 3000)).toMatch(/above ₹0/);
    expect(bundlePriceError(99.5, 3000)).toMatch(/whole-rupee/);
  });
});
