import { beforeEach, describe, expect, it } from 'vitest';
import {
  DECLINED_CARD_LAST4,
  OrderItemError,
  PaymentFailedError,
  PriceChangedError,
  createOrder,
  getOrder,
  getOrders,
} from '../src/lib/api/orders';
import {
  bundleLine,
  bundleVariants,
  getBundle,
  getBundles,
  getProducts,
} from '../src/lib/api/catalog';
import { isRecentOrder } from '../src/stores/orders';
import type { CartItem, CheckoutInput, Order } from '../src/lib/schemas';
import {
  STORAGE_KEYS,
  readJson,
  readRaw,
  removeKey,
  resetDemoOrders,
  writeJson,
} from '../src/lib/storage';
import { z } from 'zod';

const item: CartItem = {
  key: 'velvet-oxblood:set-velvet-oxblood:almond:medium:S',
  kind: 'variant',
  productSlug: 'velvet-oxblood',
  variantId: 'set-velvet-oxblood:almond:medium:S',
  name: 'Velvet Oxblood',
  image: '/images/products/velvet-oxblood.svg',
  unitPrice: 1299,
  qty: 1,
};

const input = (patch: Partial<CheckoutInput> = {}): CheckoutInput => ({
  email: 'ananya@example.com',
  phone: '9876543210',
  shippingAddress: {
    firstName: 'Ananya',
    lastName: 'Mehta',
    street: '14B Pali Hill Residences',
    city: 'Mumbai',
    state: 'Maharashtra',
    pin: '400050',
    phone: '9876543210',
  },
  shippingMethod: 'standard',
  paymentMethod: 'upi',
  paymentDetail: 'GPay',
  items: [item],
  ...patch,
});

const fast = { delayMs: 0, now: new Date('2026-12-14T09:00:00Z') };

