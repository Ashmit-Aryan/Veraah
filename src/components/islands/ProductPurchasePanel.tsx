/**
 * ProductPurchasePanel — shape / length / size chips, quantity, Add to bag,
 * wishlist and Notify me for the product page. Groups with a single option
 * (tools) are hidden, which gives tools their simplified panel. Price, SKU and
 * stock follow the selected variant.
 */
import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Ruler } from '@/lib/icons';
import { formatINR } from '@/lib/format';
import { getVariantAddData, titleCase } from '@/lib/product-card';
import {
  findVariant,
  isOptionAvailable,
  selectionOf,
  type OptionKey,
  type Selection,
} from '@/lib/product-options';
import { getDefaultVariant } from '@/lib/product-card';
import type { Product } from '@/lib/schemas';
import { maxQty } from '@/stores/cart';
import AddToBagButton from './AddToBagButton';
import NotifyMeForm from './NotifyMeForm';
import StickyAddToBag from './StickyAddToBag';
import WishlistButton from './WishlistButton';

interface Props {
  product: Product;
}

const LOW_STOCK = 5;

export default function ProductPurchasePanel({ product }: Props) {
  const [selection, setSelection] = useState<Selection>(() =>
    selectionOf(getDefaultVariant(product)),
  );
  const [qty, setQty] = useState(1);
  const [ctaVisible, setCtaVisible] = useState(true);
  const ctaRef = useRef<HTMLDivElement>(null);

  const variant = findVariant(product, selection);
  const soldOut = !variant || variant.stock <= 0;
  const limit = variant ? Math.max(1, maxQty(variant)) : 1;
  const quantity = Math.min(qty, limit);
  const price = variant?.price ?? product.price;
  const compareAt = variant ? variant.compareAtPrice : product.compareAtPrice;

  // Show the sticky bar only while the panel's own button is off screen.
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setCtaVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const groups: { key: OptionKey; legend: string; values: string[] }[] = [
    { key: 'shape', legend: 'Shape', values: product.shapes },
    { key: 'length', legend: 'Length', values: product.lengths },
    { key: 'sizeSet', legend: 'Size set', values: product.sizeSets },
  ];

  return (
    <div>
      <div className="flex flex-col gap-lg">
        {groups
          .filter((group) => group.values.length > 1)
          .map((group) => (
            <fieldset key={group.key}>
              <div className="mb-sm flex items-baseline justify-between">
                <legend className="eyebrow text-burgundy">{group.legend}</legend>
                {group.key === 'sizeSet' && (
                  <a
                    href="/sizing-guide/"
                    className="inline-flex min-h-[44px] items-center gap-xs font-body text-small font-medium text-burgundy underline decoration-champagne-gold underline-offset-4 hover:text-rose-wax"
                  >
                    <Ruler size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                    Size guide
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-sm">
                {group.values.map((value) => {
                  const available = isOptionAvailable(
                    product,
                    selection,
                    group.key,
                    value as never,
                  );
                  return (
                    <button
                      key={value}
                      type="button"
                      className="chip"
                      aria-pressed={selection[group.key] === value}
                      disabled={!available}
                      onClick={() => setSelection({ ...selection, [group.key]: value })}
                    >
                      {group.key === 'sizeSet' ? value : titleCase(value)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
      </div>

      <div className="mt-lg font-body text-small text-charcoal-muted" aria-live="polite">
        {!variant ? (
          <p>This combination isn&rsquo;t available. Try another shape, length or size.</p>
        ) : (
          <p>
            SKU {variant.sku} ·{' '}
            {soldOut
              ? 'Sold out'
              : variant.stock <= LOW_STOCK
                ? `Only ${variant.stock} left`
                : 'In stock'}
          </p>
        )}
      </div>

      <div className="mt-lg">
        {variant && soldOut ? (
          <NotifyMeForm productSlug={product.slug} variantId={variant.id} />
        ) : variant ? (
          <div ref={ctaRef} className="grid grid-cols-[auto_1fr_auto] items-center gap-md">
            <div className="order-1 inline-flex items-center self-start rounded-xs border border-blush-mauve bg-parchment">
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center text-burgundy hover:text-rose-wax disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => setQty(quantity - 1)}
              >
                <Minus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              </button>
              <span
                className="min-w-8 text-center font-body text-small tabular-nums"
                aria-label={`Quantity ${quantity}`}
              >
                {quantity}
              </span>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center text-burgundy hover:text-rose-wax disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Increase quantity"
                disabled={quantity >= limit}
                onClick={() => setQty(quantity + 1)}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              </button>
            </div>
            <AddToBagButton
              {...getVariantAddData(product, variant)}
              qty={quantity}
              label={`Add to bag — ${formatINR(price * quantity)}`}
              className="order-3 col-span-3 sm:order-2 sm:col-span-1"
            />
            <WishlistButton
              slug={product.slug}
              name={product.name}
              className="order-2 justify-self-end sm:order-3"
            />
          </div>
        ) : null}
      </div>

      <p className="mt-md font-body text-small text-charcoal-muted tabular-nums">
        {formatINR(price)}
        {compareAt ? ` (was ${formatINR(compareAt)})` : ''} each · inclusive of all taxes
      </p>

      {variant && !soldOut && (
        <StickyAddToBag
          {...getVariantAddData(product, variant)}
          qty={quantity}
          label="Add to bag"
          hidden={ctaVisible}
        />
      )}
    </div>
  );
}
