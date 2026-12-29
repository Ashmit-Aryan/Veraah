/**
 * CartPage — /cart/. Line items, promo code, PIN delivery estimate and the summary. The figures
 * come from `useQuote`, like the checkout's.
 */
import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { useStore } from '@nanostores/react';
import { Check, CircleAlert } from '@/lib/icons';
import { checkDelivery, messageOf, validateDiscount } from '@/lib/api';
import { formatINR } from '@/lib/format';
import {
  itemsInOrder,
  MAX_ITEMS_PER_ORDER,
  type DeliveryEstimate,
  type ShippingSettings,
} from '@/lib/pricing';
import type { Product } from '@/lib/schemas';
import { cartStore, lineHref, removeItem, removePromo, setPromo } from '@/stores/cart';
import ProductCard from './ProductCard';
import QuantityStepper from './QuantityStepper';
import { box, FieldShape, ItemShape, Lines, Loading, Shape } from './Skeleton';
import { useHydrated } from './useHydrated';
import { PriceChanges, useQuote } from './useQuote';

export default function CartPage({
  suggestions,
  shipping,
}: {
  suggestions: Product[];
  shipping: ShippingSettings;
}) {
  const { freeShippingThreshold } = shipping;
  const hydrated = useHydrated();
  const cart = useStore(cartStore);
  const { totals, waiting, changes, error } = useQuote(shipping);
  const promoId = useId();
  const pinId = useId();
  const [code, setCode] = useState('');
  const [promoError, setPromoError] = useState('');
  const [applying, setApplying] = useState(false);
  const [pin, setPin] = useState('');
  const [estimate, setEstimate] = useState<DeliveryEstimate | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);
  const typedPin = useRef('');

  if (!hydrated) {
    return (
      <Loading className="grid min-h-dvh content-start gap-xl lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div>
          <Shape className="h-16 w-full" />
          <div className="mt-md divide-y divide-blush-mauve">
            {[1, 2].map((i) => (
              <div key={i} className="py-lg">
                <ItemShape picture="h-30 w-24" />
              </div>
            ))}
          </div>
        </div>
        <div className={`${box} flex flex-col gap-md`}>
          <Shape className="h-6 w-40" />
          <FieldShape />
          <FieldShape />
          <Lines widths={['w-full', 'w-full', 'w-full']} />
          <Shape className="h-12 w-full lg:h-13" />
        </div>
      </Loading>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto flex max-w-[32rem] flex-col items-center py-xl text-center">
        <img
          src="/illustrations/empty/empty-bag.svg"
          alt=""
          width="200"
          height="160"
          aria-hidden="true"
          className="h-32 w-auto"
        />
        <h2 className="mt-md font-display text-h3-mobile text-burgundy sm:text-h3">
          Your jewel box is empty
        </h2>
        <p className="mt-sm font-body text-body text-charcoal-muted">
          Discover hand-painted, reusable press-on sets crafted for your hands.
        </p>
        <a href="/shop/" className="btn btn-primary mt-lg">
          Shop all sets
        </a>
        {suggestions.length > 0 && (
          <Suggestions products={suggestions} heading="Start with a favourite" />
        )}
      </div>
    );
  }

  async function applyPromo(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplying(true);
    try {
      const result = await validateDiscount(code, cart.items);
      if (result.ok) {
        setPromo(result.code, result.label);
        setCode('');
        setPromoError('');
      } else {
        setPromoError(result.error);
      }
    } catch (failure) {
      setPromoError(messageOf(failure));
    } finally {
      setApplying(false);
    }
  }

  async function checkPin(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pin.length !== 6) {
      setEstimate({ ok: false, error: 'Enter a valid 6-digit PIN code.' });
      return;
    }
    setCheckingPin(true);
    const answer = await checkDelivery(pin).catch((failure: unknown): DeliveryEstimate => ({
      ok: false,
      error: messageOf(failure),
    }));
    setCheckingPin(false);
    if (typedPin.current === pin) setEstimate(answer); // not for a PIN code that has changed since
  }

  const appliedError = cart.promoCode ? totals.promoError : null;
  const reached = freeShippingThreshold - totals.freeShippingRemaining;
  const progress = totals.freeShippingRemaining > 0 ? (reached / freeShippingThreshold) * 100 : 100;

  return (
    <div>
      <div className="grid gap-xl lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <section aria-label="Items in your bag">
          <div className="rounded-md border border-blush-mauve bg-parchment p-md">
            <p className="font-body text-small text-charcoal">
              {totals.freeShippingRemaining > 0 ? (
                <>
                  Add{' '}
                  <span className="font-medium text-burgundy tabular-nums">
                    {formatINR(totals.freeShippingRemaining)}
                  </span>{' '}
                  more for complimentary shipping across India.
                </>
              ) : (
                <>
                  You&rsquo;ve unlocked{' '}
                  <span className="font-medium text-burgundy">complimentary shipping</span> across
                  India.
                </>
              )}
            </p>
            <div
              role="progressbar"
              aria-label="Free shipping progress"
              aria-valuemin={0}
              aria-valuemax={freeShippingThreshold}
              aria-valuenow={reached}
              className="mt-sm h-1 w-full overflow-hidden rounded-full bg-blush-mauve"
            >
              <div
                className="h-full rounded-full bg-burgundy transition-[width] duration-200 ease-brand"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {(error || changes.length > 0) && (
            <div role="alert" className="mt-md rounded-md border border-error bg-ivory p-md">
              <p className="font-body text-small text-error">
                {error || 'Some prices in your bag have changed.'}
              </p>
              <PriceChanges changes={changes} />
            </div>
          )}

          <ul className="mt-md divide-y divide-blush-mauve">
            {cart.items.map((item) => (
              <li key={item.key} className="flex gap-md py-lg">
                <a
                  href={lineHref(item)}
                  className="block w-24 shrink-0 self-start overflow-hidden rounded-xs border border-blush-mauve bg-blush-mauve"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    width="160"
                    height="200"
                    className="aspect-[4/5] h-auto w-full object-cover"
                  />
                </a>
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-md">
                  <div className="flex items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <p className="font-body text-body font-medium text-charcoal">{item.name}</p>
                      {item.optionsLabel && (
                        <p className="mt-xs font-body text-small text-charcoal-muted">
                          {item.optionsLabel}
                        </p>
                      )}
                      <p className="mt-xs font-body text-small text-charcoal-muted tabular-nums">
                        {formatINR(item.unitPrice)} each
                      </p>
                      {item.stock !== undefined && item.stock <= item.qty && (
                        <p className="mt-xs font-body text-small text-error">
                          {item.stock <= 0
                            ? 'Sold out. Remove it to check out.'
                            : `Only ${item.stock} left.`}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-body text-body font-medium text-burgundy tabular-nums">
                      {formatINR(item.unitPrice * item.qty)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <QuantityStepper item={item} />
                    <button
                      type="button"
                      className="inline-flex min-h-[44px] items-center px-xs font-body text-small text-charcoal-muted underline underline-offset-4 hover:text-burgundy"
                      aria-label={`Remove ${item.name} from bag`}
                      onClick={() => removeItem(item.key)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {itemsInOrder(cart.items) >= MAX_ITEMS_PER_ORDER && (
            <p className="font-body text-small text-charcoal-muted">
              One order can hold up to {MAX_ITEMS_PER_ORDER} items. Write to us if you need more.
            </p>
          )}
          <a href="/shop/" className="btn btn-text mt-sm">
            Continue shopping
          </a>
        </section>

        <aside
          aria-labelledby="summary-heading"
          className="rounded-md border border-blush-mauve bg-ivory p-lg lg:sticky lg:top-[6rem]"
        >
          <h2 id="summary-heading" className="font-display text-h3-mobile text-burgundy sm:text-h3">
            Order summary
          </h2>

          {cart.promoCode && !appliedError ? (
            <div className="mt-md">
              <p className="mt-md flex items-center justify-between gap-sm rounded-xs bg-parchment px-md py-sm font-body text-small text-charcoal">
                <span className="flex items-center gap-xs">
                  <Check
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    focusable="false"
                    className="text-success"
                  />
                  {cart.promoCode} · {cart.discountLabel}
                </span>
                <button
                  type="button"
                  className="min-h-[44px] underline underline-offset-4 hover:text-burgundy"
                  onClick={removePromo}
                >
                  Remove
                </button>
              </p>
            </div>
          ) : (
            <form onSubmit={applyPromo} noValidate className="mt-md">
              <label htmlFor={promoId} className="field-label">
                Promo code
              </label>
              <div className="flex gap-sm">
                <input
                  id={promoId}
                  className="field-input min-w-0 uppercase"
                  autoComplete="off"
                  value={code}
                  disabled={applying}
                  aria-invalid={promoError || appliedError ? 'true' : undefined}
                  aria-describedby={promoError || appliedError ? `${promoId}-error` : undefined}
                  onChange={(event) => {
                    setCode(event.target.value);
                    setPromoError('');
                  }}
                />
                <button type="submit" className="btn btn-secondary shrink-0" disabled={applying}>
                  {applying ? 'Checking…' : 'Apply'}
                </button>
              </div>
              {(promoError || appliedError) && (
                <p
                  id={`${promoId}-error`}
                  role="alert"
                  className="field-error flex items-start gap-xs"
                >
                  <CircleAlert
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    focusable="false"
                    className="mt-0.5 shrink-0"
                  />
                  {promoError || appliedError}
                </p>
              )}
              {cart.promoCode && (
                <button
                  type="button"
                  className="mt-xs min-h-[44px] font-body text-small underline underline-offset-4 hover:text-burgundy"
                  onClick={removePromo}
                >
                  Remove {cart.promoCode}
                </button>
              )}
            </form>
          )}

          <form onSubmit={checkPin} noValidate className="mt-md">
            <label htmlFor={pinId} className="field-label">
              Estimate delivery by PIN code
            </label>
            <div className="flex gap-sm">
              <input
                id={pinId}
                className="field-input min-w-0"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="Like 400050"
                value={pin}
                aria-describedby={`${pinId}-result`}
                onChange={(event) => {
                  const digits = event.target.value.replace(/\D/g, '').slice(0, 6);
                  setPin(digits);
                  typedPin.current = digits;
                  if (digits !== pin) setEstimate(null);
                }}
              />
              <button
                type="submit"
                className="btn btn-secondary shrink-0"
                aria-busy={checkingPin || undefined}
              >
                Check
              </button>
            </div>
            <p
              id={`${pinId}-result`}
              role="status"
              className={`mt-xs font-body text-small ${estimate && (!estimate.ok || !estimate.serviceable) ? 'text-error' : 'text-charcoal-muted'}`}
            >
              {checkingPin
                ? 'Checking…'
                : estimate
                  ? estimate.ok
                    ? estimate.etaLabel
                    : estimate.error
                  : ''}
            </p>
          </form>

          <dl className="mt-md space-y-sm border-t border-blush-mauve pt-md font-body text-body text-charcoal">
            <Row label="Subtotal" value={formatINR(totals.subtotal)} />
            {(totals.discount > 0 || (waiting && cart.promoCode)) && (
              <Row
                label={`Discount (${totals.discountCode ?? cart.promoCode})`}
                value={waiting ? '…' : `−${formatINR(totals.discount)}`}
              />
            )}
            <Row
              label="Shipping"
              value={totals.shipping === 0 ? 'Complimentary' : formatINR(totals.shipping)}
            />
            <div className="flex items-baseline justify-between border-t border-blush-mauve pt-sm">
              <dt className="font-medium">Total</dt>
              <dd className="font-display text-h3 text-burgundy tabular-nums">
                {formatINR(totals.total)}
              </dd>
            </div>
          </dl>
          <p className="mt-xs font-body text-small text-charcoal-muted">
            You pay online at checkout.
          </p>
          <a href="/checkout/" className="btn btn-primary mt-md w-full">
            Proceed to checkout
          </a>
        </aside>
      </div>

      <Suggestions products={suggestions} heading="You may also like" />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function Suggestions({ products, heading }: { products: Product[]; heading: string }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-2xl w-full text-left" aria-labelledby="suggestions-heading">
      <h2 id="suggestions-heading" className="font-display text-h3-mobile text-burgundy sm:text-h3">
        {heading}
      </h2>
      <ul className="mt-lg grid grid-cols-1 gap-lg sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
