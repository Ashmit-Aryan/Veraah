import { beforeEach, describe, expect, it } from 'vitest';
import {
  DECLINED_CARD_LAST4,
  PaymentFailedError,
  createOrder,
  getOrder,
  getOrders,
} from '../src/lib/api/orders';
import type { CartItem, CheckoutInput } from '../src/lib/schemas';
import { STORAGE_KEYS, removeKey } from '../src/lib/storage';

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
        items: [{ ...item, unitPrice: 1000, qty: 2 }],
        promoCode: 'VERAAH10',
        paymentMethod: 'cod',
        paymentDetail: undefined,
        shippingMethod: 'express',
      }),
      fast,
    );
    // 2000 − 200 + 149 express + 50 COD
    expect(order).toMatchObject({
      discount: 200,
      shipping: 149,
      codFee: 50,
      total: 1999,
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
});
