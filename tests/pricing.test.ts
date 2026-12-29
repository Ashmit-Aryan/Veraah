import { describe, expect, it } from 'vitest';
import { discounts } from '../src/data/discounts';
import { storeConfig } from '../src/data/store-config';
import {
  addBusinessDays,
  calculateTotals,
  deliveryWindowLabel,
  estimateDeliveryForPin,
  evaluateDiscount,
} from '../src/lib/pricing';
import type { CartItem, Discount } from '../src/lib/schemas';

const { shipping } = storeConfig.policies;
const rules = { discounts, shipping };

const line = (price: number, qty = 1, kind: CartItem['kind'] = 'variant'): CartItem => ({
  key: `${kind}:${price}:${qty}`,
  kind,
  name: 'Item',
  image: '/x.svg',
  unitPrice: price,
  qty,
});

describe('shipping and totals', () => {
  it('charges ₹100 below the ₹1,499 threshold and is free at it', () => {
    expect(calculateTotals({ rules, items: [line(1498)] }).shipping).toBe(100);
    expect(calculateTotals({ rules, items: [line(1499)] }).shipping).toBe(0);
    expect(calculateTotals({ rules, items: [line(1499)] }).freeShippingRemaining).toBe(0);
    expect(calculateTotals({ rules, items: [line(1000)] }).freeShippingRemaining).toBe(499);
  });

  it('a bag of only gift cards has nothing left to unlock; an empty bag still does', () => {
    expect(
      calculateTotals({ rules, items: [line(2000, 1, 'gift-card')] }).freeShippingRemaining,
    ).toBe(0);
    expect(calculateTotals({ rules, items: [] }).freeShippingRemaining).toBe(1499);
  });

  it('ships gift-card-only carts free and ignores gift cards for the threshold', () => {
    expect(calculateTotals({ rules, items: [line(2000, 1, 'gift-card')] }).shipping).toBe(0);
    const mixed = calculateTotals({ rules, items: [line(1000), line(1000, 1, 'gift-card')] });
    expect(mixed.shipping).toBe(100);
    expect(mixed.subtotal).toBe(2000);
  });

  it('computes total = subtotal − discount + shipping', () => {
    const t = calculateTotals({
      rules,
      items: [line(1000)],
      promoCode: 'veraah10',
    });
    expect(t).toMatchObject({
      subtotal: 1000,
      discount: 100,
      shipping: 100,
      total: 1000,
    });
    expect(t.discountLabel).toBe('10% off');
  });
});

