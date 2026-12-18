import { describe, expect, it } from 'vitest';
import {
  addDraft,
  adminProducts,
  adminStateSchema,
  datedDemoOrder,
  emptyAdminState,
  filterOrders,
  lowStock,
  orderView,
  salesSummary,
  setStock,
  statusCounts,
  topProducts,
  type AdminState,
} from '../src/lib/admin';
import { getAdminDemoOrders, getProducts, unitsSold } from '../src/lib/api';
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
  it('takes units sold in this browser off catalogue stock, and an admin count replaces both', async () => {
    const catalogue = await getProducts();
    const variant = catalogue[0]!.variants[0]!;
    const sold = new Map([[variant.id, 3]]);
    const left = () =>
      adminProducts(catalogue, state, sold).find((p) => p.key === catalogue[0]!.slug)!.variants[0]!
        .stock;
    let state: AdminState = emptyAdminState;
    expect(left()).toBe(variant.stock - 3);
    state = setStock(state, { id: variant.id, stock: left() }, 'x', 20);
    expect(left()).toBe(20);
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

  it('never goes below zero, ignores no-change, and logs newest first (at most 50)', () => {
    const v = { id: 'v1', stock: 2 };
    expect(setStock(emptyAdminState, v, 'V1', 2)).toBe(emptyAdminState);
    const s1 = setStock(emptyAdminState, v, 'V1', -4);
    expect(s1.stock.v1).toBe(0);
    expect(s1.stockLog[0]).toMatchObject({ from: 2, to: 0, label: 'V1' });
    let s = s1;
    for (let i = 1; i <= 60; i += 1) s = setStock(s, { id: 'v1', stock: i - 1 }, 'V1', i);
    expect(s.stockLog).toHaveLength(50);
    expect(s.stockLog[0]!.to).toBe(60);
  });

  it('lists low stock emptiest first', async () => {
    const catalogue = await getProducts();
    const [a, b] = catalogue[0]!.variants;
    let state = setStock(emptyAdminState, a!, 'a', 4);
    state = setStock(state, b!, 'b', 1);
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
