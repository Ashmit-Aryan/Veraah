import { describe, expect, it } from 'vitest';
import { collections } from '../src/data/collections';
import { products } from '../src/data/products';
import { searchProducts, suggestCollections } from '../src/lib/search';

const find = (q: string, sort?: 'relevance' | 'price-asc' | 'price-desc') =>
  searchProducts(products, collections, q, sort).map((p) => p.slug);

describe('searchProducts', () => {
  it('ranks name matches first and includes collection matches', () => {
    expect(find('oxblood')).toEqual([
      'velvet-oxblood',
      'rose-wax-french',
      'champagne-silk',
      'atelier-keepsake',
    ]);
  });

  it('requires every word and matches by prefix, case-insensitively', () => {
    expect(find('SWAN pearl')).toContain('swan-lake-pearl');
    expect(find('pearl glaze')).toEqual(['swan-lake-pearl', 'lavender-mist']);
    expect(find('french tips')).toEqual(['rose-wax-french']);
    expect(find('velvet marble')).toEqual([]);
    expect(find('french')).toContain('rose-wax-french');
  });

  it('finds a name with an accent, typed with or without it', () => {
    const rose = { ...products[0]!, slug: 'rose-gold', name: 'Rosé Gold' };
    for (const query of ['rose gold', 'rosé', 'ROSÉ GOLD'])
      expect(searchProducts([rose], [], query)).toEqual([rose]);
  });

  it('returns nothing for an empty or symbol-only query', () => {
    expect(find('')).toEqual([]);
    expect(find('  !! ')).toEqual([]);
  });

  it('sorts by price when asked', () => {
    expect(find('oxblood', 'price-asc')[0]).toBe('rose-wax-french');
    expect(find('oxblood', 'price-desc')[0]).toBe('atelier-keepsake');
  });

  it('suggests the matching collection, or all three when none match', () => {
    expect(suggestCollections(collections, 'swan').map((c) => c.slug)).toEqual(['swan-lake-pearl']);
    expect(suggestCollections(collections, 'zzz')).toHaveLength(3);
  });
});
