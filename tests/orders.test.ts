import { describe, expect, it } from 'vitest';
import { bundleLine, bundleVariants, getBundles, getProducts } from '../src/lib/api/catalog';
import type { Order } from '../src/lib/schemas';
import { isRecentOrder } from '../src/stores/orders';

describe('bundles', () => {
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
    expect(isRecentOrder(order, at(-5))).toBe(true); // the phone's clock is behind the server's
    expect(isRecentOrder(order, at(-61))).toBe(false);
  });
});
