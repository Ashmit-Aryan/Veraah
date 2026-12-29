/** Hot drops on the home page: the products put on sale last. */
import type { Product } from '@/lib/schemas';

const HOT_DROPS = 3;

/**
 * For sorting: the newest first, by the day each was first on sale. One without that day (from before it
 * was kept) counts as the oldest; equal ones keep their catalogue order.
 */
export const byNewest = (a: Product, b: Product) =>
  (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');

export const hotDrops = (products: Product[], count = HOT_DROPS): Product[] =>
  [...products].sort(byNewest).slice(0, count);
