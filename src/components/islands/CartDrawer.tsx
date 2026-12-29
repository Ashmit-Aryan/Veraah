/**
 * CartDrawer — slide-in shopping bag dialog (full width on mobile, 420px from
 * `sm:` up). Empty shell works end to end: focus trap, Escape, backdrop click,
 * scroll lock, focus return, free-shipping progress, line items and quantity
 * steppers when the cart store has content.
 */
import { useEffect, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { ShoppingBag, X } from '@/lib/icons';
import { formatINR } from '@/lib/format';
import {
  calculateTotals,
  itemsInOrder,
  MAX_ITEMS_PER_ORDER,
  type ShippingSettings,
} from '@/lib/pricing';
import { cartCount, cartStore, cartSubtotal, lineHref, removeItem } from '@/stores/cart';
import { cartDrawerOpen, closeCartDrawer } from '@/stores/ui';
import QuantityStepper from './QuantityStepper';
import { useDialog } from './useDialog';

const EMPTY_BAG = '/illustrations/empty/empty-bag.svg';

export default function CartDrawer({ shipping }: { shipping: ShippingSettings }) {
  const { freeShippingThreshold } = shipping;
  // It can be opened before this part of the page is ready; the server always sends it closed.
  const open = useStore(cartDrawerOpen, { ssr: 'initial' });
  const cart = useStore(cartStore);
  const count = useStore(cartCount);
  const subtotal = useStore(cartSubtotal);
  // Same rule as the cart page and checkout (gift cards don't ship, so they don't count).
  // No promo code in the drawer, so it needs no codes (and none are written into every page).
  const { freeShippingRemaining: remaining } = calculateTotals({
    items: cart.items,
    rules: { discounts: [], shipping },
  });
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Loaded before the bag is opened, and kept, so they show together with it.
  const pictures = useRef<HTMLImageElement[]>([]);
  const addresses = (
    cart.items.length > 0 ? cart.items.map((item) => item.image || EMPTY_BAG) : [EMPTY_BAG]
  ).join('\n');
  useEffect(() => {
    pictures.current = addresses.split('\n').map((src) => {
      const picture = new Image();
      picture.fetchPriority = 'low';
      picture.src = src;
      return picture;
    });
  }, [addresses]);

  useDialog(open, closeCartDrawer, panelRef, closeRef);

  if (!open) return null;

  const progress = Math.min(100, Math.max(0, (1 - remaining / freeShippingThreshold) * 100));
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
            aria-valuenow={freeShippingThreshold - remaining}
            className="mt-sm h-1 w-full overflow-hidden rounded-full bg-blush-mauve"
          >
            <div
              className="h-full rounded-full bg-burgundy transition-[width] duration-200 ease-brand"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-lg py-xl text-center">
              <img
                src={EMPTY_BAG}
                alt=""
                decoding="sync"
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
                    href={lineHref(item)}
                    onClick={closeCartDrawer}
                    className="block w-20 shrink-0 self-start overflow-hidden rounded-xs border border-blush-mauve bg-blush-mauve"
                  >
                    <img
                      src={item.image || EMPTY_BAG}
                      alt={item.name}
                      decoding="sync"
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
                      <QuantityStepper item={item} />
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
              Delivery and promo codes come in the next steps.
              {itemsInOrder(cart.items) >= MAX_ITEMS_PER_ORDER &&
                ` One order can hold up to ${MAX_ITEMS_PER_ORDER} items.`}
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
