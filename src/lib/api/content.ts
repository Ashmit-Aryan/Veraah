/** Editorial content services: Home (testimonials, Instagram grid) and the lookbook. */
import { testimonials, type Testimonial } from '@/data/testimonials';
import { instagramTiles, type InstagramTile } from '@/data/instagram';
import { looks, type Look } from '@/data/lookbook';
import type { Product } from '@/lib/schemas';
import { getProduct } from './catalog';

export type { Testimonial, InstagramTile, Look };

export async function getTestimonials(): Promise<Testimonial[]> {
  return testimonials;
}

export async function getInstagramTiles(): Promise<InstagramTile[]> {
  return instagramTiles;
}

/** Each look with the set it wears (throws at build time if a look names a missing set). */
export async function getLooks(): Promise<{ look: Look; product: Product }[]> {
  return Promise.all(
    looks.map(async (look) => {
      const product = await getProduct(look.productSlug);
      if (!product) throw new Error(`Lookbook: ${look.productSlug} is not in the catalogue`);
      return { look, product };
    }),
  );
}
