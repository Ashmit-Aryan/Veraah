import { describe, expect, it } from 'vitest';
import { products } from '../src/data/products';
import { findVariant, isOptionAvailable, selectionOf } from '../src/lib/product-options';
import { getDefaultVariant } from '../src/lib/product-card';

const velvet = products.find((p) => p.slug === 'velvet-oxblood')!;

describe('product options', () => {
  it('starts from the first in-stock variant', () => {
    expect(selectionOf(getDefaultVariant(velvet))).toEqual({
      shape: 'almond',
      length: 'medium',
      sizeSet: 'XS',
    });
  });

  it('finds the variant for a selection, including sold-out ones', () => {
    const soldOut = findVariant(velvet, { shape: 'coffin', length: 'long', sizeSet: 'XS' });
    expect(soldOut?.stock).toBe(0);
    expect(findVariant(velvet, { shape: 'almond', length: 'medium', sizeSet: 'M' })?.stock).toBe(
      12,
    );
  });

  it('reports a combination that does not exist as unavailable', () => {
    const swan = products.find((p) => p.slug === 'swan-lake-pearl')!;
    const selection = { shape: 'oval', length: 'short', sizeSet: 'XS' } as const;
    expect(isOptionAvailable(swan, selection, 'shape', 'oval')).toBe(true);
    // Swan Lake Pearl has no coffin shape, so that combination reaches no variant.
    expect(isOptionAvailable(swan, selection, 'shape', 'coffin')).toBe(false);
  });
});
