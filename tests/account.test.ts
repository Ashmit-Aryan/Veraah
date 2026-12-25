import { describe, expect, it } from 'vitest';
import { ORDER_STATUS_LABELS, findOrder, ordersForEmail } from '../src/lib/account';
import { loginUrlFor, safeRedirect } from '../src/lib/redirect';
import {
  ORDER_STATUSES,
  returnRequestInputSchema,
  trackOrderInputSchema,
  type Order,
} from '../src/lib/schemas';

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
  total: 2338,
  promoCode: 'VERAAH10',
  etaLabel: '21 Dec 2026 – 23 Dec 2026',
  timeline: [{ step: 'placed', label: 'Order placed', done: true }],
  invoiceNumber: 'INV-2049',
  billToken: 'b'.repeat(32),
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
});

describe('order tracking and returns', () => {
  const orders = [
    order(),
    order({ id: 'VRH-2050', customer: { ...order().customer, email: 'rhea@example.com' } }),
  ];

  it('accepts an order number however a phone keyboard types it', () => {
    const typed = trackOrderInputSchema.parse({ orderNumber: ' Vrh-2049 ', email: 'a@b.co' });
    expect(findOrder(orders, typed.orderNumber, 'ANANYA@example.com')?.id).toBe('VRH-2049');
    expect(returnRequestInputSchema.shape.orderNumber.safeParse('#vrh-2049').success).toBe(true);
  });

  it('finds an order only with its own email, however the number is typed', () => {
    expect(findOrder(orders, ' #vrh-2049 ', 'ANANYA@example.com')?.id).toBe('VRH-2049');
    expect(findOrder(orders, 'VRH-2050', 'ananya@example.com')).toBeNull(); // someone else's order
    expect(findOrder(orders, 'VRH-2051', 'ananya@example.com')).toBeNull();
  });

  it('asks for every part of a problem report in plain words', () => {
    const result = returnRequestInputSchema.safeParse({
      orderNumber: 'VRH-2049',
      email: 'ananya@example.com',
      item: '',
      reason: '',
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'Tell us which item',
      'Choose what happened',
    ]);
  });
});
