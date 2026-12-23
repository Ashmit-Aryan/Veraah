import { describe, expect, it } from 'vitest';
import {
  CARD_TAG_LABELS,
  formatVariantOptions,
  getAddToBagData,
  getCardMeta,
  getCardTag,
  getDefaultVariant,
  getVariantAddData,
  lineKey,
} from '../src/lib/product-card';
import { products } from '../src/data/products';

const bySlug = (slug: string) => products.find((product) => product.slug === slug)!;

describe('product card helpers', () => {
  it('derives card tag, meta and add-to-bag data consistently', () => {
    const rose = bySlug('rose-wax-french');
    expect(getCardTag(rose)).toBe('sale');
    expect(getCardTag(bySlug('velvet-oxblood'))).toBe('new');
    expect(getCardTag(bySlug('champagne-silk'))).toBe('bestseller');
    expect(CARD_TAG_LABELS.new).toBe('New');
    expect(getCardMeta(rose)).toBe('Coffin · Medium');
    expect(getCardMeta(bySlug('sizing-kit'))).toBe('Tools · Sizing');

    const variant = getDefaultVariant(rose);
    expect(formatVariantOptions(variant)).toBe('Coffin · Medium · Size XS');
    expect(getAddToBagData(rose)).toMatchObject({
      productSlug: 'rose-wax-french',
      variantId: variant.id,
      sku: 'VRH-RW-CMXS',
      unitPrice: 1099,
      compareAtPrice: 1399,
      stock: 12,
      optionsLabel: 'Coffin · Medium · Size XS',
    });
    // A tool has no shape, length or size to show in the bag.
    expect(getAddToBagData(bySlug('sizing-kit')).optionsLabel).toBe('');
  });

  it('keeps two sets in different finger sizes apart, and shows the sizes', () => {
    const velvet = bySlug('velvet-oxblood');
    const custom = velvet.variants.find((v) => v.sizeSet === 'Custom')!;
    const hand = { thumb: 1, index: 5, middle: 4, ring: 6, pinky: 8 };
    const one = getVariantAddData(velvet, custom, { left: hand, right: hand });
    const two = getVariantAddData(velvet, custom, { left: hand, right: { ...hand, thumb: 2 } });
    expect(one.optionsLabel).toBe('Almond · Medium · Custom · left 1-5-4-6-8, right 1-5-4-6-8');
    expect(lineKey(one)).not.toBe(lineKey(two));

    const sized = velvet.variants.find((v) => v.sizeSet === 'M')!;
    expect(getVariantAddData(velvet, sized, { left: hand, right: hand }).nailSizes).toBeUndefined();
  });
});
