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

  it('applies price buckets with an exclusive upper bound', () => {
    expect(run({ price: 'under-1200' })).toEqual(['swan-lake-pearl', 'rose-wax-french']); // 1199, 1099
    expect(run({ price: '1200-1399' })).toEqual([
      'velvet-oxblood',
      'champagne-silk',
      'lavender-mist',
    ]);
    expect(run({ price: '1400-up' })).toEqual(['atelier-keepsake']);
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
      price: 'under-1200',
      sort: 'price-asc',
    };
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

  it('counts active filters without sort or category', () => {
    expect(activeFilterCount({ ...emptyFilters('tools'), sort: 'price-asc' })).toBe(0);
    expect(
      activeFilterCount({ ...emptyFilters(), shapes: ['almond', 'oval'], price: '1400-up' }),
    ).toBe(3);
  });
});
