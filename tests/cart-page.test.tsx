// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CartPage from '../src/components/islands/CartPage';
import type { CartItem } from '../src/lib/schemas';
import { cartStore, clearCart } from '../src/stores/cart';
import { hydrateStores } from '../src/stores/persist';
import { settings } from './setup';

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
    const shipping = { ...settings.shipping, freeShippingThreshold };
    render(<CartPage suggestions={[]} shipping={shipping} />);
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

describe('CartPage with a promo code', () => {
  afterEach(() => {
    cleanup();
    clearCart();
  });

  it('keeps a place for the discount until the backend answers, so nothing jumps', async () => {
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (answer = resolve)));
    const items = [line({})];
    const code = { promoCode: 'WELCOME10', discountLabel: '10% off' };
    cartStore.set({ ...cartStore.get(), items, ...code });
    render(<CartPage suggestions={[]} shipping={settings.shipping} />);
    const discount = () => screen.getByText('Discount (WELCOME10)').nextElementSibling?.textContent;
    expect(discount()).toBe('…');
    const totals = {
      subtotal: 1000,
      discount: 100,
      discountCode: 'WELCOME10',
      discountLabel: '10% off',
      promoError: null,
      shipping: 100,
      total: 1000,
      freeShippingRemaining: 599,
      itemCount: 1,
    };
    answer(Response.json({ items, changes: [], totals }));
    await vi.waitFor(() => expect(discount()).toBe('−₹100'));
  });
});

describe('CartPage when the backend refuses the bag', () => {
  afterEach(() => {
    cleanup();
    clearCart();
  });

  it('says why, and the line can still be removed', async () => {
    const error = 'Velvet Oxblood is no longer available.';
    vi.stubGlobal('fetch', async () =>
      Response.json({ error, code: 'unavailable', key: line({}).key }, { status: 409 }),
    );
    cartStore.set({ ...cartStore.get(), items: [line({})] });
    render(<CartPage suggestions={[]} shipping={settings.shipping} />);
    expect((await screen.findByRole('alert')).textContent).toContain(error);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Velvet Oxblood from bag' }));
    expect(cartStore.get().items).toEqual([]);
  });

  it('shows what is left, what is sold out and how much one order can hold', () => {
    const items = [
      line({ key: 'a', qty: 9, stock: 9 }),
      line({ key: 'b', name: 'Lavender Mist', qty: 1, stock: 0 }),
    ];
    cartStore.set({ ...cartStore.get(), items });
    render(<CartPage suggestions={[]} shipping={settings.shipping} />);
    expect(document.body.textContent).toContain('Only 9 left.');
    expect(document.body.textContent).toContain('Sold out.');
    expect(document.body.textContent).toContain('One order can hold up to 10 items');
  });
});

describe('CartPage PIN check', () => {
  afterEach(() => {
    cleanup();
    clearCart();
  });

  it('shows the courier’s answer, but not for a PIN code that was changed meanwhile', async () => {
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal('fetch', (url: string | URL | Request) =>
      String(url).includes('delivery/')
        ? new Promise<Response>((resolve) => (answer = resolve))
        : new Promise<Response>(() => {}),
    );
    cartStore.set({ ...cartStore.get(), items: [line({})] });
    render(<CartPage suggestions={[]} shipping={settings.shipping} />);
    const pin = screen.getByLabelText('Estimate delivery by PIN code');
    const check = async (typed: string, etaLabel: string, next = typed) => {
      fireEvent.change(pin, { target: { value: typed } });
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      await screen.findByText('Checking…');
      fireEvent.change(pin, { target: { value: next } });
      answer(Response.json({ ok: true, serviceable: false, etaLabel }));
      await vi.waitFor(() => expect(screen.queryByText('Checking…')).toBeNull());
    };
    await check('190001', 'Not there yet.');
    expect(document.body.textContent).toContain('Not there yet.');
    await check('190002', 'Too late.', '400050');
    expect(document.body.textContent).not.toContain('Too late.');
  });
});

describe('CartPage with an empty bag', () => {
  afterEach(() => {
    cleanup();
    clearCart();
  });

  it('asks where the nails are, in capitals', () => {
    clearCart();
    render(<CartPage suggestions={[]} shipping={settings.shipping} />);
    const heading = screen.getByRole('heading', { name: 'Girl, where are the nails?' });
    expect(heading.classList).toContain('uppercase');
    expect(screen.getByText('This cart needs a little drama!')).toBeTruthy();
  });
});
