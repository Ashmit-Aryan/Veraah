import { afterEach, describe, expect, it } from 'vitest';
import { discounts } from '../src/data/discounts';
import {
  addBusinessDays,
  calculateTotals,
  deliveryWindowLabel,
  estimateDeliveryForPin,
  evaluateDiscount,
} from '../src/lib/pricing';
import type { CartItem } from '../src/lib/schemas';

const line = (price: number, qty = 1, kind: CartItem['kind'] = 'variant'): CartItem => ({
  key: `${kind}:${price}:${qty}`,
  kind,
  name: 'Item',
  image: '/x.svg',
  unitPrice: price,
  qty,
});

describe('shipping, COD and totals', () => {
  it('charges ₹79 below the ₹1,499 threshold and is free at it', () => {
    expect(calculateTotals({ items: [line(1498)] }).shipping).toBe(79);
    expect(calculateTotals({ items: [line(1499)] }).shipping).toBe(0);
    expect(calculateTotals({ items: [line(1499)] }).freeShippingRemaining).toBe(0);
    expect(calculateTotals({ items: [line(1000)] }).freeShippingRemaining).toBe(499);
  });

  it('express replaces standard at a flat ₹149, even above the threshold', () => {
    expect(calculateTotals({ items: [line(2000)], shippingMethod: 'express' }).shipping).toBe(149);
  });

  it('adds ₹50 for COD only', () => {
    const base = { items: [line(1499)] };
    expect(calculateTotals({ ...base, paymentMethod: 'cod' }).total).toBe(1549);
    expect(calculateTotals({ ...base, paymentMethod: 'upi' }).total).toBe(1499);
  });

  it('a bag of only gift cards has nothing left to unlock; an empty bag still does', () => {
    expect(calculateTotals({ items: [line(2000, 1, 'gift-card')] }).freeShippingRemaining).toBe(0);
    expect(calculateTotals({ items: [] }).freeShippingRemaining).toBe(1499);
  });

  it('ships gift-card-only carts free and ignores gift cards for the threshold', () => {
    expect(
      calculateTotals({ items: [line(2000, 1, 'gift-card')], shippingMethod: 'express' }).shipping,
    ).toBe(0);
    const mixed = calculateTotals({ items: [line(1000), line(1000, 1, 'gift-card')] });
    expect(mixed.shipping).toBe(79);
    expect(mixed.subtotal).toBe(2000);
  });

  it('computes total = subtotal − discount + shipping + COD', () => {
    const t = calculateTotals({ items: [line(1000)], promoCode: 'veraah10', paymentMethod: 'cod' });
    expect(t).toMatchObject({
      subtotal: 1000,
      discount: 100,
      shipping: 79,
      codFee: 50,
      total: 1029,
    });
    expect(t.discountLabel).toBe('10% off');
  });
});

describe('promo codes', () => {
  it('VERAAH10 needs ₹999 and rounds to whole rupees', () => {
    expect(evaluateDiscount('VERAAH10', [line(998)])).toMatchObject({ ok: false });
    expect(evaluateDiscount('VERAAH10', [line(999)])).toMatchObject({ ok: true, discount: 100 }); // 99.9
    expect(evaluateDiscount(' veraah10 ', [line(1299)])).toMatchObject({ ok: true, discount: 130 }); // 129.9
  });

  it('VELVET250 is ₹250 off from ₹1,999 and never exceeds the subtotal', () => {
    expect(evaluateDiscount('VELVET250', [line(1998)])).toMatchObject({ ok: false });
    expect(evaluateDiscount('VELVET250', [line(1999)])).toMatchObject({ ok: true, discount: 250 });
  });

  it('never discounts gift cards, and they do not count towards a minimum order', () => {
    const gift = line(10000, 1, 'gift-card');
    expect(evaluateDiscount('VERAAH10', [gift])).toMatchObject({ ok: false });
    expect(evaluateDiscount('VERAAH10', [line(500), gift])).toMatchObject({ ok: false });
    expect(evaluateDiscount('VERAAH10', [line(1000), gift])).toMatchObject({ discount: 100 });
  });

  it('rejects paused, unknown and empty codes with a readable message', () => {
    expect(evaluateDiscount('BRIDAL20', [line(5000, 1, 'bundle')])).toEqual({
      ok: false,
      error: 'BRIDAL20 isn’t active right now.',
    });
    expect(evaluateDiscount('NOPE', [line(2000)])).toMatchObject({ ok: false });
    expect(evaluateDiscount('  ', [line(2000)])).toEqual({
      ok: false,
      error: 'Enter a promo code.',
    });
  });

  it('reports the minimum-order gap and drops a saved code that no longer applies', () => {
    expect(evaluateDiscount('VERAAH10', [line(900)])).toEqual({
      ok: false,
      error: 'Add ₹99 more to use VERAAH10 (minimum order ₹999).',
    });
    const t = calculateTotals({ items: [line(900)], promoCode: 'VERAAH10' });
    expect(t.discount).toBe(0);
    expect(t.promoError).toMatch(/minimum order/);
  });
});

