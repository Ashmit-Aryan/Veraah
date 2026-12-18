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

export type CartItemInput = Omit<CartItem, 'qty'> & { qty?: number };

const MAX_QTY_PER_LINE = 10;

/** Highest quantity allowed on a line: 10, or less when stock is lower. */
export function maxQty(item: { stock?: number }): number {
  return Math.min(MAX_QTY_PER_LINE, item.stock ?? MAX_QTY_PER_LINE);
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
  const max = maxQty({ stock });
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

/** Set a line's quantity (1 to its limit); values <= 0 remove the line. */
export function setQty(key: string, qty: number): void {
  const current = cartStore.get();
  if (qty <= 0) {
    removeItem(key);
    return;
  }
  cartStore.set({
    ...current,
    items: current.items.map((item) =>
      item.key === key ? { ...item, qty: clampQty(qty, Math.max(1, maxQty(item))) } : item,
    ),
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
    qty: clampQty(item.qty, Math.max(1, maxQty(item))),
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
