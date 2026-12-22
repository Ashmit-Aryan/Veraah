// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CartPage from '../src/components/islands/CartPage';
import { policies } from '../src/lib/config';
import type { CartItem } from '../src/lib/schemas';
import { cartStore, clearCart } from '../src/stores/cart';
import { hydrateStores } from '../src/stores/persist';

const line = (patch: Partial<CartItem>): CartItem => ({
  key: 'velvet-oxblood:v1',
  kind: 'variant',
  productSlug: 'velvet-oxblood',
  variantId: 'v1',
  name: 'Velvet Oxblood',
  image: '/x.svg',
  unitPrice: 1000,
  qty: 1,
  ...patch,
});
const giftCard = line({
  key: 'giftcard:1',
  kind: 'gift-card',
  name: 'Gift card',
  unitPrice: 5000,
  giftCard: {
    amount: 5000,
    recipientName: 'Riya',
    recipientEmail: 'riya@example.com',
    deliveryDate: '2099-01-01',
  },
});

hydrateStores(); // now, or the first render would replace the bag set below with the saved one

describe('CartPage free-shipping bar', () => {
  afterEach(() => {
    cleanup();
    clearCart();
  });

  const bar = (items: CartItem[], freeShippingThreshold = 2000) => {
    cartStore.set({ ...cartStore.get(), items });
    const shipping = { ...policies.shipping, freeShippingThreshold };
    render(<CartPage suggestions={[]} rules={{ discounts: [], shipping }} />);
    const progress = screen.getByRole('progressbar', { name: 'Free shipping progress' });
    const width = (progress.firstElementChild as HTMLElement).style.width;
    return { now: progress.getAttribute('aria-valuenow'), width };
  };

  it('does not count gift cards, like the text above it', () => {
    expect(bar([line({}), giftCard])).toEqual({ now: '1000', width: '50%' });
    expect(document.body.textContent).toContain('₹1,000');
  });

  it('is full once shipping is free, also when it always is', () => {
    expect(bar([line({ unitPrice: 2500 })])).toEqual({ now: '2000', width: '100%' });
    cleanup();
    expect(bar([line({})], 0).width).toBe('100%');
  });
});
