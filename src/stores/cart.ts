/**
 * The bag. It lives in this browser; what it costs comes from the backend (see useQuote), which
 * also corrects its prices and stock.
 */
import { computed } from 'nanostores';
import { z } from 'zod';
import { itemsInOrder, MAX_ITEMS_PER_ORDER } from '@/lib/pricing';
import { cartItemSchema, type CartItem } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const cartStateSchema = z.object({
  items: z.array(cartItemSchema),
  promoCode: z.string().nullable(),
  discountLabel: z.string().nullable(),
  updatedAt: z.string(),
});

export type CartState = z.infer<typeof cartStateSchema>;

const initialCart: CartState = {
  items: [],
  promoCode: null,
  discountLabel: null,
  updatedAt: '',
};

export const cartStore = persistedAtom<CartState>(STORAGE_KEYS.cart, cartStateSchema, initialCart);

export const countItems = ({ items }: CartState) =>
  items.reduce((total, item) => total + item.qty, 0);
export const cartCount = computed(cartStore, countItems);

export const cartSubtotal = computed(cartStore, (cart) =>
  cart.items.reduce((total, item) => total + item.unitPrice * item.qty, 0),
);

export type CartItemInput = Omit<CartItem, 'qty'> & { qty?: number };

/** Highest quantity a line can have: what the rest of the bag leaves of one order, or its stock. */
export function maxQty(item: Partial<Pick<CartItem, 'key' | 'kind' | 'stock'>>): number {
  if (item.kind === 'gift-card') return 1; // one card per person
  const others = cartStore.get().items.filter((line) => line.key !== item.key);
  const room = MAX_ITEMS_PER_ORDER - itemsInOrder(others);
  return Math.min(room, item.stock ?? room);
}

function clampQty(qty: number, max: number): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.min(max, Math.max(1, Math.round(qty)));
}

/**
 * Add a snapshotted line item; merges with an existing identical key.
 * Returns true when units were added, false when none were (sold out, or the line is already
 * at its limit). A false return can still refresh the line's stock and trim its quantity to it.
 */
export function addItem(input: CartItemInput): boolean {
  const current = cartStore.get();
  const existing = current.items.find((item) => item.key === input.key);
  const stock = input.stock ?? existing?.stock;
  const max = maxQty({ ...input, stock });
  if (max < 1 || (existing && existing.qty >= max)) {
    // Nothing is added, but keep the line's stock current and never hold more than is in stock.
    if (existing && (stock !== existing.stock || existing.qty > Math.max(1, max))) {
      const qty = Math.min(existing.qty, Math.max(1, max));
      cartStore.set({
        ...current,
        items: current.items.map((item) =>
          item.key === input.key ? { ...item, stock, qty } : item,
        ),
      });
    }
    return false;
  }
  const qty = clampQty(input.qty ?? 1, max);
  const items = existing
    ? current.items.map((item) =>
        item.key === input.key ? { ...item, stock, qty: clampQty(item.qty + qty, max) } : item,
      )
    : [...current.items, { ...input, qty }];

  cartStore.set({ ...current, items, updatedAt: new Date().toISOString() });
  return true;
}

/** Why `addItem` added nothing. */
export const limitMessage = (name: string): string =>
  itemsInOrder(cartStore.get().items) >= MAX_ITEMS_PER_ORDER
    ? `Your bag is full: one order can hold up to ${MAX_ITEMS_PER_ORDER} items`
    : `You've reached the limit for ${name}`;

/** Set a line's quantity (1 to its limit); values <= 0 remove the line. */
export function setQty(key: string, qty: number): void {
  const current = cartStore.get();
  if (qty <= 0) {
    removeItem(key);
    return;
  }
  cartStore.set({
    ...current,
    items: current.items.map((item) => {
      if (item.key !== key) return item;
      // A bag from before the limit may hold more; it can still shrink one at a time.
      const max = Math.max(1, maxQty(item), Math.min(item.qty, item.stock ?? item.qty));
      return { ...item, qty: clampQty(qty, max) };
    }),
    updatedAt: new Date().toISOString(),
  });
}

export function removeItem(key: string): void {
  const current = cartStore.get();
  cartStore.set({
    ...current,
    items: current.items.filter((item) => item.key !== key),
    updatedAt: new Date().toISOString(),
  });
}

/** Swap in re-priced lines (same keys) after the catalog changed, trimming quantities to the new stock. */
export function replaceItems(items: CartItem[]): void {
  const trimmed = items.map((item) => ({
    ...item,
    qty: clampQty(item.qty, Math.max(1, item.stock ?? item.qty)),
  }));
  cartStore.set({ ...cartStore.get(), items: trimmed, updatedAt: new Date().toISOString() });
}

/** Remember a promo code the user applied; the discount itself is always recomputed from the items. */
export function setPromo(code: string, label: string): void {
  cartStore.set({ ...cartStore.get(), promoCode: code, discountLabel: label });
}

export function removePromo(): void {
  cartStore.set({ ...cartStore.get(), promoCode: null, discountLabel: null });
}

export function clearCart(): void {
  cartStore.set({ ...initialCart, updatedAt: new Date().toISOString() });
}

/** Where a bag line links to: its product, bundle or the gift-card page. */
export function lineHref(item: CartItem): string {
  if (item.kind === 'bundle') return `/bundles/${item.key.replace(/^bundle:/, '')}/`;
  if (item.kind === 'gift-card') return '/gift-cards/';
  return item.productSlug ? `/products/${item.productSlug}/` : '/shop/';
}
