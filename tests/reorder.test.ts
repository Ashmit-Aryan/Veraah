import { beforeEach, describe, expect, it } from 'vitest';
import { getProduct } from '../src/lib/api';
import { getVariantAddData } from '../src/lib/product-card';
import type { CartItem } from '../src/lib/schemas';
import { cartStore, clearCart, maxQty } from '../src/stores/cart';
import { reorderItems, reorderMessage } from '../src/stores/reorder';

async function velvetLine(): Promise<CartItem> {
  const product = (await getProduct('velvet-oxblood'))!;
  const variant = product.variants.find((v) => v.stock > 1)!;
  const data = getVariantAddData(product, variant);
  return {
    key: `${data.productSlug}:${data.variantId}`,
    kind: 'variant',
    ...data,
    qty: maxQty({ stock: variant.stock }), // the most one line can hold
  };
}

describe('reorder', () => {
  beforeEach(clearCart);

  it('says "already in your bag", not "unavailable", when the bag holds the most it can', async () => {
    const line = await velvetLine();
    const first = await reorderItems([line]);
    expect(first).toEqual({ added: 1, inBag: 0, skipped: 0 });
    expect(reorderMessage(first).text).toBe('1 set added to your bag');

    const second = await reorderItems([line]);
    expect(second).toEqual({ added: 0, inBag: 1, skipped: 0 });
    expect(reorderMessage(second)).toEqual({ text: '1 set already in your bag', tone: 'default' });
    expect(cartStore.get().items).toHaveLength(1);
  });

  it('keeps the finger sizes of a custom set, and skips one without them', async () => {
    const product = (await getProduct('velvet-oxblood'))!;
    const variant = product.variants.find((v) => v.sizeSet === 'Custom')!;
    const hand = { thumb: 1, index: 5, middle: 4, ring: 6, pinky: 8 };
    const nailSizes = { left: hand, right: hand };
    const line = { ...(await velvetLine()), ...getVariantAddData(product, variant, nailSizes) };
    expect((await reorderItems([{ ...line, nailSizes: undefined }])).skipped).toBe(1);
    expect((await reorderItems([line])).added).toBe(1);
    expect(cartStore.get().items[0]!.nailSizes).toEqual(nailSizes);
  });

  it('skips gift cards and gone sets, and says so', async () => {
    const line = await velvetLine();
    const gift: CartItem = {
      key: 'gift',
      kind: 'gift-card',
      name: 'Gift card',
      image: '/x.svg',
      unitPrice: 1000,
      qty: 1,
      giftCard: {
        amount: 1000,
        recipientName: 'Asha',
        recipientEmail: 'a@b.co',
        deliveryDate: '2026-12-25',
      },
    };
    const gone: CartItem = { ...line, key: 'gone', variantId: 'no-such-variant' };
    const result = await reorderItems([line, gift, gone]);
    expect(result).toEqual({ added: 1, inBag: 0, skipped: 2 });
    expect(reorderMessage(result).text).toBe('1 set added to your bag; 2 sets can’t be reordered');
    expect(reorderMessage({ added: 0, inBag: 0, skipped: 2 }).tone).toBe('error');
  });
});
