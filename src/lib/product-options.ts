/**
 * Finding a product and its variants: by address, by a shape/length/size choice, and which variant to
 * show when a shopper changes one of those choices.
 */
import type { Length, Product, Shape, SizeSet, Variant } from '@/lib/schemas';

export interface Selection {
  shape: Shape;
  length: Length;
  sizeSet: SizeSet;
}

const OPTION_KEYS = ['shape', 'length', 'sizeSet'] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

/** The product at this address, or the one that had it before its address was changed. */
export const findProduct = <T extends Pick<Product, 'slug' | 'formerSlugs'>>(
  products: T[],
  slug: string,
): T | undefined =>
  products.find((p) => p.slug === slug) ?? products.find((p) => p.formerSlugs?.includes(slug));

export function findVariant(product: Product, selection: Selection): Variant | undefined {
  return product.variants.find(
    (v) =>
      v.shape === selection.shape &&
      v.length === selection.length &&
      v.sizeSet === selection.sizeSet,
  );
}

/** Whether the shopper has to choose a size for each finger. Tools also say "Custom", but fit anyone. */
export const needsNailSizes = (product: Pick<Product, 'category'>, variant: Variant) =>
  product.category === 'sets' && variant.sizeSet === 'Custom';

/**
 * The variant that has `value` for `key` and differs least from `current`. Not every combination is
 * made, so the other choices may have to change too.
 */
export function closestVariant(
  product: Pick<Product, 'variants'>,
  current: Variant,
  key: OptionKey,
  value: string,
): Variant {
  const kept = (v: Variant) => OPTION_KEYS.filter((k) => v[k] === current[k]).length;
  return product.variants
    .filter((v) => v[key] === value)
    .reduce((best, v) => (kept(v) > kept(best) ? v : best));
}
