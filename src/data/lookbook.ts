/**
 * Lookbook (PLAN.md C-39): six looks, each worn with one set. Images are the set's placeholder art
 * until real photography arrives; the shape of each tile varies to make the masonry grid.
 */
export interface Look {
  title: string;
  occasion: string;
  productSlug: string;
  /** Tile shape in the masonry grid. */
  aspect: 'portrait' | 'square' | 'tall';
}

export const looks: Look[] = [
  { title: 'Sangeet night', occasion: 'Evening', productSlug: 'velvet-oxblood', aspect: 'tall' },
  {
    title: 'Morning pheras',
    occasion: 'Wedding',
    productSlug: 'swan-lake-pearl',
    aspect: 'portrait',
  },
  {
    title: 'Gallery opening',
    occasion: 'Evening',
    productSlug: 'champagne-silk',
    aspect: 'square',
  },
  {
    title: 'Sunday brunch',
    occasion: 'Everyday',
    productSlug: 'lavender-mist',
    aspect: 'portrait',
  },
  {
    title: 'First day back',
    occasion: 'Everyday',
    productSlug: 'rose-wax-french',
    aspect: 'square',
  },
  { title: 'Reception', occasion: 'Wedding', productSlug: 'atelier-keepsake', aspect: 'tall' },
];
