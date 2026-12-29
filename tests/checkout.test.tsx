// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutForm from '../src/components/islands/CheckoutForm';
import type { CartItem, PaymentMethod } from '../src/lib/schemas';
import { cartStore, clearCart, setQty } from '../src/stores/cart';
import { hydrateStores } from '../src/stores/persist';
import { quoteFor, settings } from './setup';

const { shipping } = settings;
const set: CartItem = {
  key: 'velvet-oxblood:v1',
  kind: 'variant',
  productSlug: 'velvet-oxblood',
  variantId: 'v1',
  name: 'Velvet Oxblood',
  image: '/x.svg',
  unitPrice: 1299,
  qty: 1,
};
type Call = { path: string; body: Record<string, unknown>; key: string | null };
let orders: Call[];
/** What the backend answers to POST /orders, one after the other. */
let answers: (Response | Error)[];

function show(
  items: CartItem[],
  methods: PaymentMethod[] = ['upi', 'card', 'wallet'],
  byHand = false,
) {
  cartStore.set({ ...cartStore.get(), items });
  return render(
    <CheckoutForm
      shipping={shipping}
      payments={{ methods, demo: methods.length > 1, byHand, giftCards: methods.length > 1 }}
    />,
  );
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
function fillAddress() {
  type('Email', 'ananya@example.com');
  type('Mobile number', '9876543210');
  type('First name', 'Ananya');
  type('Last name', 'Mehta');
  type('Street address & apartment', '14B Pali Hill');
  type('City', 'Mumbai');
  type('State', 'Maharashtra');
  type('PIN code', '400050');
}
const placeOrder = () =>
  act(async () => {
    fireEvent.submit(document.querySelector('#checkout-form')!);
  });

hydrateStores();

beforeEach(() => {
  sessionStorage.clear();
  orders = [];
  answers = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const body = JSON.parse(String(init.body));
    if (path === '/quote') return Response.json(quoteFor(body));
    orders.push({ path, body, key: new Headers(init.headers).get('Idempotency-Key') });
    const answer = answers.shift();
    if (answer instanceof Error || !answer) throw answer ?? new Error('no answer');
    return answer;
  });
});
afterEach(() => {
  cleanup();
  clearCart();
});

describe('ways to pay', () => {
  it('offers only the ones that are open, and picks the first', () => {
    show([set], ['wallet']);
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect((screen.getByRole('radio', { name: /Wallet/ }) as HTMLInputElement).checked).toBe(true);
    expect(document.body.textContent).not.toContain('Demo checkout');
  });

  it('by hand, it says why and asks for no app', () => {
    show([set], ['upi'], true);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByLabelText('UPI app')).toBeNull();
    expect(document.body.textContent).toContain('small atelier');
  });

  it('takes no orders, and keeps the bag, while none is open', () => {
    show([set], []);
    expect(document.body.textContent).toContain('not taking orders yet');
    expect(screen.queryByRole('button', { name: /Place order/ })).toBeNull();
    expect(cartStore.get().items).toHaveLength(1);
  });
});

