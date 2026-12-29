import { describe, expect, it } from 'vitest';
import {
  PRICE_MAX,
  PRICE_STOPS,
  nearestThumb,
  parsePriceRange,
  priceRange,
  priceRangeLabel,
  stopFor,
} from '../src/lib/price-scale';

describe('the stops of the price slider', () => {
  it('goes from ₹0 to ₹50,000 in steps that grow with the price', () => {
    expect(PRICE_STOPS[0]).toBe(0);
    expect(PRICE_STOPS.at(-1)).toBe(PRICE_MAX);
    expect(PRICE_MAX).toBe(50_000);
    PRICE_STOPS.slice(1).forEach((price, i) => {
      const step = price <= 5000 ? 100 : price <= 10_000 ? 500 : 2500;
      expect(price - PRICE_STOPS[i]!, `the step up to ${price}`).toBe(step);
    });
    expect(PRICE_STOPS).toHaveLength(77);
  });

  it('finds the stop of a price, or the nearest one', () => {
    for (const [stop, price] of PRICE_STOPS.entries()) expect(stopFor(price)).toBe(stop);
    expect(PRICE_STOPS[stopFor(1199)]).toBe(1200);
    expect(PRICE_STOPS[stopFor(11_000)]).toBe(10_000);
    expect(PRICE_STOPS[stopFor(-5)]).toBe(0);
    expect(PRICE_STOPS[stopFor(1_000_000)]).toBe(PRICE_MAX);
  });
});

describe('which thumb a tap on the line moves', () => {
  it('takes the nearest, and on a tie the one that can go there', () => {
    expect(nearestThumb([10, 40], 12)).toBe(0);
    expect(nearestThumb([10, 40], 70)).toBe(1);
    expect(nearestThumb([20, 20], 5)).toBe(0);
    expect(nearestThumb([20, 20], 30)).toBe(1);
  });
});

describe('a price range', () => {
  it('is none when it leaves nothing out', () => {
    expect(priceRange(0, PRICE_MAX)).toBeNull();
    expect(priceRange(0, 80_000)).toBeNull();
    expect(priceRange(800, 2500)).toEqual({ min: 800, max: 2500 });
    expect(priceRange(800, 80_000)).toEqual({ min: 800, max: PRICE_MAX });
  });

  it('is written in rupees, with a + at the top end', () => {
    expect(priceRangeLabel({ min: 800, max: 2500 })).toBe('₹800 – ₹2,500');
    expect(priceRangeLabel({ min: 800, max: PRICE_MAX })).toBe('₹800 – ₹50,000+');
    expect(priceRangeLabel(null)).toBe('₹0 – ₹50,000+');
  });

  it('is read from a link, also from one shared before the slider', () => {
    expect(parsePriceRange('800-2500')).toEqual({ min: 800, max: 2500 });
    expect(parsePriceRange('800-50000')).toEqual({ min: 800, max: PRICE_MAX });
    // Under ₹1,200, so a set of exactly ₹1,200 stays out, as before.
    expect(parsePriceRange('under-1200')).toEqual({ min: 0, max: 1199 });
    expect(parsePriceRange('1200-1399')).toEqual({ min: 1200, max: 1399 });
    expect(parsePriceRange('1400-up')).toEqual({ min: 1400, max: PRICE_MAX });
  });

  it('ignores what makes no sense', () => {
    for (const junk of [
      null,
      '',
      'free',
      '-',
      '800-',
      '-2500',
      '2500-800',
      '-5-100',
      '8e2-2500',
      '1.5-20',
      '60000-70000',
      '800-2500-9000',
      '0-50000',
      'constructor',
    ]) {
      expect(parsePriceRange(junk), String(junk)).toBeNull();
    }
  });
});
