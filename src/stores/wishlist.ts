/** The wishlist: the slugs of the saved products, kept in the browser. */
import { z } from 'zod';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const wishlistStore = persistedAtom<string[]>(
  STORAGE_KEYS.wishlist,
  z.array(z.string()),
  [],
);

/** Toggle a product slug; returns true when it was added, false when removed. */
export function toggleWishlist(slug: string): boolean {
  const current = wishlistStore.get();
  const exists = current.includes(slug);
  wishlistStore.set(exists ? current.filter((item) => item !== slug) : [...current, slug]);
  return !exists;
}
