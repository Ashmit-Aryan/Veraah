/**
 * WishlistButton — heart toggle synced to the persisted wishlist store.
 * aria-pressed announces the state; saved state fills the heart + toast.
 */
import { Heart } from '@/lib/icons';
import { toggleWishlist } from '@/stores/wishlist';
import { useStore } from '@nanostores/react';
import { wishlistStore } from '@/stores/wishlist';
import { showToast } from '@/stores/ui';

export interface WishlistButtonProps {
  slug: string;
  name: string;
  className?: string;
}

export default function WishlistButton({ slug, name, className = '' }: WishlistButtonProps) {
  // Not saved first, like the server's page: React doesn't correct attributes that differ from it.
  const saved = useStore(wishlistStore, { ssr: 'initial' }).includes(slug);

  function handleToggle() {
    const added = toggleWishlist(slug);
    showToast(
      added ? `${name} saved to your wishlist` : `${name} removed from your wishlist`,
      added ? 'success' : 'default',
    );
  }

  return (
    <button
      type="button"
      className={`btn-icon ${className}`.trim()}
      aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      aria-pressed={saved}
      onClick={handleToggle}
    >
      <Heart
        size={20}
        strokeWidth={1.5}
        fill={saved ? 'currentColor' : 'none'}
        aria-hidden="true"
        focusable="false"
      />
    </button>
  );
}
