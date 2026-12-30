// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReturnRequestForm from '../src/components/islands/ReturnRequestForm';
import { rememberOrder } from '../src/lib/order-handoff';

const item = (key: string, name: string, optionsLabel?: string) => ({
  key,
  name,
  optionsLabel,
  image: '/x.svg',
  qty: 1,
});
const oxblood = item('a', 'Velvet Oxblood', 'Almond · Medium · M');
const pusher = item('b', 'Cuticle Pusher');
let sent: { path: string; body?: Record<string, string> }[];

/** `items` are those of order VRH-1001, which belongs to ananya@example.com. */
function backend(items: object[], user: object | null = null) {
  sent = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    sent.push({ path, body });
    if (path === '/auth/me') return Response.json({ user });
    if (path === '/returns') return Response.json({ reference: 'RET-1', message: 'Thanks.' });
    if (body.email !== 'ananya@example.com') return Response.json({ error: 'x' }, { status: 404 });
    return Response.json({
      id: 'VRH-1001',
      createdAt: '2026-12-01T10:00:00.000Z',
      status: 'new',
      etaLabel: 'soon',
      timeline: [],
      items,
    });
  });
}
const field = (label: string) => screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const EMAIL = 'Email used for the order';
const ITEM = 'Which item?';
const options = () =>
  [...(field(ITEM) as HTMLSelectElement).options].map((option) => option.textContent);

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, '', '/returns/');
});
afterEach(cleanup);

describe('cancel or report a problem', () => {
  it('arrives filled in from the order, with its only item chosen', async () => {
    backend([oxblood]);
    window.history.replaceState(null, '', '/returns/?order=VRH-1001');
    rememberOrder('VRH-1001', 'ananya@example.com');
    render(<ReturnRequestForm />);
    await waitFor(() => expect(field(ITEM).value).toBe('Velvet Oxblood · Almond · Medium · M'));
    expect(field('Order number').value).toBe('VRH-1001');
    expect(field(EMAIL).value).toBe('ananya@example.com');

    expect(sessionStorage.length).toBe(0); // the email doesn't stay behind
    type('What happened?', 'cancel');
    await act(async () => void fireEvent.submit(document.querySelector('form')!));
    expect(sent.at(-1)).toMatchObject({
      path: '/returns',
      body: { orderNumber: 'VRH-1001', item: 'Velvet Oxblood · Almond · Medium · M' },
    });
  });

  it('lists the items once the number and email are typed, and none is chosen for them', async () => {
    backend([oxblood, pusher]);
    render(<ReturnRequestForm />);
    type('Order number', 'VRH-1001');
    type(EMAIL, 'ananya@example.com');
    await waitFor(() => expect(field(ITEM).tagName).toBe('SELECT'));
    expect(options()).toEqual([
      'Choose one',
      'Velvet Oxblood · Almond · Medium · M',
      'Cuticle Pusher',
      'The whole order',
    ]);
    expect(field(ITEM).value).toBe('');
  });

  it('takes the email of the account when nothing else says it', async () => {
    backend([oxblood], { name: 'Ananya', email: 'ananya@example.com', role: 'shopper' });
    render(<ReturnRequestForm />);
    await waitFor(() => expect(field(EMAIL).value).toBe('ananya@example.com'));
  });

  it('can still be typed in when the order isn’t found', async () => {
    backend([oxblood]);
    render(<ReturnRequestForm />);
    type('Order number', 'VRH-1001');
    type(EMAIL, 'other@example.com');
    await waitFor(() => expect(sent.some(({ path }) => path === '/orders/track')).toBe(true));
    type(ITEM, 'My set');
    expect(field(ITEM).tagName).toBe('INPUT');
    expect(field(ITEM).value).toBe('My set');
  });

  it('uses an email handed over for another order for nothing', async () => {
    backend([oxblood]);
    window.history.replaceState(null, '', '/returns/?order=VRH-1001');
    rememberOrder('VRH-2000', 'someone@example.com');
    render(<ReturnRequestForm />);
    await waitFor(() => expect(field('Order number').value).toBe('VRH-1001'));
    expect(field(EMAIL).value).toBe('');
  });
});
