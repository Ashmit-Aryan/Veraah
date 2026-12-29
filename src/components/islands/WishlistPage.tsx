/**
 * WishlistPage — the saved sets, resolved against the live catalogue (current prices and badges).
 * Each card's heart removes it; Add to bag works as everywhere else.
 */
import { useStore } from '@nanostores/react';
import { useEffect, useRef } from 'react';
import { pluralize } from '@/lib/format';
import { findProduct } from '@/lib/product-options';
import type { Product } from '@/lib/schemas';
import { wishlistStore } from '@/stores/wishlist';
import ProductCard from './ProductCard';
import { Lines, Loading, ProductCardShape } from './Skeleton';
import { useHydrated } from './useHydrated';

export default function WishlistPage({ products }: { products: Product[] }) {
  const slugs = useStore(wishlistStore);
  const hydrated = useHydrated();
  // Saved order, newest last; slugs no longer in the catalogue are skipped.
  const saved = slugs.flatMap((slug) => products.find((product) => product.slug === slug) ?? []);

  // A saved set whose address changed is saved under the new one, so its heart still works.
  useEffect(() => {
    const now = [...new Set(slugs.map((slug) => findProduct(products, slug)?.slug ?? slug))];
    if (now.join() !== slugs.join()) wishlistStore.set(now);
  }, [slugs, products]);

  // Removing a set removes its focused heart too: move focus to the count (or empty state).
  const status = useRef<HTMLElement>(null);
  const previous = useRef(saved.length);
  useEffect(() => {
    const removed = saved.length < previous.current;
    previous.current = saved.length;
    if (removed && (!document.activeElement || document.activeElement === document.body)) {
      status.current?.focus();
    }
  }, [saved.length]);

  if (!hydrated) {
    return (
      <Loading>
        <Lines widths={['w-28']} />
        <div className="mt-lg grid grid-cols-2 gap-x-base gap-y-xl lg:grid-cols-4 lg:gap-lg">
          {[1, 2, 3, 4].map((i) => (
            <ProductCardShape key={i} />
          ))}
        </div>
      </Loading>
    );
  }

  if (saved.length === 0) {
    return (
      <div
        ref={status as React.RefObject<HTMLDivElement>}
        tabIndex={-1}
        className="max-w-[32rem] rounded-md border border-blush-mauve bg-ivory p-lg"
      >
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
      <p
        ref={status as React.RefObject<HTMLParagraphElement>}
        tabIndex={-1}
        className="font-body text-body text-charcoal-muted"
        aria-live="polite"
      >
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
