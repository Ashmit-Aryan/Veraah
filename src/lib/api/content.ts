/** Editorial content services for Home (testimonials, Instagram grid). */
import { testimonials, type Testimonial } from '@/data/testimonials';
import { instagramTiles, type InstagramTile } from '@/data/instagram';

export type { Testimonial, InstagramTile };

export async function getTestimonials(): Promise<Testimonial[]> {
  return testimonials;
}

export async function getInstagramTiles(): Promise<InstagramTile[]> {
  return instagramTiles;
}
