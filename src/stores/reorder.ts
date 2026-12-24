/** Reorder: put an earlier order's sets back in the bag at today's price and stock. */
import { getProduct } from '@/lib/api';
import { getVariantAddData, lineKey } from '@/lib/product-card';
import { needsNailSizes } from '@/lib/product-options';
import type { CartItem } from '@/lib/schemas';
import { addItem, cartStore } from './cart';

export interface ReorderResult {
  /** Lines put in the bag now. */
  added: number;
  /** Lines the bag already holds at the most it can hold. */
  inBag: number;
  /** Lines that can't be reordered: sold out, no longer sold, gift cards and bundles. */
  skipped: number;
}

export async function reorderItems(items: CartItem[]): Promise<ReorderResult> {
  const result: ReorderResult = { added: 0, inBag: 0, skipped: 0 };
  for (const item of items) {
    const product =
      item.kind === 'variant' && item.productSlug ? await getProduct(item.productSlug) : null;
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (
      !product ||
      !variant ||
      variant.stock <= 0 ||
      (needsNailSizes(product, variant) && !item.nailSizes)
    ) {
      result.skipped += 1;
      continue;
    }
    const data = getVariantAddData(product, variant, item.nailSizes);
    const key = lineKey(data);
    if (addItem({ key, kind: 'variant', ...data, qty: item.qty })) result.added += 1;
    // Nothing was added for a set that is in stock: the bag already holds all it can.
    else if (cartStore.get().items.some((line) => line.key === key)) result.inBag += 1;
    else result.skipped += 1;
  }
  return result;
}

const sets = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

export function reorderMessage({ added, inBag, skipped }: ReorderResult): {
  text: string;
  tone: 'success' | 'default' | 'error';
} {
  if (added + inBag === 0)
    return { text: 'Those sets can’t be reordered right now', tone: 'error' };
  const parts = [
    added ? `${sets(added)} added to your bag` : '',
    inBag ? `${sets(inBag)} already in your bag` : '',
    skipped ? `${sets(skipped)} can’t be reordered` : '',
  ].filter(Boolean);
  return { text: parts.join('; '), tone: added ? 'success' : 'default' };
}
