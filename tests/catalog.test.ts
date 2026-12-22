import { describe, expect, it } from 'vitest';
import { products } from '../src/data/products';
import { collections } from '../src/data/collections';
import { collectionSchema, productSchema } from '../src/lib/schemas';
import { getProducts } from '../src/lib/api/catalog';

const slugs = (list: { slug: string }[]) => list.map((item) => item.slug);

describe('catalogue data', () => {
  it('validates every product and collection against its schema', () => {
    for (const product of products) expect(productSchema.parse(product)).toBeTruthy();
    for (const collection of collections) expect(collectionSchema.parse(collection)).toBeTruthy();
  });

  it('seeds 6 sets and 4 tools (PLAN §8.2)', () => {
    expect(products.filter((p) => p.category === 'sets')).toHaveLength(6);
    expect(products.filter((p) => p.category === 'tools')).toHaveLength(4);
  });

  it('generates one variant per shape × length × size with unique ids and SKUs', () => {
    for (const p of products) {
      expect(p.variants).toHaveLength(p.shapes.length * p.lengths.length * p.sizeSets.length);
    }
    const variants = products.flatMap((p) => p.variants);
    expect(new Set(variants.map((v) => v.id)).size).toBe(variants.length);
    expect(new Set(variants.map((v) => v.sku)).size).toBe(variants.length);
  });
});

describe('getProducts', () => {
  it('returns the four Home bestsellers in catalogue order', async () => {
    expect(slugs(await getProducts({ tags: ['bestseller'], limit: 4 }))).toEqual([
      'velvet-oxblood',
      'swan-lake-pearl',
      'rose-wax-french',
      'champagne-silk',
    ]);
  });

  it('filters by collection membership and category', async () => {
    expect(slugs(await getProducts({ collection: 'evening-oxblood' }))).toEqual([
      'velvet-oxblood',
      'rose-wax-french',
      'champagne-silk',
      'atelier-keepsake',
    ]);
    expect(await getProducts({ category: 'tools' })).toHaveLength(4);
    expect(await getProducts({ tags: ['sale', 'new'] })).toHaveLength(0);
  });
});

describe('product data', () => {
  it('does not share arrays or detail objects between products', () => {
    const seen = new Set<object>();
    for (const product of products) {
      for (const shared of [
        product.details,
        product.shapes,
        product.lengths,
        product.sizeSets,
        product.tags,
        product.collectionSlugs,
      ]) {
        expect(seen.has(shared)).toBe(false);
        seen.add(shared);
      }
    }
  });

  it('types no fee or dispatch time into a product: those are settings', () => {
    for (const { details } of products) expect(JSON.stringify(details)).not.toMatch(/₹|\d hours/);
  });

  it('gives made-to-order and 24-pack products their own details', () => {
    const bySlug = (slug: string) => products.find((p) => p.slug === slug)!;
    expect(bySlug('atelier-keepsake').details.shipping).toMatch(/made to order/i);
    expect(bySlug('velvet-oxblood').details.shipping).toBeUndefined(); // sent as usual
    expect(bySlug('adhesive-tabs-24').details.inTheBox).toMatch(/24/);
  });
});
