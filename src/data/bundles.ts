/**
 * Bundles (PLAN.md §8). Contents and bundle prices are from the plan; each set comes at its
 * featured fit as a 24-nail full set (every size, so it fits whoever receives it). The
 * "worth" price and the saving are derived from today's catalogue prices, never typed in.
 */
import type { Bundle, BundleItem } from '@/lib/schemas';
import { products } from './products';

function item(productSlug: string): BundleItem {
  const product = products.find((p) => p.slug === productSlug);
  if (!product) throw new Error(`Bundle item ${productSlug} is not in the catalogue`);
  const isSet = product.category === 'sets';
  return {
    productSlug,
    shape: product.shapes[0]!,
    length: product.lengths[0]!,
    sizeSet: isSet ? '24-Nail Full Set' : product.sizeSets[0]!,
    qty: 1,
  };
}

function bundle(
  seed: Omit<Bundle, 'compareAtPrice' | 'savings' | 'items' | 'contents'> & { slugs: string[] },
) {
  const { slugs, ...rest } = seed;
  const items = slugs.map(item);
  const productOf = (i: BundleItem) => products.find((p) => p.slug === i.productSlug)!;
  const contents = items.map((i) =>
    productOf(i).category === 'sets' ? `${productOf(i).name}, 24-nail full set` : productOf(i).name,
  );
  const worth = items.reduce((sum, i) => sum + productOf(i).price * i.qty, 0);
  return {
    ...rest,
    items,
    contents,
    compareAtPrice: worth,
    savings: worth - rest.price,
  } satisfies Bundle;
}

export const bundles: Bundle[] = [
  bundle({
    slug: 'bridal-trio',
    name: 'The Bridal Trio',
    price: 3299,
    description:
      'Three sets for the mehendi, the wedding and the reception, with extra adhesive tabs for a long day.',
    image: {
      src: '/images/bundles/bridal-trio.svg',
      alt: 'The Bridal Trio: three press-on nail sets',
    },
    slugs: ['velvet-oxblood', 'swan-lake-pearl', 'champagne-silk', 'adhesive-tabs-24'],
  }),
  bundle({
    slug: 'evening-duo',
    name: 'Evening Duo',
    price: 2149,
    description: 'Deep oxblood and a rose wax French tip, for dinners that run late.',
    image: { src: '/images/bundles/evening-duo.svg', alt: 'Evening Duo: two press-on nail sets' },
    slugs: ['velvet-oxblood', 'rose-wax-french', 'adhesive-tabs-24'],
  }),
  bundle({
    slug: 'soft-atelier-duo',
    name: 'Soft Atelier Duo',
    price: 2249,
    description:
      'Pearl and lavender for soft, everyday wear, with brush-on glue for a longer hold.',
    image: {
      src: '/images/bundles/soft-atelier-duo.svg',
      alt: 'Soft Atelier Duo: two press-on nail sets',
    },
    slugs: ['swan-lake-pearl', 'lavender-mist', 'brush-on-glue'],
  }),
];
