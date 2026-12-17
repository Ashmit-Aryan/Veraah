import { describe, expect, it } from 'vitest';
import {
  CARD_TAG_LABELS,
  formatVariantOptions,
  getAddToBagData,
  getCardMeta,
  getCardTag,
  getDefaultVariant,
} from '../src/lib/product-card';
import { productSchema } from '../src/lib/schemas';
import { sampleProducts } from '../src/data/sample-products';

describe('product card helpers', () => {
  it('sample fixtures validate against the Product schema', () => {
    for (const product of sampleProducts) {
      expect(productSchema.safeParse(product).success).toBe(true);
    }
  });

  it('derives card tag, meta and add-to-bag data consistently', () => {
    const [oxblood, pearl] = sampleProducts;
    expect(getCardTag(oxblood)).toBe('sale');
    expect(getCardTag(pearl)).toBe('new');
    expect(CARD_TAG_LABELS.new).toBe('New');
    expect(getCardMeta(oxblood)).toBe('Evening Oxblood · Collection 01');

    const variant = getDefaultVariant(oxblood);
    expect(variant.stock).toBeGreaterThan(0);
    expect(formatVariantOptions(variant)).toBe('Almond · Medium · Size S');

    const addData = getAddToBagData(oxblood);
    expect(addData).toMatchObject({
      productSlug: 'evening-oxblood',
      variantId: variant.id,
      sku: variant.sku,
      unitPrice: 1499,
      compareAtPrice: 1799,
      stock: 14,
    });
  });
});
