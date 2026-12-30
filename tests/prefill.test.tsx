// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CheckoutForm from '../src/components/islands/CheckoutForm';
import CustomOrderForm from '../src/components/islands/CustomOrderForm';
import { cartStore, clearCart } from '../src/stores/cart';
import { hydrateStores } from '../src/stores/persist';
import { quoteFor, settings } from './setup';

const user = {
  name: 'Ananya Rani Mehta',
  email: 'ananya@example.com',
  role: 'shopper',
  phone: '9876543210',
};

function signedIn(who: object | null) {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    if (path === '/auth/me') return Response.json({ user: who });
    return Response.json(quoteFor(JSON.parse(String(init.body))));
  });
}
const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;

hydrateStores();
afterEach(() => {
  cleanup();
  clearCart();
});

const checkout = () => {
  cartStore.set({
    ...cartStore.get(),
    items: [
      {
        key: 'velvet-oxblood:v1',
        kind: 'variant',
        productSlug: 'velvet-oxblood',
        variantId: 'v1',
        name: 'Velvet Oxblood',
        image: '/x.svg',
        unitPrice: 1299,
        qty: 1,
      },
    ],
  });
  return render(<CheckoutForm shipping={settings.shipping} payments={settings.payments} />);
};

describe('forms fill themselves in from the account', () => {
  it('fills the checkout, and what is changed stays changed', async () => {
    signedIn(user);
    checkout();
    await waitFor(() => expect(value('Email')).toBe(user.email));
    expect(value('Mobile number')).toBe(user.phone);
    expect(value('First name')).toBe('Ananya');
    expect(value('Last name')).toBe('Rani Mehta');
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Riya' } });
    expect(value('First name')).toBe('Riya');
  });

  it('fills the custom order form', async () => {
    signedIn(user);
    render(<CustomOrderForm whatsapp={false} />);
    await waitFor(() => expect(value('Email')).toBe(user.email));
    expect(value('Name')).toBe(user.name);
    expect(value('WhatsApp number')).toBe(user.phone);
  });

  it('leaves what was typed before the account was known', async () => {
    signedIn(user);
    render(<CustomOrderForm whatsapp={false} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'A gift for Riya' } });
    await waitFor(() => expect(value('Email')).toBe(user.email));
    expect(value('Name')).toBe('A gift for Riya');
  });
});
