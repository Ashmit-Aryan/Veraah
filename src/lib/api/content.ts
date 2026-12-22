/** Editorial content services: the Home Instagram grid and the lookbook. */
import { instagramTiles, type InstagramTile } from '@/data/instagram';
import { looks, type Look } from '@/data/lookbook';
import { findProduct } from '@/lib/product-options';
import type { Product } from '@/lib/schemas';
import { getProducts } from './catalog';

export type { InstagramTile, Look };

export async function getInstagramTiles(): Promise<InstagramTile[]> {
  return instagramTiles;
}

/** Each look with the set it wears. A look whose set is not on sale is left out. */
export async function getLooks(): Promise<{ look: Look; product: Product }[]> {
  const products = await getProducts();
  return looks.flatMap((look) => {
    const product = findProduct(products, look.productSlug);
    return product ? [{ look, product }] : [];
  });
}