describe('promo codes', () => {
  it('VERAAH10 needs ₹599 and rounds to whole rupees', () => {
    expect(evaluateDiscount('VERAAH10', [line(598)], discounts)).toMatchObject({ ok: false });
    expect(evaluateDiscount('VERAAH10', [line(599)], discounts)).toMatchObject({
      ok: true,
      discount: 60,
    }); // 59.9
    expect(evaluateDiscount(' veraah10 ', [line(1299)], discounts)).toMatchObject({
      ok: true,
      discount: 130,
    }); // 129.9
  });

  it('VERAAH10 is only for a first order', () => {
    const items = [line(1000)];
    expect(evaluateDiscount('VERAAH10', items, discounts, true)).toEqual({
      ok: false,
      error: 'VERAAH10 is only for your first order.',
    });
    expect(evaluateDiscount('VELVET250', [line(2000)], discounts, true).ok).toBe(true);
    const again = calculateTotals({ rules, items, promoCode: 'VERAAH10', orderedBefore: true });
    expect(again).toMatchObject({ discount: 0, promoError: expect.stringMatching(/first order/) });
  });

  it('every code works once per customer, before anything else is asked of the bag', () => {
    const error = 'You have already used VELVET250. Each code works once per customer.';
    const totals = (usedCodes: string[], items = [line(2000)]) =>
      calculateTotals({ rules, items, promoCode: ' velvet250 ', orderedBefore: true, usedCodes });
    expect(totals(['VERAAH10'])).toMatchObject({ discount: 250, promoError: null });
    expect(totals(['VERAAH10', 'VELVET250'])).toMatchObject({
      discount: 0,
      total: 2000,
      promoError: error,
    });
    expect(totals(['VELVET250'], [line(100)]).promoError).toBe(error);
    // A first-order code has its own words for it.
    const first = calculateTotals({
      rules,
      items: [line(1000)],
      promoCode: 'VERAAH10',
      orderedBefore: true,
      usedCodes: ['VERAAH10'],
    });
    expect(first.promoError).toBe('VERAAH10 is only for your first order.');
  });

  it('VELVET250 is ₹250 off from ₹1,999 and never exceeds the subtotal', () => {
    expect(evaluateDiscount('VELVET250', [line(1998)], discounts)).toMatchObject({ ok: false });
    expect(evaluateDiscount('VELVET250', [line(1999)], discounts)).toMatchObject({
      ok: true,
      discount: 250,
    });
  });

  it('never discounts gift cards, and they do not count towards a minimum order', () => {
    const gift = line(10000, 1, 'gift-card');
    expect(evaluateDiscount('VERAAH10', [gift], discounts)).toMatchObject({ ok: false });
    expect(evaluateDiscount('VERAAH10', [line(500), gift], discounts)).toMatchObject({ ok: false });
    expect(evaluateDiscount('VERAAH10', [line(1000), gift], discounts)).toMatchObject({
      discount: 100,
    });
  });

  it('rejects paused, unknown and empty codes with a readable message', () => {
    expect(evaluateDiscount('BRIDAL20', [line(5000, 1, 'bundle')], discounts)).toEqual({
      ok: false,
      error: 'BRIDAL20 isn’t active right now.',
    });
    expect(evaluateDiscount('NOPE', [line(2000)], discounts)).toMatchObject({ ok: false });
    expect(evaluateDiscount('  ', [line(2000)], discounts)).toEqual({
      ok: false,
      error: 'Enter a promo code.',
    });
  });

  it('reports the minimum-order gap and drops a saved code that no longer applies', () => {
    expect(evaluateDiscount('VERAAH10', [line(500)], discounts)).toEqual({
      ok: false,
      error: 'Add ₹99 more to use VERAAH10 (minimum order ₹599).',
    });
    const t = calculateTotals({ rules, items: [line(500)], promoCode: 'VERAAH10' });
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

  it('adds the days to make it and the days on the way, on the India calendar', () => {
    // Monday 14 Dec: 3 + 3 business days later is 22 Dec, and 5 + 5 is 28 Dec.
    const label = '22 Dec 2026 – 28 Dec 2026';
    expect(deliveryWindowLabel(new Date('2026-12-14T09:00:00Z'), shipping)).toBe(label);
    // 01:00 on Monday in India is still Sunday in UTC.
    expect(deliveryWindowLabel(new Date('2026-12-13T19:30:00Z'), shipping)).toBe(label);
  });

  it('validates PIN codes and marks 0/9 prefixes as unserviceable', () => {
    expect(estimateDeliveryForPin('40005', shipping)).toMatchObject({ ok: false });
    expect(estimateDeliveryForPin('400050', shipping)).toMatchObject({
      ok: true,
      serviceable: true,
    });
    // The courier's own answer wins over the guess, both ways.
    expect(estimateDeliveryForPin('400050', shipping, false)).toMatchObject({ serviceable: false });
    expect(estimateDeliveryForPin('900001', shipping, true)).toMatchObject({ serviceable: true });
    expect(estimateDeliveryForPin('900001', shipping)).toMatchObject({
      ok: true,
      serviceable: false,
    });
  });
});

describe('promo start and end dates use India time', () => {
  const dated: Discount = {
    code: 'DATED',
    type: 'fixed',
    value: 100,
    minOrder: 0,
    appliesTo: 'all',
    firstOrder: false,
    status: 'active',
    startsAt: '2026-12-20',
    endsAt: '2026-12-31',
    description: 'test',
  };
  const withDated = [...discounts, dated];

  it('starts at midnight in India, not at 05:30', () => {
    const items = [line(1000)];
    // 19:00 UTC on the 19th is 00:30 on the 20th in India.
    expect(
      evaluateDiscount('DATED', items, withDated, false, new Date('2026-12-19T19:00:00Z')),
    ).toMatchObject({
      ok: true,
    });
    expect(
      evaluateDiscount('DATED', items, withDated, false, new Date('2026-12-19T17:00:00Z')),
    ).toMatchObject({
      ok: false, // 22:30 on the 19th in India
    });
  });

  it('ends at midnight in India, not at 05:30 the next morning', () => {
    const items = [line(1000)];
    expect(
      evaluateDiscount('DATED', items, withDated, false, new Date('2026-12-31T17:00:00Z')),
    ).toMatchObject({
      ok: true, // 22:30 on the 31st in India
    });
    expect(
      evaluateDiscount('DATED', items, withDated, false, new Date('2026-12-31T19:00:00Z')),
    ).toMatchObject({
      ok: false, // 00:30 on 1 Jan in India
    });
  });
});

describe('rules come from the caller, not from bundled data', () => {
  it('prices with the settings and codes it is given', () => {
    const items = [line(1000)];
    const own = {
      discounts: [{ ...discounts[0]!, code: 'ONLYHERE' }],
      shipping: { ...shipping, freeShippingThreshold: 900 },
    };
    // Free from ₹900 under these settings (₹100 under the shop's own ₹1,499).
    expect(calculateTotals({ items, rules: own }).shipping).toBe(0);
    expect(evaluateDiscount('ONLYHERE', items, own.discounts)).toMatchObject({ ok: true });
    expect(evaluateDiscount('VERAAH10', items, own.discounts)).toMatchObject({ ok: false });
  });
});
