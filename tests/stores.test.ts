import { beforeEach, describe, expect, it } from 'vitest';
import {
  addItem,
  cartCount,
  cartStore,
  cartSubtotal,
  clearCart,
  removeItem,
  replaceItems,
  setQty,
  type CartItemInput,
} from '../src/stores/cart';
import { toggleWishlist, wishlistCount, wishlistStore } from '../src/stores/wishlist';
import {
  cartDrawerOpen,
  closeCartDrawer,
  dismissToast,
  mobileMenuOpen,
  openCartDrawer,
  showToast,
  toastStore,
} from '../src/stores/ui';

const setItem: CartItemInput = {
  key: 'evening-oxblood:variant-1',
  kind: 'variant',
  productSlug: 'evening-oxblood',
  variantId: 'variant-1',
  name: 'Evening Oxblood Press-On Set',
  image: '/illustrations/wax-seal-rose.svg',
  optionsLabel: 'Almond · Medium · Size S',
  unitPrice: 1499,
};

describe('cart store skeleton', () => {
  beforeEach(() => {
    clearCart();
  });

  it('starts empty', () => {
    expect(cartStore.get().items).toEqual([]);
    expect(cartCount.get()).toBe(0);
    expect(cartSubtotal.get()).toBe(0);
  });

  it('adds, merges and clamps quantities with the subtotal', () => {
    addItem({ ...setItem, qty: 1 });
    expect(cartCount.get()).toBe(1);
    expect(cartSubtotal.get()).toBe(1499);

    addItem({ ...setItem, qty: 99 });
    expect(cartStore.get().items).toHaveLength(1);
    expect(cartStore.get().items[0].qty).toBe(10);

    clearCart();
    addItem({ ...setItem, unitPrice: 799, qty: 1 });
    expect(cartSubtotal.get()).toBe(799);
  });

  it('caps lines at stock and refuses sold-out or full lines', () => {
    expect(addItem({ ...setItem, stock: 2, qty: 5 })).toBe(true);
    expect(cartStore.get().items[0].qty).toBe(2);
    expect(addItem({ ...setItem, stock: 2 })).toBe(false);
    expect(addItem(setItem)).toBe(false); // re-add without stock keeps the saved cap
    setQty(setItem.key, 9);
    expect(cartStore.get().items[0].qty).toBe(2);

    clearCart();
    expect(addItem({ ...setItem, stock: 0 })).toBe(false);
    expect(cartStore.get().items).toEqual([]);
  });

  it("keeps a full line's stock current when stock drops below its quantity", () => {
    addItem({ ...setItem, stock: 12, qty: 5 });
    expect(addItem({ ...setItem, stock: 3 })).toBe(false); // already holds 5, limit is now 3
    expect(cartStore.get().items[0]).toMatchObject({ stock: 3, qty: 3 }); // trimmed to the new stock
    expect(addItem({ ...setItem, stock: 0 })).toBe(false); // sold out
    expect(cartStore.get().items[0].stock).toBe(0);
  });

  it('trims quantities to the new stock when lines are re-priced', () => {
    addItem({ ...setItem, stock: 12, qty: 5 });
    replaceItems([{ ...cartStore.get().items[0], stock: 2, unitPrice: 1599 }]);
    expect(cartStore.get().items[0]).toMatchObject({ qty: 2, stock: 2, unitPrice: 1599 });
  });

  it('holds 10 items in all, like one order; gift cards come on top, one each', () => {
    const giftCard = {
      ...setItem,
      key: 'giftcard:1',
      kind: 'gift-card' as const,
      stock: undefined,
      giftCard: {
        amount: 1000,
        recipientName: 'Riya',
        recipientEmail: 'riya@example.com',
        deliveryDate: '2099-01-01',
      },
    };
    addItem({ ...setItem, key: 'a', stock: 50, qty: 6 });
    addItem(giftCard);
    expect(addItem({ ...setItem, key: 'b', stock: 50, qty: 6 })).toBe(true); // 4 more fit
    expect(addItem({ ...setItem, key: 'c', stock: 50 })).toBe(false);
    setQty('a', 9);
    setQty('giftcard:1', 2);
    expect(cartStore.get().items.map((i) => i.qty)).toEqual([6, 1, 4]);
  });

  it('lets a bag from before the limit shrink one at a time', () => {
    const line = { ...setItem, stock: 50 };
    cartStore.set({
      ...cartStore.get(),
      items: [
        { ...line, key: 'a', qty: 10 },
        { ...line, key: 'b', qty: 5 },
      ],
    });
    setQty('b', 4);
    expect(cartStore.get().items[1]!.qty).toBe(4);
  });

  it('updates quantities and removes lines', () => {
    addItem({ ...setItem, qty: 1 });
    setQty(setItem.key, 3);
    expect(cartCount.get()).toBe(3);
    expect(cartSubtotal.get()).toBe(1499 * 3);

    setQty(setItem.key, 0);
    expect(cartStore.get().items).toEqual([]);

    addItem({ ...setItem, qty: 1 });
    removeItem(setItem.key);
    expect(cartStore.get().items).toHaveLength(0);
  });
});

describe('wishlist store skeleton', () => {
  beforeEach(() => {
    wishlistStore.set([]);
  });

  it('toggles slugs and tracks count', () => {
    expect(toggleWishlist('evening-oxblood')).toBe(true);
    expect(wishlistCount.get()).toBe(1);
    expect(toggleWishlist('evening-oxblood')).toBe(false);
    expect(wishlistStore.get()).toEqual([]);
  });
});

describe('ui store skeleton', () => {
  it('opens and closes drawers and menus', () => {
    expect(cartDrawerOpen.get()).toBe(false);
    openCartDrawer();
    expect(cartDrawerOpen.get()).toBe(true);
    closeCartDrawer();
    expect(cartDrawerOpen.get()).toBe(false);
    expect(mobileMenuOpen.get()).toBe(false);
  });

  it('shows a toast and dismisses only the current id', () => {
    showToast('Saved', 'success');
    const current = toastStore.get();
    expect(current?.message).toBe('Saved');
    expect(current?.tone).toBe('success');

    dismissToast((current?.id ?? 0) + 1);
    expect(toastStore.get()).not.toBeNull();
    dismissToast(current?.id);
    expect(toastStore.get()).toBeNull();
  });
});
