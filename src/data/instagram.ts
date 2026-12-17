/** Home Instagram grid: six tiles, all linking to the brand profile. */
import type { ImageMetadata } from 'astro';
import editorialWaxSeal from '@/assets/brand/editorial-wax-seal.png';
import swanPainting from '@/assets/brand/swan-painting.png';
import instructionCard from '@/assets/brand/instruction-card.png';

export interface InstagramTile {
  /** Optimised brand image, or a root-relative placeholder path. */
  image: ImageMetadata | string;
  alt: string;
}

export const instagramTiles: InstagramTile[] = [
  {
    image: editorialWaxSeal,
    alt: 'Veraah oxblood nails with a pearl ring and a wax-sealed letter',
  },
  { image: '/images/products/lavender-mist.svg', alt: 'Lavender Mist press-on nails' },
  { image: swanPainting, alt: 'Veraah swan oil painting artwork' },
  { image: '/images/products/champagne-silk.svg', alt: 'Champagne Silk press-on nails' },
  { image: instructionCard, alt: 'Veraah application instruction card' },
  { image: '/images/products/rose-wax-french.svg', alt: 'Rose Wax French press-on nails' },
];
