/** Hot drops on the home page: the products put on sale last. */
import type { Product } from '@/lib/schemas';

export const HOT_DROPS = 3;

/**
 * The newest first, by the day each was first on sale. One without that day (from before it was kept)
 * counts as the oldest; equal ones keep their catalogue order.
 */
export const hotDrops = (products: Product[], count = HOT_DROPS): Product[] =>
  products
    .map((product, place) => ({ product, place, day: product.publishedAt ?? '' }))
    .sort((a, b) => b.day.localeCompare(a.day) || a.place - b.place)
    .slice(0, count)
    .map(({ product }) => product);
