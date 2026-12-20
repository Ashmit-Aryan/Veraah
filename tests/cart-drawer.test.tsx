// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import CartDrawer from '../src/components/islands/CartDrawer';
import type { CartItem } from '../src/lib/schemas';
import { cartStore, clearCart } from '../src/stores/cart';
import { cartDrawerOpen } from '../src/stores/ui';
import { getPricingRules } from '../src/lib/api';

const rules = await getPricingRules();

// jsdom has no layout, so useDialog's visibility filter would see no focusable elements.
HTMLElement.prototype.getClientRects = () => [new DOMRect()] as unknown as DOMRectList;

const set: CartItem = {
  key: 'velvet-oxblood:v1',
  kind: 'variant',
  productSlug: 'velvet-oxblood',
  variantId: 'v1',
  name: 'Velvet Oxblood',
  image: '/x.svg',
  unitPrice: 1000,
  qty: 1,
};

const giftCard: CartItem = {
  key: 'giftcard:1',
  kind: 'gift-card',
  name: 'Gift card',
  image: '/x.svg',
  unitPrice: 1000,
  qty: 1,
  giftCard: {
    amount: 1000,
    recipientName: 'Riya',
    recipientEmail: 'riya@example.com',
    deliveryDate: '2026-12-25',
  },
};

function renderDrawer(items: CartItem[]) {
  cartStore.set({ ...cartStore.get(), items });
  cartDrawerOpen.set(true);
  return render(<CartDrawer shipping={rules.shipping} />);
}

describe('CartDrawer free-shipping message', () => {
  beforeEach(() => clearCart());
  afterEach(() => {
    cleanup();
    cartDrawerOpen.set(false);
  });

  it('does not count gift cards, matching what checkout charges for shipping', () => {
    // ₹1,000 of nails + ₹1,000 gift card: checkout charges shipping, because only the nails ship.
    const { container } = renderDrawer([set, giftCard]);
    expect(container.textContent).toContain('₹499');
    expect(container.textContent).not.toContain('unlocked');
  });

  it('says shipping is unlocked once shippable items reach the threshold', () => {
    const { container } = renderDrawer([{ ...set, unitPrice: 1499 }]);
    expect(container.textContent).toContain('unlocked');
  });
});
