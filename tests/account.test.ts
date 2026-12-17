import { beforeEach, describe, expect, it } from 'vitest';
import { ORDER_STATUS_LABELS, nameFromEmail, ordersForEmail } from '../src/lib/account';
import { requestPasswordReset, signIn, signUp } from '../src/lib/api/auth';
import { buildInvoiceHtml, escapeHtml, invoiceFileName } from '../src/lib/invoice';
import { loginUrlFor, safeRedirect } from '../src/lib/redirect';
import { ORDER_STATUSES, type Order } from '../src/lib/schemas';
import { authStore, endSession, startSession } from '../src/stores/auth';

const order = (patch: Partial<Order> = {}): Order => ({
  id: 'VRH-2049',
  createdAt: '2026-12-14T09:00:00.000Z',
  status: 'new',
  paymentStatus: 'paid',
  paymentLabel: 'UPI (GPay)',
  customer: {
    name: 'Ananya Mehta',
    email: 'ananya@example.com',
    phone: '9876543210',
    city: 'Mumbai',
  },
  shippingAddress: {
    firstName: 'Ananya',
    lastName: 'Mehta',
    street: '14B Pali Hill Residences',
    city: 'Mumbai',
    state: 'Maharashtra',
    pin: '400050',
    phone: '9876543210',
  },
  shippingMethod: 'standard',
  items: [
    {
      key: 'k',
      kind: 'variant',
      name: 'Velvet Oxblood',
      optionsLabel: 'Almond · Medium',
      image: '/x.svg',
      unitPrice: 1299,
      qty: 2,
    },
  ],
  subtotal: 2598,
  discount: 260,
  shipping: 0,
  codFee: 0,
  total: 2338,
  promoCode: 'VERAAH10',
  etaLabel: '21 Dec 2026 – 23 Dec 2026',
  timeline: [{ step: 'placed', label: 'Order placed', done: true }],
  invoiceNumber: 'INV-2049',
  ...patch,
});

describe('safeRedirect', () => {
  it('keeps a plain path on this site', () => {
    expect(safeRedirect('/account/orders/')).toBe('/account/orders/');
    expect(safeRedirect('/account/orders/?order=VRH-2049')).toBe('/account/orders/?order=VRH-2049');
  });

  it('falls back for anything that could leave the site or loop', () => {
    for (const bad of [
      '//evil.com',
      '/\\evil.com',
      'https://evil.com',
      'javascript:alert(1)',
      'evil.com',
      '',
      null,
      undefined,
      '/ok\n/path',
      '/account/login/',
      '/account/login/?redirect=/account/',
    ]) {
      expect(safeRedirect(bad), String(bad)).toBe('/account/');
    }
    expect(safeRedirect('//evil.com', '/')).toBe('/');
  });

  it('builds a sign-in address that round-trips the path', () => {
    const url = loginUrlFor('/account/orders/?order=VRH-2049');
    const target = new URL(url, 'https://veraah.test').searchParams.get('redirect');
    expect(safeRedirect(target)).toBe('/account/orders/?order=VRH-2049');
  });
});

describe('invoice', () => {
  it('lists the order, items, discount and total', () => {
    const html = buildInvoiceHtml(order());
    for (const text of [
      'INV-2049',
      'VRH-2049',
      'Velvet Oxblood',
      'Almond · Medium',
      '₹1,299',
      '₹2,598',
      'VERAAH10',
      '₹2,338',
      'Pali Hill',
    ]) {
      expect(html, text).toContain(text);
    }
    expect(invoiceFileName(order())).toBe('Veraah-invoice-INV-2049.html');
    expect(invoiceFileName(order({ invoiceNumber: undefined }))).toBe(
      'Veraah-invoice-VRH-2049.html',
    );
  });

  it('escapes names and addresses typed by shoppers', () => {
    const evil = order({
      shippingAddress: {
        ...order().shippingAddress,
        firstName: '<script>alert(1)</script>',
        street: '"><img src=x onerror=alert(2)>',
      },
      items: [{ ...order().items[0], name: '<b>Set</b> & more' }],
    });
    const html = buildInvoiceHtml(evil);
    expect(html).not.toContain('<script>alert(1)');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>Set</b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;Set&lt;/b&gt; &amp; more');
    expect(escapeHtml(`a'b"c`)).toBe('a&#39;b&quot;c');
  });
});

describe('account helpers', () => {
  it("shows only the signed-in email's orders, newest first, ignoring case and spaces", () => {
    const mine = order({ id: 'VRH-2050', createdAt: '2026-12-15T09:00:00.000Z' });
    const older = order({
      id: 'VRH-2049',
      customer: { ...order().customer, email: ' Ananya@Example.com ' } as Order['customer'],
    });
    const theirs = order({
      id: 'VRH-2051',
      customer: { ...order().customer, email: 'someone@else.com' },
    });
    expect(ordersForEmail([older, theirs, mine], 'ANANYA@example.com').map((o) => o.id)).toEqual([
      'VRH-2050',
      'VRH-2049',
    ]);
    expect(ordersForEmail([theirs], 'ananya@example.com')).toEqual([]);
  });

  it('has a label for every order status', () => {
    for (const status of ORDER_STATUSES) expect(ORDER_STATUS_LABELS[status]).toBeTruthy();
  });

  it('makes a friendly name from an email', () => {
    expect(nameFromEmail('ananya.mehta@example.com')).toBe('Ananya');
    expect(nameFromEmail('riya_k@example.com')).toBe('Riya');
    expect(nameFromEmail('@example.com')).toBe('Friend');
  });
});

describe('mock sign-in', () => {
  beforeEach(() => {
    authStore.set({ user: null, names: {} });
  });

  it('validates input and never returns a password', async () => {
    await expect(signIn({ email: 'nope', password: 'longenough' })).rejects.toThrow();
    await expect(signIn({ email: 'a@b.co', password: 'short' })).rejects.toThrow();
    const user = await signIn({ email: 'Ananya.Mehta@Example.com', password: 'longenough' });
    expect(user).toEqual({ email: 'ananya.mehta@example.com', name: 'Ananya' });
    await expect(signUp({ name: 'A', email: 'a@b.co', password: 'longenough' })).rejects.toThrow();
    await expect(requestPasswordReset('nope')).rejects.toThrow();
    expect((await requestPasswordReset('a@b.co')).message).toContain('a@b.co');
  });

  it('greets a returning shopper by the name they gave at sign-up', () => {
    startSession({ email: 'ananya@example.com', name: 'Ananya Mehta' }, true);
    expect(authStore.get().user?.name).toBe('Ananya Mehta');
    endSession();
    expect(authStore.get().user).toBeNull();
    startSession({ email: 'ananya@example.com', name: 'Ananya' }); // signing in later
    expect(authStore.get().user?.name).toBe('Ananya Mehta');
    startSession({ email: 'new@example.com', name: 'New' });
    expect(authStore.get().user?.name).toBe('New');
  });
});
