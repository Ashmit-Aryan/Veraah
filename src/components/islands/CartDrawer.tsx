/**
 * CartDrawer — slide-in shopping bag dialog (full width on mobile, 420px from
 * `sm:` up). Empty shell works end to end: focus trap, Escape, backdrop click,
 * scroll lock, focus return, free-shipping progress, line items and quantity
 * steppers when the cart store has content.
 */
import { useRef } from 'react';
import { useStore } from '@nanostores/react';
import { Minus, Plus, ShoppingBag, X } from '@/lib/icons';
import { freeShippingThreshold } from '@/lib/config';
import { formatINR } from '@/lib/format';
import {
  cartCount,
  cartStore,
  cartSubtotal,
  freeShippingRemaining,
  maxQty,
  removeItem,
  setQty,
} from '@/stores/cart';
import { cartDrawerOpen, closeCartDrawer } from '@/stores/ui';
import { useDialog } from './useDialog';

export default function CartDrawer() {
  const open = useStore(cartDrawerOpen);
  const cart = useStore(cartStore);
  const count = useStore(cartCount);
  const subtotal = useStore(cartSubtotal);
  const remaining = useStore(freeShippingRemaining);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useDialog(open, closeCartDrawer, panelRef, closeRef);

  if (!open) return null;

  const progress = Math.min(100, Math.max(0, (subtotal / freeShippingThreshold) * 100));
  const itemCountLabel = `${count} ${count === 1 ? 'item' : 'items'}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close shopping bag"
        className="absolute inset-0 cursor-default bg-deep-oxblood/60"
        onClick={closeCartDrawer}
      />

      <div
        id="cart-drawer"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        tabIndex={-1}
        className="relative flex h-full w-full animate-slide-in-right flex-col border-l border-champagne-gold bg-ivory shadow-popover focus:outline-none sm:w-[420px] sm:max-w-full"
      >
        <header className="flex items-center justify-between gap-sm border-b border-champagne-gold px-lg py-md">
          <div className="flex items-baseline gap-sm">
            <h2
              id="cart-drawer-title"
              className="font-display text-h3-mobile text-burgundy sm:text-h3"
            >
              Your bag
            </h2>
            <span
              className="font-body text-small tracking-button text-charcoal-muted uppercase tabular-nums"
              aria-label={itemCountLabel}
            >
              ({count})
            </span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="btn-icon -mr-sm"
            aria-label="Close shopping bag"
            onClick={closeCartDrawer}
          >
            <X size={24} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          </button>
        </header>

        <div className="border-b border-blush-mauve bg-parchment px-lg py-md">
          <p className="font-body text-small text-charcoal">
            {remaining > 0 ? (
              <>
                Add{' '}
                <span className="font-medium text-burgundy tabular-nums">
                  {formatINR(remaining)}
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
            aria-valuenow={Math.min(subtotal, freeShippingThreshold)}
            className="mt-sm h-1 w-full overflow-hidden rounded-full bg-blush-mauve"
          >
            <div
              className="h-full rounded-full bg-burgundy transition-[width] duration-300 ease-brand"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-lg py-xl text-center">
              <img
                src="/illustrations/empty/empty-bag.svg"
                alt=""
                width="200"
                height="160"
                aria-hidden="true"
                className="h-32 w-auto"
              />
              <h3 className="mt-md font-display text-h3-mobile text-burgundy sm:text-h3">
                Your jewel box is empty
              </h3>
              <p className="mt-sm max-w-prose font-body text-body text-charcoal-muted">
                Discover hand-painted, reusable press-on sets crafted for your hands.
              </p>
              <a href="/shop/" onClick={closeCartDrawer} className="btn btn-primary mt-lg w-full">
                Shop all sets
              </a>
              <a
                href="/collections/"
                onClick={closeCartDrawer}
                className="btn btn-secondary mt-sm w-full"
              >
                Explore collections
              </a>
            </div>
          ) : (
            <ul className="divide-y divide-blush-mauve px-lg">
              {cart.items.map((item) => (
                <li key={item.key} className="flex gap-md py-lg">
                  <a
                    href={item.productSlug ? `/products/${item.productSlug}/` : '/shop/'}
                    onClick={closeCartDrawer}
                    className="block w-20 shrink-0 overflow-hidden rounded-xs border border-blush-mauve bg-blush-mauve"
                  >
                    <img
                      src={item.image || '/illustrations/empty/empty-bag.svg'}
                      alt={item.name}
                      width="160"
                      height="200"
                      className="aspect-[4/5] h-auto w-full object-cover"
                    />
                  </a>
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-md">
                    <div className="flex items-start justify-between gap-sm">
                      <div className="min-w-0">
                        <p className="font-body text-small font-medium text-charcoal">
                          {item.name}
                        </p>
                        {item.optionsLabel && (
                          <p className="mt-xs font-body text-small text-charcoal-muted">
                            {item.optionsLabel}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-body text-small font-medium text-burgundy tabular-nums">
                        {formatINR(item.unitPrice * item.qty)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <div className="inline-flex items-center rounded-xs border border-blush-mauve bg-parchment">
                        <button
                          type="button"
                          className="inline-flex h-11 w-11 items-center justify-center text-burgundy transition-colors duration-200 ease-brand hover:text-rose-wax disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Decrease quantity for ${item.name}`}
                          disabled={item.qty <= 1}
                          onClick={() => setQty(item.key, item.qty - 1)}
                        >
                          <Minus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                        </button>
                        <span
                          className="min-w-7 text-center font-body text-small tabular-nums"
                          aria-label={`Quantity ${item.qty}`}
                        >
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          className="inline-flex h-11 w-11 items-center justify-center text-burgundy transition-colors duration-200 ease-brand hover:text-rose-wax disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Increase quantity for ${item.name}`}
                          disabled={item.qty >= maxQty(item)}
                          onClick={() => setQty(item.key, item.qty + 1)}
                        >
                          <Plus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                        </button>
                      </div>
                      <button
                        type="button"
                        className="inline-flex min-h-[44px] items-center px-xs font-body text-small text-charcoal-muted underline underline-offset-4 transition-colors duration-200 ease-brand hover:text-burgundy"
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
          )}
        </div>

        {cart.items.length > 0 && (
          <footer className="border-t border-champagne-gold bg-parchment p-lg">
            <div className="flex items-center justify-between">
              <span className="font-body text-body text-charcoal">Subtotal</span>
              <span className="font-display text-h3 text-burgundy tabular-nums">
                {formatINR(subtotal)}
              </span>
            </div>
            <p className="mt-xs font-body text-small text-charcoal-muted">
              Taxes and promo codes calculated at checkout.
            </p>
            <a href="/checkout/" onClick={closeCartDrawer} className="btn btn-primary mt-md w-full">
              Proceed to checkout
            </a>
            <a href="/cart/" onClick={closeCartDrawer} className="btn btn-text mt-xs w-full">
              View bag
            </a>
          </footer>
        )}

        <div className="sr-only" aria-live="polite">
          {cart.items.length === 0 ? (
            <>
              Your bag is empty.
              <ShoppingBag size={1} aria-hidden="true" />
            </>
          ) : (
            `${itemCountLabel} in your bag. Subtotal ${formatINR(subtotal)}.`
          )}
        </div>
      </div>
    </div>
  );
}
