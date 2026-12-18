/**
 * Seeded reviews: preview content only (`demo: true`). They fill the pages while the site is in
 * preview and disappear at launch, so the live site shows only reviews real customers wrote.
 */
import type { z } from 'zod';
import type { reviewSchema } from '@/lib/schemas';

type Seed = Omit<z.input<typeof reviewSchema>, 'demo' | 'status' | 'verified'>;

const seeds: Seed[] = [
  {
    id: 'rev-ananya',
    productSlug: 'velvet-oxblood',
    author: 'Ananya M.',
    city: 'Mumbai',
    rating: 5,
    body: 'Everyone thought I spent three hours at a salon. Put them on in ten minutes before dinner and reused them twice.',
    shape: 'almond',
    length: 'medium',
    sizeSet: 'M',
    createdAt: '2026-12-02',
  },
  {
    id: 'rev-rhea',
    productSlug: 'swan-lake-pearl',
    author: 'Rhea S.',
    city: 'Bengaluru',
    rating: 5,
    body: 'The Swan Lake Pearl set looks so natural at the cuticle. Zero lifting for a full week of travel.',
    shape: 'oval',
    length: 'short',
    sizeSet: 'S',
    createdAt: '2026-11-28',
  },
  {
    id: 'rev-tara',
    productSlug: 'atelier-keepsake',
    author: 'Tara K.',
    city: 'New Delhi',
    rating: 5,
    body: 'Unboxing felt like receiving a handwritten letter. The wax seal and keepsake case are gorgeous.',
    shape: 'almond',
    length: 'long',
    sizeSet: '24-Nail Full Set',
    createdAt: '2026-11-21',
  },
  {
    id: 'rev-meera',
    productSlug: 'champagne-silk',
    author: 'Meera P.',
    city: 'Pune',
    rating: 4,
    body: 'Beautiful colour in daylight. I needed the sizing kit to get my thumbs right, so order it first if you are between sizes.',
    shape: 'coffin',
    length: 'medium',
    sizeSet: 'M',
    createdAt: '2026-11-14',
  },
  {
    id: 'rev-ishita',
    productSlug: 'rose-wax-french',
    author: 'Ishita R.',
    city: 'Jaipur',
    rating: 5,
    body: 'The softest French tip I have worn. Wore them to work all week and nobody guessed they were press-ons.',
    shape: 'oval',
    length: 'medium',
    sizeSet: 'S',
    createdAt: '2026-11-07',
  },
  {
    id: 'rev-kavya',
    productSlug: 'velvet-oxblood',
    author: 'Kavya N.',
    city: 'Chennai',
    rating: 3,
    body: 'Lovely deep colour, but the jelly tabs only lasted a day on me. Brush-on glue worked much better.',
    shape: 'almond',
    length: 'long',
    sizeSet: 'L',
    createdAt: '2026-10-30',
  },
];

export const reviews = seeds.map((seed) => ({
  ...seed,
  demo: true,
  status: 'published' as const,
  verified: false,
}));
