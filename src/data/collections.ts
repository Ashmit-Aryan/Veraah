/**
 * The three Veraah collections (PLAN.md §3.3 C-49). Membership lives on each
 * product's `collectionSlugs`; story copy is draft for review.
 */
import type { Collection } from '@/lib/schemas';

export const collections: Collection[] = [
  {
    slug: 'evening-oxblood',
    title: 'Evening Oxblood',
    index: 1,
    mood: 'Rich & glossy',
    description: 'Deep oxblood, rose wax and champagne for evenings that ask for a little drama.',
    story:
      'Collection 01 began with a wax seal and a letter. Every set is painted in layered oxblood and finished with gold, made to be worn on the nights you remember.',
    image: {
      src: '/images/collections/evening-oxblood.svg',
      alt: 'Evening Oxblood press-on nails in deep oxblood and rose wax',
    },
  },
  {
    slug: 'swan-lake-pearl',
    title: 'Swan Lake Pearl',
    index: 2,
    mood: 'Sheer & glazed',
    description: 'Pearl glazes and soft lavender, as quiet as still water.',
    story:
      'Collection 02 is our quietest: milky pearl and lavender glazes inspired by a swan painting that hangs in the atelier.',
    image: {
      src: '/images/collections/swan-lake-pearl.svg',
      alt: 'Swan Lake Pearl press-on nails in pearl and lavender glaze',
    },
  },
  {
    slug: 'french-atelier',
    title: 'French Atelier',
    index: 3,
    mood: 'Everyday neutral',
    description: 'The French tip and its neutral cousins, refined for every day.',
    story:
      'Collection 03 takes the French manicure back to the atelier: blush bases, rose-wax tips and a champagne cat-eye.',
    image: {
      src: '/images/collections/french-atelier.svg',
      alt: 'French Atelier press-on nails with rose-wax French tips',
    },
  },
];