describe('createOrder', () => {
  beforeEach(() => removeKey(STORAGE_KEYS.mockDb));

  it('recomputes totals, numbers orders after VRH-2048 and persists them', async () => {
    const first = await createOrder(input(), fast);
    expect(first).toMatchObject({
      id: 'VRH-2049',
      subtotal: 1299,
      shipping: 79,
      total: 1378,
      paymentStatus: 'paid',
      paymentLabel: 'UPI (GPay)',
      etaLabel: '21 Dec 2026 – 23 Dec 2026',
    });
    const second = await createOrder(input(), fast);
    expect(second.id).toBe('VRH-2050');
    expect((await getOrders()).map((o) => o.id)).toEqual(['VRH-2050', 'VRH-2049']);
    expect((await getOrder('VRH-2049'))?.customer.name).toBe('Ananya Mehta');
    expect(await getOrder('VRH-0000')).toBeNull();
  });

  it('applies the promo code, COD fee and express shipping from the items', async () => {
    const order = await createOrder(
      input({
        items: [{ ...item, qty: 2 }],
        promoCode: 'VERAAH10',
        paymentMethod: 'cod',
        paymentDetail: undefined,
        shippingMethod: 'express',
      }),
      fast,
    );
    // 2598 − 260 + 149 express + 50 COD
    expect(order).toMatchObject({
      discount: 260,
      shipping: 149,
      codFee: 50,
      total: 2537,
      promoCode: 'VERAAH10',
    });
    expect(order.paymentStatus).toBe('pending');
    expect(order.paymentLabel).toBe('Cash on Delivery');
  });

  it('declines the demo card ending 0002 without saving an order', async () => {
    const declined = input({ paymentMethod: 'card', paymentDetail: DECLINED_CARD_LAST4 });
    await expect(createOrder(declined, fast)).rejects.toBeInstanceOf(PaymentFailedError);
    expect(await getOrders()).toEqual([]);
    const ok = await createOrder({ ...declined, paymentDetail: '4242' }, fast);
    expect(ok.paymentLabel).toBe('Card ending 4242');
  });

  it('rejects an empty bag, a bad PIN and a card without last four digits', async () => {
    await expect(createOrder(input({ items: [] }), fast)).rejects.toThrow();
    const badPin = input();
    badPin.shippingAddress.pin = '12';
    await expect(createOrder(badPin, fast)).rejects.toThrow();
    await expect(
      createOrder(input({ paymentMethod: 'card', paymentDetail: undefined }), fast),
    ).rejects.toThrow(/last four/);
  });

  it('prices from the catalog: a stale or edited bag price is refused with the real price', async () => {
    const error = await createOrder(input({ items: [{ ...item, unitPrice: 1 }] }), fast).catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(PriceChangedError);
    expect(error.items[0].unitPrice).toBe(1299);
    expect(error.changes).toEqual([{ label: 'Velvet Oxblood', from: 1, to: 1299 }]);
    expect(await getOrders()).toEqual([]);
    const ok = await createOrder(input({ items: error.items }), fast);
    expect(ok.subtotal).toBe(1299);
  });

  it('does not ask for a review when only the crossed-out price changed', async () => {
    // Same price paid, different "was" price: nothing for the shopper to accept.
    const stale = { ...item, compareAtPrice: 1999 };
    const order = await createOrder(input({ items: [stale] }), fast);
    expect(order.total).toBe(1378);
    expect(order.items[0].compareAtPrice).toBeUndefined(); // the catalog's value is saved
  });

  it('does not let two orders placed at the same time both take the last units', async () => {
    // Velvet Oxblood has 12 of this variant: two orders of 10 started together cannot both fit.
    const ten = input({ items: [{ ...item, qty: 10 }] });
    const results = await Promise.allSettled([createOrder(ten, fast), createOrder(ten, fast)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(OrderItemError);
    expect(rejected.reason.message).toMatch(/Only 2 left/);
    expect(await getOrders()).toHaveLength(1);
  });

  it('counts units already sold, then sells out', async () => {
    await createOrder(input({ items: [{ ...item, qty: 10 }] }), fast);
    await expect(createOrder(input({ items: [{ ...item, qty: 3 }] }), fast)).rejects.toThrow(
      /Only 2 left/,
    );
    await createOrder(input({ items: [{ ...item, qty: 2 }] }), fast); // exactly what is left
    await expect(createOrder(input(), fast)).rejects.toThrow(/sold out/);
  });

  it('keeps a copy of stored orders it cannot read instead of overwriting them', async () => {
    const unreadable = { orders: [{ id: 'VRH-2060', note: 'saved by an older version' }] };
    writeJson(STORAGE_KEYS.mockDb, unreadable);

    const order = await createOrder(input(), fast); // history can't be read, so this starts fresh
    expect(order.id).toBe('VRH-2049');

    const backup = readJson(STORAGE_KEYS.mockDbUnreadable, z.string(), '');
    expect(JSON.parse(backup)).toEqual(unreadable);
  });

  it('forgets the copy of unreadable orders too when the demo orders are reset', async () => {
    writeJson(STORAGE_KEYS.mockDb, { orders: [{ id: 'VRH-2060' }] });
    await createOrder(input(), fast); // keeps a copy of the unreadable orders
    expect(readRaw(STORAGE_KEYS.mockDbUnreadable)).not.toBeNull();

    resetDemoOrders();

    expect(readRaw(STORAGE_KEYS.mockDbUnreadable)).toBeNull();
    expect(readRaw(STORAGE_KEYS.mockDb)).toBeNull();
    expect(readRaw(STORAGE_KEYS.lastOrder)).toBeNull();
  });

  it('sells again after the demo orders are reset', async () => {
    await createOrder(input({ items: [{ ...item, qty: 10 }] }), fast);
    await createOrder(input({ items: [{ ...item, qty: 2 }] }), fast);
    await expect(createOrder(input(), fast)).rejects.toThrow(/sold out/);

    resetDemoOrders();

    expect(await getOrders()).toEqual([]);
    const order = await createOrder(input(), fast);
    expect(order.id).toBe('VRH-2049'); // numbering starts over too
  });

  it('adds up the same variant when it appears on two lines of one order', async () => {
    const twoLines = input({
      items: [
        { ...item, qty: 7 },
        { ...item, key: `${item.key}:again`, qty: 7 },
      ],
    });
    await expect(createOrder(twoLines, fast)).rejects.toThrow(/Only 12 left/);
  });

  it('refuses sold-out and unknown items', async () => {
    const soldOut = { ...item, variantId: 'set-velvet-oxblood:coffin:long:XS' };
    await expect(createOrder(input({ items: [soldOut] }), fast)).rejects.toThrow(/sold out/);
    const gone = { ...item, variantId: 'set-velvet-oxblood:nope' };
    await expect(createOrder(input({ items: [gone] }), fast)).rejects.toBeInstanceOf(
      OrderItemError,
    );
    const bundle = { ...item, kind: 'bundle' as const, key: 'bundle:x' };
    await expect(createOrder(input({ items: [bundle] }), fast)).rejects.toThrow(
      /no longer available/,
    );
  });

  it('charges a gift card its own amount, and refuses one priced differently', async () => {
    const giftCard = {
      key: 'giftcard:1',
      kind: 'gift-card' as const,
      name: 'Gift card',
      image: '/x.svg',
      unitPrice: 1000,
      qty: 1,
      giftCard: {
        amount: 1000,
        recipientName: 'Riya',
        recipientEmail: 'riya@example.com',
        deliveryDate: '2026-12-25',
      },
    };
    const order = await createOrder(input({ items: [giftCard] }), fast);
    expect(order).toMatchObject({ subtotal: 1000, shipping: 0, total: 1000 }); // gift cards ship free
    expect(order.etaLabel).toBe('by email on 25 Dec 2026'); // not a shipping window

    const cheap = { ...giftCard, unitPrice: 1 };
    const error = await createOrder(input({ items: [cheap] }), fast).catch((e) => e);
    expect(error).toBeInstanceOf(PriceChangedError);
    expect(error.items[0].unitPrice).toBe(1000);

    // Nothing is delivered, so nobody can collect cash on delivery.
    await expect(
      createOrder(input({ items: [giftCard], paymentMethod: 'cod' }), fast),
    ).rejects.toThrow(/cannot be paid cash on delivery/);
  });
});

describe('bundles', () => {
  beforeEach(() => removeKey(STORAGE_KEYS.mockDb));

  const bridal = async () => bundleLine((await getBundle('bridal-trio'))!, await getProducts());
  // The Velvet Oxblood set inside The Bridal Trio: 12 in stock.
  const bridalOxblood: CartItem = {
    ...item,
    key: 'velvet-oxblood:set-velvet-oxblood:almond:medium:24-Nail Full Set',
    variantId: 'set-velvet-oxblood:almond:medium:24-Nail Full Set',
  };

  it('are priced from the catalogue, not the bag', async () => {
    const order = await createOrder(input({ items: [await bridal()] }), fast);
    expect(order.subtotal).toBe(3299);
    const cheap = { ...(await bridal()), unitPrice: 1 };
    const error = await createOrder(input({ items: [cheap] }), fast).catch((e) => e);
    expect(error).toBeInstanceOf(PriceChangedError);
    expect(error.items[0].unitPrice).toBe(3299);
  });

  it('take their sets from the same stock as single sets, both ways', async () => {
    await createOrder(input({ items: [{ ...(await bridal()), qty: 10 }] }), fast);
    await expect(
      createOrder(input({ items: [{ ...bridalOxblood, qty: 3 }] }), fast),
    ).rejects.toThrow(/Only 2 left/);

    await createOrder(input({ items: [{ ...bridalOxblood, qty: 2 }] }), fast);
    await expect(createOrder(input({ items: [await bridal()] }), fast)).rejects.toThrow(
      /The Bridal Trio is sold out/,
    );
  });

  it('every bundle points at real variants and saves money against its parts', async () => {
    for (const bundle of await getBundles()) {
      const parts = bundleVariants(bundle, await getProducts());
      const worth = parts.reduce((sum, p) => sum + p.product.price * p.qty, 0);
      expect(bundle.compareAtPrice).toBe(worth);
      expect(bundle.savings).toBe(worth - bundle.price);
      expect(bundle.savings).toBeGreaterThan(0);
      expect(bundleLine(bundle, await getProducts()).bundleItems).toHaveLength(parts.length);
    }
  });
});

describe('isRecentOrder', () => {
  it('shows an order for an hour only', () => {
    const order = { createdAt: '2026-12-14T09:00:00.000Z' } as Order;
    const at = (minutes: number) => Date.parse(order.createdAt) + minutes * 60_000;
    expect(isRecentOrder(order, at(59))).toBe(true);
    expect(isRecentOrder(order, at(60) - 1)).toBe(true);
    expect(isRecentOrder(order, at(60))).toBe(false); // the same boundary as msUntilOrderExpires
    expect(isRecentOrder(order, at(61))).toBe(false);
    expect(isRecentOrder(null, at(1))).toBe(false);
    expect(isRecentOrder(order, at(-5))).toBe(false); // created "in the future": the clock moved
  });
});
