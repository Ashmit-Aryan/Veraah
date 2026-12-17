import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { storeConfig } from '../src/data/store-config';
import { formatINR } from '../src/lib/format';
import { APPLY_STEPS, REMOVE_STEPS } from '../src/lib/guide';
import { DAMAGED_REMEDY, POLICIES } from '../src/lib/policies';
import { MEASURE_STEPS, SIZE_CHART } from '../src/lib/sizing';

const textOf = (slug: string) => {
  const policy = POLICIES.find((p) => p.slug === slug)!;
  return policy.sections.flatMap((s) => [...s.paragraphs, ...(s.list ?? [])]).join('\n');
};

describe('size chart', () => {
  it('has sizes 0 to 9 in order, each 1 mm narrower than the last', () => {
    expect(SIZE_CHART.map((row) => row.size)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const widths = SIZE_CHART.map((row) => row.widthMm);
    // Even 1 mm steps, so a measured width always has one closest size.
    expect(widths).toEqual([18, 17, 16, 15, 14, 13, 12, 11, 10, 9]);
  });
});

describe('illustrated steps', () => {
  it('has 3 measuring steps and 6 + 6 apply and remove steps, each with an image on disk', () => {
    expect(MEASURE_STEPS).toHaveLength(3);
    expect(APPLY_STEPS).toHaveLength(6);
    expect(REMOVE_STEPS).toHaveLength(6);
    for (const step of [...MEASURE_STEPS, ...APPLY_STEPS, ...REMOVE_STEPS]) {
      expect(existsSync(`public${step.image}`), step.image).toBe(true);
      expect(step.title.length).toBeGreaterThan(0);
    }
  });
});

describe('policy pages', () => {
  it('has the four policies, each with unique section ids and text', () => {
    expect(POLICIES.map((p) => p.slug)).toEqual([
      'shipping-policy',
      'returns-policy',
      'privacy-policy',
      'terms-of-service',
    ]);
    for (const policy of POLICIES) {
      const ids = policy.sections.map((s) => s.id);
      expect(new Set(ids).size, policy.slug).toBe(ids.length);
      expect(policy.sections.length, policy.slug).toBeGreaterThanOrEqual(5);
    }
  });

  it('states the same fees, times and windows that checkout uses', () => {
    const { shipping, returns } = storeConfig.policies;
    const text = textOf('shipping-policy');
    for (const amount of [
      shipping.standardFee,
      shipping.freeShippingThreshold,
      shipping.expressFee,
      shipping.codFee,
    ]) {
      expect(text).toContain(formatINR(amount));
    }
    expect(text).toContain(`${shipping.dispatchWindowHours} hours`);
    expect(text).toContain(`${shipping.standardEtaDays.min} to ${shipping.standardEtaDays.max}`);

    const returnsText = textOf('returns-policy');
    expect(returnsText).toContain(`${returns.windowDays} days`);
    expect(returnsText).toContain(returns.refundTimeline);
    expect(returnsText).toContain(`${returns.pickupWindowHours} hours`);
  });

  it('makes the same promise for a damaged set on the shipping and returns pages', () => {
    expect(textOf('shipping-policy')).toContain(DAMAGED_REMEDY);
    expect(textOf('returns-policy')).toContain(DAMAGED_REMEDY);
  });
});