describe('placing an order', () => {
  it('sends the total on screen, and the same key when trying again after a lost connection', async () => {
    show([set]);
    fillAddress();
    await waitFor(() => expect(screen.getAllByText('₹1,399').length).toBeGreaterThan(0));
    answers = [
      new Error('offline'),
      Response.json({ error: 'Sold out.', code: 'sold-out' }, { status: 409 }),
    ];
    await placeOrder();
    expect(screen.getByRole('alert').textContent).toContain('couldn’t reach the shop');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    await placeOrder();
    expect(orders.map((o) => o.body.expectedTotal)).toEqual([1399, 1399]); // 1,299 + 100
    expect(orders[0]!.key).toMatch(/^[\w-]{16,100}$/);
    expect(orders[1]!.key).toBe(orders[0]!.key);
    expect(screen.getByRole('link', { name: 'Review your bag' })).toBeTruthy();
  });

  it('does not invite a second payment when the first may have gone through', async () => {
    show([set]);
    fillAddress();
    answers = [
      Response.json(
        { error: 'Please don’t pay again.', code: 'payment-unconfirmed', orderId: 'VRH-2049' },
        { status: 502 },
      ),
    ];
    await placeOrder();
    expect(screen.getByRole('alert').textContent).toContain('don’t pay again');
    expect(screen.queryByRole('button', { name: /again|Retry/ })).toBeNull();
  });

  it('shows a price that changed at the last moment, and asks before buying', async () => {
    show([set]);
    fillAddress();
    const items = [{ ...set, unitPrice: 1399 }];
    const answer = {
      error: 'Some prices in your bag have changed.',
      code: 'price-changed',
      ...quoteFor({ items }),
      changes: [{ label: 'Velvet Oxblood', from: 1299, to: 1399 }],
    };
    answers = [Response.json(answer, { status: 409 }), new Error('offline')];
    await placeOrder();
    expect(screen.getByRole('alert').textContent).toContain('₹1,299 → ₹1,399');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Accept new prices and place order' }));
    });
    expect(orders.map((o) => o.body.expectedTotal)).toEqual([1399, 1499]);
  });

  it('a code that stopped working can be taken off', async () => {
    cartStore.set({ ...cartStore.get(), promoCode: 'VERAAH10', discountLabel: '10% off' });
    show([set]);
    fillAddress();
    const totals = quoteFor({ items: [set] }).totals;
    const answer = { error: 'VERAAH10 isn’t active right now.', code: 'promo', totals };
    answers = [Response.json(answer, { status: 409 })];
    await placeOrder();
    fireEvent.click(screen.getByRole('button', { name: 'Remove the code' }));
    expect(cartStore.get().promoCode).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a code used before: says so with the total without it, and goes on without the code', async () => {
    cartStore.set({ ...cartStore.get(), promoCode: 'VELVET250', discountLabel: '₹250 off' });
    const items = [{ ...set, qty: 2 }];
    show(items);
    fillAddress();
    await waitFor(() => expect(screen.getAllByText('₹2,348').length).toBeGreaterThan(0));
    const error = 'You have already used VELVET250. Each code works once per customer.';
    const { totals } = quoteFor({ items, promoCode: 'VELVET250', usedCodes: ['VELVET250'] });
    expect(totals.promoError).toBe(error);
    answers = [
      Response.json({ error, code: 'promo', totals }, { status: 409 }),
      new Error('offline'),
    ];
    await placeOrder();
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(error);
    expect(alert.textContent).toContain('Without the code, your total is ₹2,598.');
    // The button they pressed is far below the message, on a phone out of sight of it.
    expect(document.activeElement).toBe(alert);
    expect(document.body.textContent).not.toContain('₹250 off');

    fireEvent.click(screen.getByRole('button', { name: 'Remove the code' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Place order — ₹2,598');
    await placeOrder();
    expect(orders[1]!.body).toMatchObject({ expectedTotal: 2598 });
    expect(orders[1]!.body.promoCode).toBeUndefined();
  });

  it('a code that doesn’t count is said before they order, and removing it in the summary is enough', async () => {
    cartStore.set({ ...cartStore.get(), promoCode: 'VELVET250', discountLabel: '₹250 off' });
    show([set]); // below the code's minimum
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Add ₹700 more to use VELVET250'),
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('removing the code never hides a warning about a payment', async () => {
    cartStore.set({ ...cartStore.get(), promoCode: 'VELVET250', discountLabel: '₹250 off' });
    show([{ ...set, qty: 2 }]);
    fillAddress();
    answers = [
      Response.json(
        { error: 'Please don’t pay again.', code: 'payment-unconfirmed' },
        { status: 502 },
      ),
    ];
    await placeOrder();
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
    expect(screen.getByRole('alert').textContent).toContain('don’t pay again');
  });

  it('shows what the backend says about a field next to that field', async () => {
    show([set]);
    fillAddress();
    const fields = { 'shippingAddress.pin': 'We don’t deliver to this PIN code yet.' };
    answers = [Response.json({ error: 'No.', fields }, { status: 409 })];
    await placeOrder();
    const pin = screen.getByLabelText('PIN code');
    expect(pin.getAttribute('aria-invalid')).toBe('true');
    const [error] = pin.getAttribute('aria-describedby')!.split(' '); // before the field's hint
    expect(document.getElementById(error!)?.textContent).toContain('don’t deliver');
  });
});

it('shows new prices from the backend, and ignores an answer that comes too late', async () => {
  const waiting: { body: { items: CartItem[] }; answer(price: number): void }[] = [];
  vi.stubGlobal(
    'fetch',
    (_url: string, init: RequestInit) =>
      new Promise((resolve) => {
        const body = JSON.parse(String(init.body));
        const answer = (price: number) => {
          const items = body.items.map((i: CartItem) => ({ ...i, unitPrice: price }));
          const changes = body.items.flatMap((i: CartItem) =>
            i.unitPrice === price ? [] : [{ label: i.name, from: i.unitPrice, to: price }],
          );
          resolve(Response.json({ ...quoteFor({ ...body, items }), changes }));
        };
        waiting.push({ body, answer });
      }),
  );
  show([set]);
  await waitFor(() => expect(waiting).toHaveLength(1));
  act(() => setQty(set.key, 2)); // asks again
  await waitFor(() => expect(waiting).toHaveLength(2));
  await act(async () => waiting[1]!.answer(1299));
  expect(screen.getAllByText('₹2,598').length).toBeGreaterThan(0);
  await act(async () => waiting[0]!.answer(999)); // the old question
  expect(cartStore.get().items[0]!.unitPrice).toBe(1299);

  act(() => setQty(set.key, 1));
  await waitFor(() => expect(waiting).toHaveLength(3));
  await act(async () => waiting[2]!.answer(1399));
  expect(cartStore.get().items[0]!.unitPrice).toBe(1399);
  expect(document.body.textContent).toContain('Velvet Oxblood: ₹1,299 → ₹1,399');
});
