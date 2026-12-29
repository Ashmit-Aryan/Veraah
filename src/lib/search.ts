/**
 * Product search: every word in the query must appear somewhere in a
 * product's searchable text (name, colour, finish, shapes, collections, tags,
 * description). Name matches rank first. Pure, so it is shared by the island
 * and tests.
 */
import { withoutAccents } from '@/lib/format';
import type { Collection, Product } from '@/lib/schemas';

export const SEARCH_SORTS = ['relevance', 'price-asc', 'price-desc'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const SEARCH_SORT_LABELS: Record<SearchSort, string> = {
  relevance: 'Relevance',
  'price-asc': 'Price: Low to High',
  'price-desc': 'Price: High to Low',
};

export const POPULAR_SEARCHES = ['Oxblood', 'Swan pearl', 'French tips'] as const;

const words = (text: string) =>
  withoutAccents(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Words the query matches by prefix, so "pearl" finds "Pearl-glaze" and "french" finds "French Atelier". */
const matches = (queryWord: string, haystack: string[]) => {
  const stem = queryWord.length > 3 ? queryWord.replace(/s$/, '') : queryWord; // "tips" finds "tip"
  return haystack.some((w) => w.startsWith(stem));
};

export function searchProducts(
  products: Product[],
  collections: Collection[],
  query: string,
  sort: SearchSort = 'relevance',
): Product[] {
  const tokens = words(query);
  if (tokens.length === 0) return [];

  const collectionTitle = (slug: string) => collections.find((c) => c.slug === slug)?.title ?? '';
  const scored = products.flatMap((product, index) => {
    const name = words(product.name);
    const other = words(
      [
        product.colorFamily,
        product.finish,
        product.shapes.join(' '),
        product.collectionSlugs.map(collectionTitle).join(' '),
        product.tags.join(' '),
        product.eyebrow ?? '',
        product.shortDescription,
        product.description,
      ].join(' '),
    );
    if (!tokens.every((t) => matches(t, name) || matches(t, other))) return [];
    const score = tokens.reduce((total, t) => total + (matches(t, name) ? 3 : 1), 0);
    return [{ product, score, index }];
  });

  scored.sort((a, b) =>
    sort === 'price-asc'
      ? a.product.price - b.product.price
      : sort === 'price-desc'
        ? b.product.price - a.product.price
        : b.score - a.score || a.index - b.index,
  );
  return scored.map((entry) => entry.product);
}

/** Collections whose title matches the query, falling back to all of them. */
export function suggestCollections(collections: Collection[], query: string): Collection[] {
  const tokens = words(query);
  const hits = collections.filter((c) => tokens.some((t) => matches(t, words(c.title))));
  return hits.length > 0 ? hits : collections;
}
