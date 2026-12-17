/**
 * Cart store (milestone b skeleton).
 *
 * Persisted shape, derived counts/progress and pure client actions used by the
 * bag badge and CartDrawer. Pricing/discounts arrive with `lib/pricing.ts` in
 * milestone (e); until then subtotal is the simple sum of `unitPrice × qty`.
 */
import { computed } from 'nanostores';
import { z } from 'zod';
import { cartItemSchema, type CartItem } from '@/lib/schemas';
import { freeShippingThreshold } from '@/lib/config';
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

export const cartCount = computed(cartStore, (cart) =>
  cart.items.reduce((total, item) => total + item.qty, 0),
);

export const cartSubtotal = computed(cartStore, (cart) =>
  cart.items.reduce((total, item) => total + item.unitPrice * item.qty, 0),
);

export const freeShippingRemaining = computed(cartSubtotal, (subtotal) =>
  Math.max(0, freeShippingThreshold - subtotal),
);

export const cartIsEmpty = computed(cartStore, (cart) => cart.items.length === 0);

export type CartItemInput = Omit<CartItem, 'qty'> & { qty?: number };

function clampQty(qty: number): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.min(10, Math.max(1, Math.round(qty)));
}

/** Add a snapshotted line item; merges with an existing identical key. */
export function addItem(input: CartItemInput): void {
  const qty = clampQty(input.qty ?? 1);
  const current = cartStore.get();
  const existing = current.items.find((item) => item.key === input.key);
  const items = existing
    ? current.items.map((item) =>
        item.key === input.key ? { ...item, qty: clampQty(item.qty + qty) } : item,
      )
    : [...current.items, { ...input, qty }];

  cartStore.set({ ...current, items, updatedAt: new Date().toISOString() });
}

/** Set a line's quantity (1–10); values <= 0 remove the line. */
export function setQty(key: string, qty: number): void {
  const current = cartStore.get();
  if (qty <= 0) {
    removeItem(key);
    return;
  }
  const nextQty = clampQty(qty);
  cartStore.set({
    ...current,
    items: current.items.map((item) => (item.key === key ? { ...item, qty: nextQty } : item)),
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

export function clearCart(): void {
  cartStore.set({ ...initialCart, updatedAt: new Date().toISOString() });
}
