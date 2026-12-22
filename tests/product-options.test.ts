import { describe, expect, it } from 'vitest';
import { products } from '../src/data/products';
import {
  findProduct,
  findVariant,
  isOptionAvailable,
  selectionOf,
} from '../src/lib/product-options';
import { getDefaultVariant } from '../src/lib/product-card';

const velvet = products.find((p) => p.slug === 'velvet-oxblood')!;

describe('product options', () => {
  it('finds a product at its address, then at one it had before', () => {
    const moved = { slug: 'velvet-red', formerSlugs: ['velvet-oxblood'] };
    const other = { slug: 'swan-lake-pearl' };
    expect(findProduct([other, moved], 'velvet-oxblood')).toBe(moved);
    expect(findProduct([moved, other], 'swan-lake-pearl')).toBe(other);
    expect(findProduct([moved, other], 'nope')).toBeUndefined();
  });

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
