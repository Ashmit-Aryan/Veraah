// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Pay from '../src/components/islands/Pay';
import type { PayPage } from '../src/lib/schemas';
import { upiLink } from '../src/lib/upi';

const upi = { id: 'veraah@okaxis', name: 'Veraah & Co' };
const token = 'a'.repeat(32);
const order: PayPage = {
  id: 'VRH-1001',
  status: 'new',
  paymentStatus: 'pending',
  total: 1299,
  billToken: token,
  upi,
  payBy: '2026-12-29T10:45:00.000Z',
  refusedUtr: null,
};
let page: PayPage;
let sent: unknown[];

beforeEach(() => {
  sent = [];
  window.location.hash = token;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (new URL(url).pathname === '/pay/utr') {
      const body = JSON.parse(String(init.body));
      sent.push(body);
      return Response.json({ ...page, utr: body.utr });
    }
    return Response.json(page);
  });
});
afterEach(cleanup);

const show = async (patch: Partial<PayPage> = {}) => {
  page = { ...order, ...patch };
  await act(async () => {
    render(<Pay />);
  });
};
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('the link for UPI apps', () => {
  it('holds the UPI ID, the exact amount and the order number, with spaces they can read', () => {
    expect(upiLink(upi, { id: 'VRH-1001', total: 1299 })).toBe(
      'upi://pay?pa=veraah@okaxis&pn=Veraah%20%26%20Co&am=1299.00&cu=INR&tn=VRH-1001',
    );
  });
});

describe('paying by hand', () => {
  it('shows the QR code, the app button and the UPI ID, and takes the UTR', async () => {
    await show();
    expect(heading()).toBe('Pay ₹1,299');
    expect(screen.getByRole('img', { name: /QR code/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open my UPI app' }).getAttribute('href')).toMatch(
      /^upi:\/\/pay\?pa=veraah@okaxis&/,
    );
    expect(document.body.textContent).toContain('veraah@okaxis');
    expect(document.body.textContent).toContain('small atelier');

    const utr = screen.getByRole('textbox', { name: /UTR/ });
    fireEvent.change(utr, { target: { value: '123' } });
    await act(async () => void fireEvent.submit(utr.closest('form')!));
    expect(document.body.textContent).toContain('12 digits');
    expect(sent).toEqual([]);

    fireEvent.change(utr, { target: { value: '4123 4567 8901' } });
    await act(async () => void fireEvent.submit(utr.closest('form')!));
    expect(sent).toEqual([{ token, utr: '412345678901' }]);
    expect(heading()).toBe('Thank you. We are checking your payment');
    expect(screen.queryByRole('img', { name: /QR code/ })).toBeNull();
  });

  it('says which number could not be found', async () => {
    await show({ refusedUtr: '412345678901' });
    expect(screen.getByRole('alert').textContent).toMatch(/412345678901.*don’t pay again/);
  });

  it('never invites to pay for an order that is cancelled or paid', async () => {
    await show({ status: 'cancelled' });
    expect(heading()).toBe('This order was cancelled');
    expect(screen.queryByRole('link', { name: 'Open my UPI app' })).toBeNull();
    expect(screen.getByRole('textbox', { name: /UTR/ })).toBeTruthy(); // the money may have been sent too late
    cleanup();
    await show({ paymentStatus: 'paid' });
    expect(heading()).toBe('Your payment has arrived');
    expect(screen.queryByRole('textbox', { name: /UTR/ })).toBeNull();
  });

  it('opens the bill from the email’s link only, and says so on the one from WhatsApp', async () => {
    await show({ paymentStatus: 'paid' });
    const bill = screen.getByRole('link', { name: 'Open your bill' });
    expect(bill.getAttribute('href')).toBe(`/bill/#${token}`);
    cleanup();
    await show({ paymentStatus: 'paid', billToken: null });
    expect(screen.queryByRole('link', { name: 'Open your bill' })).toBeNull();
    expect(document.body.textContent).toContain('Your bill is in the email we sent you.');
  });
});
