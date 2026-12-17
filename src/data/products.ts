/**
 * Veraah catalogue — the single editable source for products and prices
 * (PLAN.md §3.3 C-47/C-48, §8.2). 6 nail sets + 4 tools.
 *
 * Variants are generated from each product's shapes × lengths × size sets so
 * counts always match. Prices and tool records are placeholders pending
 * business confirmation; descriptions are draft copy for review.
 */
import type { Length, Product, Shape, SizeSet, Variant } from '@/lib/schemas';

type ProductSeed = Omit<Product, 'id' | 'currency' | 'images' | 'variants' | 'details'> & {
  /** SKU code, e.g. VO → VRH-VO-AMXS. */
  code: string;
  stock?: number;
  /** Variants with no stock, as `shape:length:size`; they show "Notify me". */
  soldOut?: string[];
  details?: Product['details'];
};

const SET_SIZES: SizeSet[] = ['XS', 'S', 'M', 'L', '24-Nail Full Set'];

const SET_DETAILS: Product['details'] = {
  inTheBox:
    '24 hand-painted press-on nails, 24 adhesive tabs, mini file, cuticle stick, alcohol pad and a keepsake box.',
  howToApply: 'Buff, wipe, size, press at 45° and hold each nail for 30 seconds.',
  howToRemove: 'Soak in warm soapy water with a drop of oil, lift gently and store in the box.',
  shipping: 'Dispatched within 48 hours; complimentary standard shipping above ₹1,499.',
};

const TOOL_DETAILS: Product['details'] = {
  ...SET_DETAILS,
  inTheBox: 'One tool, packed in a Veraah parchment sleeve.',
  howToApply: 'See the application guide for when to use it.',
  howToRemove: 'Not applicable.',
};

function variantsFor(
  product: Omit<Product, 'variants'>,
  code: string,
  stock = 12,
  soldOut: string[] = [],
): Variant[] {
  return product.shapes.flatMap((shape: Shape) =>
    product.lengths.flatMap((length: Length) =>
      product.sizeSets.map((sizeSet) => ({
        id: `${product.id}:${shape}:${length}:${sizeSet}`,
        sku: `VRH-${code}-${shape[0]}${length[0]}${sizeSet === '24-Nail Full Set' ? '24' : sizeSet}`.toUpperCase(),
        shape,
        length,
        sizeSet,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        stock: soldOut.includes(`${shape}:${length}:${sizeSet}`) ? 0 : stock,
      })),
    ),
  );
}

function build({ code, stock, soldOut, details, ...rest }: ProductSeed): Product {
  const product = {
    ...rest,
    id: `${rest.category === 'sets' ? 'set' : 'tool'}-${rest.slug}`,
    currency: 'INR' as const,
    images: [
      {
        src: `/images/products/${rest.slug}.svg`,
        alt: rest.category === 'sets' ? `${rest.name} press-on nail set` : rest.name,
      },
    ],
    // Copy the shared defaults so editing one product never changes another.
    details: { ...(details ?? (rest.category === 'sets' ? SET_DETAILS : TOOL_DETAILS)) },
    shapes: [...rest.shapes],
    lengths: [...rest.lengths],
    sizeSets: [...rest.sizeSets],
    tags: [...rest.tags],
    collectionSlugs: [...rest.collectionSlugs],
  };
  return { ...product, variants: variantsFor(product, code, stock, soldOut) };
}

const TOOL_DEFAULTS = {
  category: 'tools',
  collectionSlugs: [],
  colorFamily: 'assorted',
  finish: 'glossy',
  shapes: ['almond'],
  lengths: ['short'],
  sizeSets: ['Custom'],
  tags: ['tool'],
  rating: 0,
  reviewCount: 0,
} satisfies Partial<ProductSeed>;

