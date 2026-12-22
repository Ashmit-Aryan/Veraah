/**
 * Finding a product and its variants: by address, by a shape/length/size choice, and which chips are
 * still selectable.
 */
import type { Length, Product, Shape, SizeSet, Variant } from '@/lib/schemas';

export interface Selection {
  shape: Shape;
  length: Length;
  sizeSet: SizeSet;
}

export type OptionKey = keyof Selection;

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

/** True when choosing `value` for `key` (keeping the other two choices) reaches a real variant. */
export function isOptionAvailable<K extends OptionKey>(
  product: Product,
  selection: Selection,
  key: K,
  value: Selection[K],
): boolean {
  return findVariant(product, { ...selection, [key]: value }) !== undefined;
}

export function selectionOf(variant: Variant): Selection {
  return { shape: variant.shape, length: variant.length, sizeSet: variant.sizeSet };
}
