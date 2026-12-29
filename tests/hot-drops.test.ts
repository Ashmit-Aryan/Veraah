import { describe, expect, it } from 'vitest';
import { products } from '../src/data/products';
import { hotDrops } from '../src/lib/hot-drops';

const on = (slug: string, publishedAt?: string) => ({
  ...products.find((p) => p.slug === slug)!,
  publishedAt,
});

describe('hotDrops', () => {
  it('gives the three put on sale last, newest first', () => {
    const shop = [
      on('velvet-oxblood', '2026-10-01T00:00:00.000Z'),
      on('champagne-silk', '2026-12-20T00:00:00.000Z'),
      on('swan-lake-pearl'), // from before the day was kept
      on('sizing-kit', '2026-12-28T00:00:00.000Z'),
      on('rose-wax-french', '2026-11-05T00:00:00.000Z'),
    ];
    expect(hotDrops(shop).map((p) => p.slug)).toEqual([
      'sizing-kit',
      'champagne-silk',
      'rose-wax-french',
    ]);
  });

  it('keeps the catalogue order when the days are the same or missing', () => {
    const shop = [on('velvet-oxblood'), on('champagne-silk'), on('swan-lake-pearl')];
    expect(hotDrops(shop, 2).map((p) => p.slug)).toEqual(['velvet-oxblood', 'champagne-silk']);
    expect(hotDrops([])).toEqual([]);
  });
});