const seeds: ProductSeed[] = [
  // Card meta shows the first shape · first length, so arrays lead with the featured fit.
  {
    slug: 'velvet-oxblood',
    code: 'VO',
    name: 'Velvet Oxblood',
    category: 'sets',
    collectionSlugs: ['evening-oxblood'],
    shortDescription: 'Deep oxblood gloss with a whisper of champagne at the cuticle.',
    description:
      'Our signature colour: a rich, glossy oxblood painted in layers for depth, finished with a fine champagne hairline. Made for candlelit dinners and every day after.',
    price: 1299,
    colorFamily: 'oxblood',
    finish: 'glossy',
    shapes: ['almond', 'coffin', 'oval', 'square'],
    lengths: ['medium', 'short', 'long'],
    sizeSets: SET_SIZES,
    tags: ['new', 'bestseller'],
    rating: 4.9,
    reviewCount: 42,
    soldOut: ['coffin:long:XS', 'almond:short:L'],
  },
  {
    slug: 'swan-lake-pearl',
    code: 'SL',
    name: 'Swan Lake Pearl',
    category: 'sets',
    collectionSlugs: ['swan-lake-pearl'],
    shortDescription: 'Milky pearl glaze with a soft lavender sheen.',
    description:
      'A luminous pearl glaze inspired by still water at dawn. Sheer enough to look like your own nails, polished enough to catch the light.',
    price: 1199,
    colorFamily: 'pearl',
    finish: 'pearl-glaze',
    shapes: ['oval', 'squoval', 'almond'],
    lengths: ['short', 'medium'],
    sizeSets: SET_SIZES,
    tags: ['bestseller'],
    rating: 4.9,
    reviewCount: 38,
    soldOut: ['oval:short:M'],
  },
  {
    slug: 'rose-wax-french',
    code: 'RW',
    name: 'Rose Wax French',
    category: 'sets',
    collectionSlugs: ['french-atelier', 'evening-oxblood'],
    shortDescription: 'A blush base with a rose-wax French tip.',
    description:
      'The French manicure, rewritten in our wax-seal red. A soft blush base, a crisp rose-wax tip and a glossy top coat.',
    price: 1099,
    compareAtPrice: 1399,
    colorFamily: 'rose',
    finish: 'glossy',
    shapes: ['coffin', 'almond', 'oval'],
    lengths: ['medium', 'long'],
    sizeSets: SET_SIZES,
    tags: ['sale', 'bestseller'],
    rating: 4.9,
    reviewCount: 36,
  },
  {
    slug: 'champagne-silk',
    code: 'CS',
    name: 'Champagne Silk',
    category: 'sets',
    collectionSlugs: ['french-atelier', 'evening-oxblood'],
    shortDescription: 'Champagne cat-eye that shifts like silk in the light.',
    description:
      'A warm champagne cat-eye with a ribbon of light that moves as you do. Quietly festive, endlessly wearable.',
    price: 1399,
    colorFamily: 'champagne',
    finish: 'cat-eye',
    shapes: ['almond', 'coffin', 'square'],
    lengths: ['short', 'medium'],
    sizeSets: SET_SIZES,
    tags: ['bestseller'],
    rating: 4.8,
    reviewCount: 28,
  },
  {
    slug: 'lavender-mist',
    code: 'LM',
    name: 'Lavender Mist',
    category: 'sets',
    collectionSlugs: ['swan-lake-pearl'],
    shortDescription: 'Soft lavender with a pearl-glaze finish.',
    description:
      'A dusky lavender washed with pearl glaze, like the sky over the lake at dusk. Gentle, a little dreamy.',
    price: 1249,
    colorFamily: 'lavender',
    finish: 'pearl-glaze',
    shapes: ['squoval', 'oval', 'almond'],
    lengths: ['short', 'medium'],
    sizeSets: SET_SIZES,
    tags: ['new'],
    rating: 4.8,
    reviewCount: 22,
  },
  {
    slug: 'atelier-keepsake',
    code: 'AK',
    name: 'Atelier Keepsake',
    category: 'sets',
    collectionSlugs: ['evening-oxblood'],
    shortDescription: 'A hand-painted heirloom set, made to order.',
    description:
      'Our most detailed set: each nail painted by hand with gold leaf and tiny florals, sized to you and delivered in a keepsake case.',
    price: 2499,
    colorFamily: 'assorted',
    finish: 'glossy',
    shapes: ['almond', 'coffin'],
    lengths: ['medium', 'long'],
    sizeSets: ['24-Nail Full Set', 'Custom'],
    tags: ['new'],
    rating: 5,
    reviewCount: 18,
    details: {
      ...SET_DETAILS,
      // shortcut: the exact made-to-order lead time isn't known yet; add it here once confirmed.
      shipping:
        'Made to order, so dispatch takes longer than our standard 48 hours. Complimentary standard shipping above ₹1,499.',
    },
  },
  {
    ...TOOL_DEFAULTS,
    slug: 'sizing-kit',
    code: 'SK',
    name: 'Sizing Kit',
    eyebrow: 'Tools · Sizing',
    shortDescription: 'Reusable sizing kit · sizes 0–9, 10 tips.',
    description: 'Ten clear tips in sizes 0–9 to find your fit at home before you order a set.',
    price: 199,
    stock: 6,
  },
  {
    ...TOOL_DEFAULTS,
    slug: 'adhesive-tabs-24',
    code: 'AT',
    name: 'Adhesive Tabs (24-pack)',
    eyebrow: 'Tools · Adhesive',
    shortDescription: 'Gentle jelly tabs for 1–3 days of wear.',
    description: 'Twenty-four double-sided jelly tabs for short, damage-free wear.',
    price: 149,
    details: {
      ...TOOL_DETAILS,
      inTheBox: '24 double-sided jelly adhesive tabs, packed in a Veraah parchment sleeve.',
    },
  },
  {
    ...TOOL_DEFAULTS,
    slug: 'brush-on-glue',
    code: 'BG',
    name: 'Brush-On Nail Glue',
    eyebrow: 'Tools · Adhesive',
    shortDescription: 'Brush-on glue for 7–14 days of wear.',
    description: 'A precise brush-on glue for longer wear. A little goes a long way.',
    price: 199,
  },
  {
    ...TOOL_DEFAULTS,
    slug: 'cuticle-pusher',
    code: 'CP',
    name: 'Cuticle Pusher',
    eyebrow: 'Tools · Prep',
    shortDescription: 'Dual-ended pusher for clean prep.',
    description: 'A dual-ended pusher to tidy cuticles before you press.',
    price: 99,
  },
];

export const products: Product[] = seeds.map(build);
