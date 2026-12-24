import { describe, expect, it } from 'vitest';
import { products } from '../src/data/products';
import { closestVariant, findProduct, findVariant } from '../src/lib/product-options';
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
    expect(getDefaultVariant(velvet)).toMatchObject({
      shape: 'almond',
      length: 'medium',
      sizeSet: 'XS',
    });
  });

  it('starts from Custom, which needs sizes first, only when there is nothing else', () => {
    const [custom] = velvet.variants.filter((v) => v.sizeSet === 'Custom');
    const [xs] = velvet.variants;
    expect(getDefaultVariant({ ...velvet, variants: [custom!, xs!] })).toBe(xs);
    expect(getDefaultVariant({ ...velvet, variants: [custom!] })).toBe(custom);
  });

  it('finds the variant for a selection, including sold-out ones', () => {
    const mist = products.find((p) => p.slug === 'lavender-mist')!;
    const soldOut = findVariant(mist, { shape: 'oval', length: 'short', sizeSet: 'XS' });
    expect(soldOut?.stock).toBe(0);
    expect(findVariant(velvet, { shape: 'almond', length: 'medium', sizeSet: 'M' })?.stock).toBe(
      12,
    );
  });

  it('changes one choice and keeps the others when that variant is made', () => {
    const start = findVariant(velvet, { shape: 'almond', length: 'short', sizeSet: 'M' })!;
    expect(closestVariant(velvet, start, 'shape', 'coffin')).toMatchObject({
      shape: 'coffin',
      length: 'short',
      sizeSet: 'M',
    });
  });

  it('reaches every variant when few combinations are made, changing as little as it can', () => {
    const [a, b, c] = velvet.variants;
    const variants = [
      { ...a!, shape: 'almond', length: 'short', sizeSet: 'S' },
      { ...b!, shape: 'coffin', length: 'long', sizeSet: 'M' },
      { ...c!, shape: 'coffin', length: 'long', sizeSet: 'S' },
    ] as typeof velvet.variants;
    expect(closestVariant({ variants }, variants[0]!, 'shape', 'coffin')).toBe(variants[2]);
    expect(closestVariant({ variants }, variants[0]!, 'sizeSet', 'M')).toBe(variants[1]);
  });
});
