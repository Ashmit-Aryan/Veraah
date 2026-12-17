/**
 * Milestone (b) specimen fixtures for the product card parity check and the
 * styleguide. The real catalogue data module arrives with milestone (d); these
 * two sets follow the Product schema so cards render with canonical shapes.
 */
import type { Product } from '@/lib/schemas';

export const sampleProducts: Product[] = [
  {
    id: 'set-evening-oxblood',
    slug: 'evening-oxblood',
    name: 'Evening Oxblood Press-On Set',
    category: 'sets',
    collectionSlugs: ['evening-oxblood'],
    eyebrow: 'Evening Oxblood · Collection 01',
    shortDescription: 'Deep oxblood tips with a hand-painted gold hairline.',
    description:
      'A reusable 24-nail press-on set in deep oxblood, hand-finished with a fine champagne hairline and sealed with a soft gloss.',
    price: 1499,
    compareAtPrice: 1799,
    currency: 'INR',
    colorFamily: 'oxblood',
    finish: 'glossy',
    shapes: ['almond', 'coffin'],
    lengths: ['medium', 'long'],
    sizeSets: ['XS', 'S', 'M', 'L'],
    images: [
      { src: '/illustrations/wax-seal-rose.svg', alt: 'Veraah rose wax seal placeholder art' },
      { src: '/illustrations/floral-flourish.svg', alt: 'Veraah floral flourish placeholder art' },
    ],
    tags: ['bestseller', 'sale'],
    rating: 4.8,
    reviewCount: 84,
    details: {
      inTheBox: '24 press-on nails, adhesive tabs, mini nail file, cuticle stick, sizing guide.',
      howToApply: 'Buff, wipe, size, press and hold for 30 seconds.',
      howToRemove: 'Soak in warm soapy water, lift gently and store in the keepsake box.',
      shipping: 'Dispatched within 48 hours; complimentary standard shipping above ₹1,499.',
    },
    variants: [
      {
        id: 'set-evening-oxblood:almond:medium:S',
        sku: 'VRH-EO-AMS',
        shape: 'almond',
        length: 'medium',
        sizeSet: 'S',
        price: 1499,
        compareAtPrice: 1799,
        stock: 14,
      },
      {
        id: 'set-evening-oxblood:coffin:long:M',
        sku: 'VRH-EO-CLM',
        shape: 'coffin',
        length: 'long',
        sizeSet: 'M',
        price: 1499,
        compareAtPrice: 1799,
        stock: 0,
      },
    ],
  },
  {
    id: 'set-swan-lake-pearl',
    slug: 'swan-lake-pearl',
    name: 'Swan Lake Pearl Press-On Set',
    category: 'sets',
    collectionSlugs: ['swan-lake-pearl'],
    eyebrow: 'Swan Lake Pearl · Collection 02',
    shortDescription: 'Milky pearl glaze with a whisper of lavender mist.',
    description:
      'A luminous pearlescent set inspired by still water at dawn, hand-finished in small batches with a soft pearl glaze.',
    price: 1599,
    currency: 'INR',
    colorFamily: 'pearl',
    finish: 'pearl-glaze',
    shapes: ['oval', 'almond'],
    lengths: ['short', 'medium'],
    sizeSets: ['XS', 'S', 'M'],
    images: [
      { src: '/illustrations/empty/empty-wishlist.svg', alt: 'Veraah placeholder art' },
      { src: '/illustrations/wax-seal-rose.svg', alt: 'Veraah rose wax seal placeholder art' },
    ],
    tags: ['new'],
    rating: 4.9,
    reviewCount: 31,
    details: {
      inTheBox: '24 press-on nails, adhesive tabs, mini nail file, cuticle stick, sizing guide.',
      howToApply: 'Buff, wipe, size, press and hold for 30 seconds.',
      howToRemove: 'Soak in warm soapy water, lift gently and store in the keepsake box.',
      shipping: 'Dispatched within 48 hours; complimentary standard shipping above ₹1,499.',
    },
    variants: [
      {
        id: 'set-swan-lake-pearl:oval:medium:S',
        sku: 'VRH-SL-OMS',
        shape: 'oval',
        length: 'medium',
        sizeSet: 'S',
        price: 1599,
        stock: 22,
      },
    ],
  },
];
