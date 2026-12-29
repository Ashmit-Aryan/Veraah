/** What the owner writes and shows: the Journal, the lookbook and the Instagram tiles on Home. */
import { z } from 'zod';
import { findProduct } from '@/lib/product-options';
import {
  instagramTileSchema,
  lookSchema,
  postSchema,
  sizeChartSchema,
  type Look,
  type Product,
} from '@/lib/schemas';
import { getProducts } from './catalog';
import { request } from './http';

/** The published posts, newest first. */
export const getPosts = () => request('posts', z.array(postSchema));

export const getInstagramTiles = () => request('instagram', z.array(instagramTileSchema));

export const getSizeCharts = () => request('size-charts', z.array(sizeChartSchema));

/** Each look with the set it wears. A look whose set is not on sale is left out. */
export async function getLooks(): Promise<{ look: Look; product: Product }[]> {
  const [looks, products] = await Promise.all([
    request('lookbook', z.array(lookSchema)),
    getProducts(),
  ]);
  return looks.flatMap((look) => {
    const product = findProduct(products, look.productSlug);
    return product ? [{ look, product }] : [];
  });
}
