import { describe, expect, it } from 'vitest';
import { products } from '../src/data/products';
import {
  PAGE_SIZE,
  activeFilterCount,
  emptyFilters,
  filterProducts,
  filtersFromParams,
  filtersToParams,
  type CatalogFilters,
} from '../src/lib/catalog-filter';

const run = (patch: Partial<CatalogFilters>) =>
  filterProducts(products, { ...emptyFilters(), ...patch }).map((p) => p.slug);

describe('filterProducts', () => {
  it('shows the six nail sets by default and the four tools for category=tools', () => {
    expect(run({})).toHaveLength(6);
    expect(run({ category: 'tools' })).toHaveLength(4);
  });

  it('ORs within a group and ANDs across groups', () => {
    expect(run({ shapes: ['square'] })).toEqual(['velvet-oxblood', 'champagne-silk']);
    expect(run({ shapes: ['square', 'squoval'] })).toEqual([
      'velvet-oxblood',
      'swan-lake-pearl',
      'champagne-silk',
      'lavender-mist',
    ]);
    expect(run({ shapes: ['square'], finishes: ['cat-eye'] })).toEqual(['champagne-silk']);
    expect(run({ shapes: ['square'], colours: ['lavender'] })).toEqual([]);
  });

  it('keeps prices from the lowest to the highest, both included', () => {
    expect(run({ price: { min: 0, max: 1199 } })).toEqual(['swan-lake-pearl', 'rose-wax-french']); // 1199, 1099
    expect(run({ price: { min: 1199, max: 1299 } })).toEqual([
      'velvet-oxblood',
      'swan-lake-pearl',
      'lavender-mist',
    ]);
    expect(run({ category: 'tools', price: { min: 0, max: 100 } })).toHaveLength(1); // 99
  });

  it('leaves out nothing at the top end, also not what is dearer than ₹50,000', () => {
    const crown = { ...products[0]!, slug: 'crown', price: 75_000 };
    const upTo = (max: number) =>
      filterProducts([crown], { ...emptyFilters(), price: { min: 1400, max } });
    expect(upTo(50_000)).toEqual([crown]);
    expect(upTo(47_500)).toEqual([]);
  });

  it('sorts by price, puts new sets first, and keeps catalogue order for ties', () => {
    expect(run({ sort: 'price-asc' })[0]).toBe('rose-wax-french');
    expect(run({ sort: 'price-desc' })[0]).toBe('atelier-keepsake');
    expect(run({ sort: 'newest' })).toEqual([
      'velvet-oxblood',
      'lavender-mist',
      'atelier-keepsake',
      'swan-lake-pearl',
      'rose-wax-french',
      'champagne-silk',
    ]);
  });

  it('sorts by the day a set was first on sale, however many are marked new', () => {
    const on = (slug: string, publishedAt: string) => ({
      ...products[0]!,
      slug,
      publishedAt,
      tags: ['new' as const],
    });
    const shop = [on('older', '2026-12-01T00:00:00Z'), on('latest', '2026-12-28T00:00:00Z')];
    const sorted = filterProducts(shop, { ...emptyFilters(), sort: 'newest' });
    expect(sorted.map((p) => p.slug)).toEqual(['latest', 'older']);
  });

  it('pages at PAGE_SIZE', () => {
    expect(PAGE_SIZE).toBe(6);
  });
});

describe('URL sync', () => {
  it('round-trips filters and drops unknown values', () => {
    const filters: CatalogFilters = {
      category: 'sets',
      shapes: ['almond', 'coffin'],
      lengths: ['short'],
      colours: ['rose'],
      finishes: ['glossy'],
      price: { min: 800, max: 2500 },
      sort: 'price-asc',
    };
    expect(filtersToParams(filters).get('price')).toBe('800-2500');
    expect(filtersFromParams(filtersToParams(filters), products)).toEqual(filters);

    const messy = filtersFromParams(
      new URLSearchParams(
        'shape=almond,hexagon&colour=deleted&price=free&sort=chaos&category=nope',
      ),
      products,
    );
    expect(messy).toEqual({ ...emptyFilters(), shapes: ['almond'] });
    expect(filtersToParams(emptyFilters()).toString()).toBe('');
  });

  it('still opens links with the old price choices', () => {
    const slugs = (price: string) => {
      const filters = filtersFromParams(new URLSearchParams({ price }), products);
      return filterProducts(products, filters).map((p) => p.slug);
    };
    expect(slugs('under-1200')).toEqual(['swan-lake-pearl', 'rose-wax-french']);
    expect(slugs('1200-1399')).toEqual(['velvet-oxblood', 'champagne-silk', 'lavender-mist']);
    expect(slugs('1400-up')).toEqual(['atelier-keepsake']);
  });

  it('counts active filters without sort or category', () => {
    expect(activeFilterCount({ ...emptyFilters('tools'), sort: 'price-asc' })).toBe(0);
    expect(
      activeFilterCount({
        ...emptyFilters(),
        shapes: ['almond', 'oval'],
        price: { min: 1400, max: 50_000 },
      }),
    ).toBe(3);
  });
});