describe('delivery', () => {
  it('skips weekends when adding business days', () => {
    // Fri 18 Dec 2026 + 1 business day = Mon 21 Dec 2026
    expect(addBusinessDays(new Date('2026-12-18T10:00:00Z'), 1).toISOString().slice(0, 10)).toBe(
      '2026-12-21',
    );
  });

  it('counts business days on the India calendar', () => {
    // Ordered 01:00 Mon 14 Dec in India → dispatch Wed 16 Dec → +3..5 business days = Mon 21 .. Wed 23 Dec.
    // Counted on the UTC calendar (Sun 13 Dec evening) it would wrongly be 18 .. 22 Dec.
    expect(deliveryWindowLabel(new Date('2026-12-13T19:30:00Z'), 'standard')).toBe(
      '21 Dec 2026 – 23 Dec 2026',
    );
  });

  it('builds a delivery window after the 48 h dispatch', () => {
    // Order Mon 14 Dec → dispatch Wed 16 Dec → +3..5 business days = Mon 21 .. Wed 23 Dec
    expect(deliveryWindowLabel(new Date('2026-12-14T09:00:00Z'), 'standard')).toBe(
      '21 Dec 2026 – 23 Dec 2026',
    );
    expect(deliveryWindowLabel(new Date('2026-12-14T09:00:00Z'), 'express')).toBe(
      '17 Dec 2026 – 18 Dec 2026',
    );
  });

  it('validates PIN codes and marks 0/9 prefixes as unserviceable', () => {
    expect(estimateDeliveryForPin('40005')).toMatchObject({ ok: false });
    expect(estimateDeliveryForPin('400050')).toMatchObject({
      ok: true,
      serviceable: true,
      codAvailable: true,
    });
    expect(estimateDeliveryForPin('900001')).toMatchObject({ ok: true, serviceable: false });
  });
});

describe('promo start and end dates use India time', () => {
  afterEach(() => {
    const index = discounts.findIndex((d) => d.code === 'DATED');
    if (index >= 0) discounts.splice(index, 1);
  });

  const withDatedCode = () =>
    discounts.push({
      code: 'DATED',
      type: 'fixed',
      value: 100,
      minOrder: 0,
      appliesTo: 'all',
      status: 'active',
      startsAt: '2026-12-20',
      endsAt: '2026-12-31',
      description: 'test',
    });

  it('starts at midnight in India, not at 05:30', () => {
    withDatedCode();
    const items = [line(1000)];
    // 19:00 UTC on the 19th is 00:30 on the 20th in India.
    expect(evaluateDiscount('DATED', items, new Date('2026-12-19T19:00:00Z'))).toMatchObject({
      ok: true,
    });
    expect(evaluateDiscount('DATED', items, new Date('2026-12-19T17:00:00Z'))).toMatchObject({
      ok: false, // 22:30 on the 19th in India
    });
  });

  it('ends at midnight in India, not at 05:30 the next morning', () => {
    withDatedCode();
    const items = [line(1000)];
    expect(evaluateDiscount('DATED', items, new Date('2026-12-31T17:00:00Z'))).toMatchObject({
      ok: true, // 22:30 on the 31st in India
    });
    expect(evaluateDiscount('DATED', items, new Date('2026-12-31T19:00:00Z'))).toMatchObject({
      ok: false, // 00:30 on 1 Jan in India
    });
  });
});
