/**
 * Wishlist store (milestone b skeleton) — persisted product slugs.
 */
import { computed } from 'nanostores';
import { z } from 'zod';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const wishlistStore = persistedAtom<string[]>(
  STORAGE_KEYS.wishlist,
  z.array(z.string()),
  [],
);

export const wishlistCount = computed(wishlistStore, (slugs) => slugs.length);

export function isWishlisted(slug: string): boolean {
  return wishlistStore.get().includes(slug);
}

/** Toggle a product slug; returns true when it was added, false when removed. */
export function toggleWishlist(slug: string): boolean {
  const current = wishlistStore.get();
  const exists = current.includes(slug);
  wishlistStore.set(exists ? current.filter((item) => item !== slug) : [...current, slug]);
  return !exists;
}
