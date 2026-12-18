/**
 * WishlistPage — the saved sets, resolved against the live catalogue (current prices and badges).
 * Each card's heart removes it; Add to bag works as everywhere else.
 */
import { useStore } from '@nanostores/react';
import { pluralize } from '@/lib/format';
import type { Product } from '@/lib/schemas';
import { wishlistStore } from '@/stores/wishlist';
import ProductCard from './ProductCard';
import { useHydrated } from './useHydrated';

export default function WishlistPage({ products }: { products: Product[] }) {
  const slugs = useStore(wishlistStore);
  const hydrated = useHydrated();
  if (!hydrated) return <div className="min-h-[24rem]" aria-busy="true" />;

  // Saved order, newest last; slugs no longer in the catalogue are skipped.
  const saved = slugs.flatMap((slug) => products.find((product) => product.slug === slug) ?? []);

  if (saved.length === 0) {
    return (
      <div className="max-w-[32rem] rounded-md border border-blush-mauve bg-ivory p-lg">
        <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">Nothing saved yet</h2>
        <p className="mt-sm font-body text-body text-charcoal-muted">
          Tap the heart on any set to keep it here for later.
        </p>
        <a href="/shop/" className="btn btn-primary mt-lg">
          Shop all sets
        </a>
      </div>
    );
  }

  return (
    <>
      <p className="font-body text-body text-charcoal-muted" aria-live="polite">
        {pluralize(saved.length, 'saved item')}
      </p>
      <ul className="mt-lg grid grid-cols-2 gap-x-base gap-y-xl lg:grid-cols-4 lg:gap-lg">
        {saved.map((product) => (
          <li key={product.slug}>
            <ProductCard product={product} headingLevel="h2" />
          </li>
        ))}
      </ul>
    </>
  );
}
