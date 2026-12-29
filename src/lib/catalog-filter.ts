/**
 * Pure catalogue filter / sort / paging / URL-sync helpers, shared by the
 * CatalogExplorer island and tests. Within one filter group the match is "any
 * of", across groups it is "all of".
 */
import { byNewest } from '@/lib/hot-drops';
import { inPriceRange, parsePriceRange, type PriceRange } from '@/lib/price-scale';
import { LENGTHS, SHAPES, type Length, type Product, type Shape } from '@/lib/schemas';

/** The shapes these products come in: the usual ones in their order, then the others by name. */
export function shapesOf(products: Product[]): Shape[] {
  const all = [...new Set(products.flatMap((p) => p.shapes))];
  const place = (shape: string) => {
    const i = (SHAPES as readonly string[]).indexOf(shape);
    return i === -1 ? SHAPES.length : i;
  };
  return all.sort((a, b) => place(a) - place(b) || a.localeCompare(b));
}

export const PAGE_SIZE = 6;

export const SORTS = ['featured', 'newest', 'price-asc', 'price-desc'] as const;
export type SortKey = (typeof SORTS)[number];

export const SORT_LABELS: Record<SortKey, string> = {
  featured: 'Featured',
  newest: 'Newest',
  'price-asc': 'Price: Low to High',
  'price-desc': 'Price: High to Low',
};

export type Category = Product['category'];

export interface CatalogFilters {
  category: Category;
  shapes: Shape[];
  lengths: Length[];
  colours: string[];
  finishes: string[];
  /** null: any price. */
  price: PriceRange | null;
  sort: SortKey;
}

export const emptyFilters = (category: Category = 'sets'): CatalogFilters => ({
  category,
  shapes: [],
  lengths: [],
  colours: [],
  finishes: [],
  price: null,
  sort: 'featured',
});

/** Number of active filters (sort and category excluded). */
export function activeFilterCount(f: CatalogFilters): number {
  return (
    f.shapes.length + f.lengths.length + f.colours.length + f.finishes.length + (f.price ? 1 : 0)
  );
}

export function filterProducts(products: Product[], f: CatalogFilters): Product[] {
  const hasAny = <T>(selected: T[], values: T[]) =>
    selected.length === 0 || selected.some((s) => values.includes(s));

  const matches = products.filter(
    (p) =>
      p.category === f.category &&
      hasAny(f.shapes, p.shapes) &&
      hasAny(f.lengths, p.lengths) &&
      hasAny(f.colours, [p.colorFamily]) &&
      hasAny(f.finishes, [p.finish]) &&
      (!f.price || inPriceRange(p.price, f.price)),
  );

  // Array.prototype.sort is stable, so equal keys keep catalogue order.
  const sorted = [...matches];
  if (f.sort === 'price-asc') sorted.sort((a, b) => a.price - b.price);
  if (f.sort === 'price-desc') sorted.sort((a, b) => b.price - a.price);
  if (f.sort === 'newest') {
    const isNew = (p: Product) => Number(p.tags.includes('new'));
    sorted.sort((a, b) => byNewest(a, b) || isNew(b) - isNew(a));
  }
  return sorted;
}

/* URL sync: ?category=tools&shape=almond,coffin&length=short&colour=rose&finish=glossy&price=800-2500&sort=price-asc */

const csv = <T extends string>(raw: string | null, allowed: readonly T[]): T[] =>
  (raw?.split(',') ?? []).filter((v): v is T => (allowed as readonly string[]).includes(v));

/** `products` say which colours and finishes there are; an old link may name one that is gone. */
export function filtersFromParams(params: URLSearchParams, products: Product[]): CatalogFilters {
  const sort = params.get('sort');
  return {
    category: params.get('category') === 'tools' ? 'tools' : 'sets',
    shapes: csv(params.get('shape'), shapesOf(products)),
    lengths: csv(params.get('length'), LENGTHS),
    colours: csv(
      params.get('colour'),
      products.map((p) => p.colorFamily),
    ),
    finishes: csv(
      params.get('finish'),
      products.map((p) => p.finish),
    ),
    price: parsePriceRange(params.get('price')),
    sort: SORTS.find((s) => s === sort) ?? 'featured',
  };
}

export function filtersToParams(f: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (f.category === 'tools') params.set('category', 'tools');
  if (f.shapes.length) params.set('shape', f.shapes.join(','));
  if (f.lengths.length) params.set('length', f.lengths.join(','));
  if (f.colours.length) params.set('colour', f.colours.join(','));
  if (f.finishes.length) params.set('finish', f.finishes.join(','));
  if (f.price) params.set('price', `${f.price.min}-${f.price.max}`);
  if (f.sort !== 'featured') params.set('sort', f.sort);
  return params;
}
