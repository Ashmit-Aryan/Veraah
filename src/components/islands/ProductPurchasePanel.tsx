/**
 * ProductPurchasePanel — shape / length / size chips, quantity, Add to bag,
 * wishlist and Notify me for the product page. Groups with a single option
 * (tools) are hidden, which gives tools their simplified panel. Price, SKU and
 * stock follow the selected variant. Every chip leads to a real variant: when the
 * other choices have to change for it, the shopper is told.
 */
import { useState } from 'react';
import { Minus, Plus, Ruler } from '@/lib/icons';
import { formatINR } from '@/lib/format';
import { MAX_ITEMS_PER_ORDER } from '@/lib/pricing';
import {
  formatVariantOptions,
  getDefaultVariant,
  getVariantAddData,
  titleCase,
} from '@/lib/product-card';
import { closestVariant, needsNailSizes, type OptionKey } from '@/lib/product-options';
import { nailSizesSchema, type Product } from '@/lib/schemas';
import { sizeGuideFor } from '@/lib/sizing';
import AddToBagButton from './AddToBagButton';
import { focusFirstInvalid } from './formKit';
import NailSizesPicker, { NO_SIZES } from './NailSizesPicker';
import NotifyMeForm from './NotifyMeForm';
import StickyAddToBag from './StickyAddToBag';
import { useCtaVisible } from './useCtaVisible';
import WishlistButton from './WishlistButton';

interface Props {
  product: Product;
  /** The shop has WhatsApp, for the news that something is back. */
  whatsapp: boolean;
}

const LOW_STOCK = 5;

export default function ProductPurchasePanel({ product, whatsapp }: Props) {
  const [variant, setVariant] = useState(() => getDefaultVariant(product));
  const [switched, setSwitched] = useState(false); // choosing one option changed another
  const [qty, setQty] = useState(1);
  const [picked, setPicked] = useState(NO_SIZES);
  const [showMissing, setShowMissing] = useState(false);
  // Show the sticky bar only while the panel's own button is off screen.
  const [ctaRef, ctaVisible] = useCtaVisible<HTMLDivElement>();

  const soldOut = variant.stock <= 0;
  const limit = Math.max(1, Math.min(MAX_ITEMS_PER_ORDER, variant.stock));
  const quantity = Math.min(qty, limit);
  const { price, compareAtPrice: compareAt } = variant;
  const custom = needsNailSizes(product, variant);
  const sizes = nailSizesSchema.safeParse(picked);

  const addButton = (label: string, className: string) =>
    custom && !sizes.success ? (
      <button
        type="button"
        className={`btn btn-primary min-h-[44px] w-full ${className}`}
        onClick={() => focusFirstInvalid(() => setShowMissing(true))}
      >
        {label}
      </button>
    ) : (
      <AddToBagButton
        {...getVariantAddData(product, variant, sizes.data)}
        qty={quantity}
        label={label}
        className={className}
      />
    );

  const groups: { key: OptionKey; legend: string; values: string[] }[] = [
    { key: 'shape', legend: 'Shape', values: product.shapes },
    { key: 'length', legend: 'Length', values: product.lengths },
    { key: 'sizeSet', legend: 'Size set', values: product.sizeSets },
  ];

  const choose = (key: OptionKey, value: string) => {
    const next = closestVariant(product, variant, key, value);
    setSwitched(
      groups.some((group) => group.key !== key && next[group.key] !== variant[group.key]),
    );
    setVariant(next);
  };

  return (
    <div>
      {/* First: on a phone everything below the options is off the screen. */}
      <p className="mb-lg font-body text-h3-mobile text-burgundy tabular-nums sm:text-h3">
        {formatINR(price)}
        {compareAt && compareAt > price && (
          <span className="ml-sm text-body text-charcoal-muted">
            <span className="sr-only">Original price </span>
            <span className="line-through">{formatINR(compareAt)}</span>
          </span>
        )}
      </p>
      <div className="flex flex-col gap-lg">
        {groups
          .filter((group) => group.values.length > 1)
          .map((group) => (
            <fieldset key={group.key}>
              <div className="mb-sm flex items-baseline justify-between">
                <legend className="eyebrow text-burgundy">{group.legend}</legend>
                {group.key === 'sizeSet' && (
                  <a
                    href={sizeGuideFor(variant)}
                    className="inline-flex min-h-[44px] items-center gap-xs font-body text-small font-medium text-burgundy underline decoration-champagne-gold underline-offset-4 hover:text-rose-wax"
                  >
                    <Ruler size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                    Size guide
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-sm">
                {group.values.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="chip"
                    aria-pressed={variant[group.key] === value}
                    onClick={() => choose(group.key, value)}
                  >
                    {group.key === 'sizeSet' ? value : titleCase(value)}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        {custom && !soldOut && (
          <NailSizesPicker picked={picked} onChange={setPicked} showMissing={showMissing} />
        )}
      </div>

      <div className="mt-lg font-body text-small text-charcoal-muted" aria-live="polite">
        {switched && (
          <p className="mb-xs text-burgundy">
            We don&rsquo;t make that combination, so your choice is now{' '}
            {formatVariantOptions(variant)}.
          </p>
        )}
        <p>
          SKU {variant.sku} ·{' '}
          {soldOut
            ? 'Sold out'
            : product.category === 'sets'
              ? 'Made to order'
              : variant.stock <= LOW_STOCK
                ? `Only ${variant.stock} left`
                : 'In stock'}
        </p>
      </div>

      <div className="mt-lg">
        {soldOut ? (
          <NotifyMeForm productSlug={product.slug} variantId={variant.id} whatsapp={whatsapp} />
        ) : (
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
            {addButton(
              `Add to bag — ${formatINR(price * quantity)}`,
              'order-3 col-span-3 sm:order-2 sm:col-span-1',
            )}
            <WishlistButton
              slug={product.slug}
              name={product.name}
              className="order-2 justify-self-end sm:order-3"
            />
          </div>
        )}
      </div>

      {!soldOut && (
        <StickyAddToBag hidden={ctaVisible} name={product.name} price={price * quantity}>
          {addButton('Add to bag', '!w-auto px-lg')}
        </StickyAddToBag>
      )}
    </div>
  );
}
