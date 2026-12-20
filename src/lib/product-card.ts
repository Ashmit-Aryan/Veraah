/**
 * Shared helpers for the Astro ProductCard and its React parity component so
 * both render identical labels, tags, prices and add-to-bag data.
 */
import type { Product, Variant } from '@/lib/schemas';

export interface ProductCardProps {
  product: Product;
  priority?: boolean;
  headingLevel?: 'h2' | 'h3';
  class?: string;
}

export type CardTag = 'sale' | 'new' | 'bestseller';

export const CARD_TAG_LABELS: Record<CardTag, string> = {
  sale: 'Sale',
  new: 'New',
  bestseller: 'Bestseller',
};

export const CARD_TAG_CLASSES: Record<CardTag, string> = {
  sale: 'badge badge-sale',
  new: 'badge badge-new',
  bestseller: 'badge badge-soft',
};

export function titleCase(value: string): string {
  return value
    .split(/[\s-]+/)
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(' ');
}

export function getCardTag(product: Product): CardTag | null {
  if (product.tags.includes('sale')) return 'sale';
  if (product.tags.includes('new')) return 'new';
  if (product.tags.includes('bestseller')) return 'bestseller';
  return null;
}

export function getCardMeta(product: Product): string {
  if (product.eyebrow) return product.eyebrow;
  const shape = product.shapes[0];
  const length = product.lengths[0];
  if (shape && length) return `${titleCase(shape)} · ${titleCase(length)}`;
  return titleCase(product.finish);
}

export function getDefaultVariant(product: Product): Variant {
  return product.variants.find((variant) => variant.stock > 0) ?? product.variants[0];
}

export function formatVariantOptions(variant: Variant): string {
  const size =
    variant.sizeSet === '24-Nail Full Set' || variant.sizeSet === 'Custom'
      ? variant.sizeSet
      : `Size ${variant.sizeSet}`;
  return `${titleCase(variant.shape)} · ${titleCase(variant.length)} · ${size}`;
}

export interface AddToBagData {
  productSlug: string;
  variantId: string;
  sku: string;
  name: string;
  image: string;
  optionsLabel: string;
  unitPrice: number;
  compareAtPrice?: number;
  stock: number;
}

export function getVariantAddData(product: Product, variant: Variant): AddToBagData {
  return {
    productSlug: product.slug,
    variantId: variant.id,
    sku: variant.sku,
    name: product.name,
    image: product.images[0]?.src ?? '',
    // Tools carry placeholder shape and length values; only nail sets have options to show.
    optionsLabel: product.category === 'sets' ? formatVariantOptions(variant) : '',
    unitPrice: variant.price,
    compareAtPrice: variant.compareAtPrice,
    stock: variant.stock,
  };
}

export function getAddToBagData(product: Product): AddToBagData {
  return getVariantAddData(product, getDefaultVariant(product));
}
