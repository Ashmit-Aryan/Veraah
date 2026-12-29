/**
 * HeaderActions — search, account, wishlist links and the bag button with a
 * live item-count badge. Hydrated with `client:load` inside Navbar.
 */
import { useStore } from '@nanostores/react';
import { Heart, Search, ShoppingBag, UserRound } from '@/lib/icons';
import { iconDefaults } from '@/lib/icons';
import { cartStore, countItems } from '@/stores/cart';
import { openCartDrawer } from '@/stores/ui';

export default function HeaderActions() {
  // Empty first, like the server's page: another island may have loaded the saved bag already, and
  // React would throw the header away and draw it again.
  const count = countItems(useStore(cartStore, { ssr: 'initial' }));
  const itemLabel = `${count} ${count === 1 ? 'item' : 'items'}`;
  const bagLabel = count > 0 ? `Open shopping bag, ${itemLabel}` : 'Open shopping bag, empty';

  return (
    <div className="flex items-center justify-end gap-xs">
      <a href="/search/" className="btn-icon" aria-label="Search Veraah">
        <Search {...iconDefaults} aria-hidden="true" focusable="false" />
      </a>
      <a href="/account/" className="btn-icon hidden sm:inline-flex" aria-label="Your account">
        <UserRound {...iconDefaults} aria-hidden="true" focusable="false" />
      </a>
      <a href="/wishlist/" className="btn-icon hidden sm:inline-flex" aria-label="Wishlist">
        <Heart {...iconDefaults} aria-hidden="true" focusable="false" />
      </a>
      <button
        type="button"
        className="btn-icon relative"
        aria-label={bagLabel}
        aria-haspopup="dialog"
        onClick={openCartDrawer}
      >
        <ShoppingBag {...iconDefaults} aria-hidden="true" focusable="false" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="text-xs absolute top-0.5 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-burgundy px-1 font-body leading-none font-medium text-parchment tabular-nums"
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {count > 0 ? `${itemLabel} in your bag` : ''}
      </span>
    </div>
  );
}
