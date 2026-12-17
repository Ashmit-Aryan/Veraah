/**
 * Variant selection helpers for the product page: which variant a
 * shape/length/size choice points at, and which chips are still selectable.
 */
import type { Length, Product, Shape, SizeSet, Variant } from '@/lib/schemas';

export interface Selection {
  shape: Shape;
  length: Length;
  sizeSet: SizeSet;
}

export type OptionKey = keyof Selection;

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
