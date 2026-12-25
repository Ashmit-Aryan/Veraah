// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderConfirmation from '../src/components/islands/OrderConfirmation';
import type { Order } from '../src/lib/schemas';
import { settings } from './setup';
import { lastOrderStore } from '../src/stores/orders';
import { hydrateStores } from '../src/stores/persist';

const PLACED_AT = new Date('2026-12-14T09:00:00.000Z');
const MINUTE = 60_000;
const props = { suggestions: [], ...settings, instagramHandle: '@veraahh' };

const order: Order = {
  id: 'VRH-2049',
  createdAt: PLACED_AT.toISOString(),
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
      image: '/x.svg',
      unitPrice: 1299,
      qty: 1,
    },
  ],
  subtotal: 1299,
  discount: 0,
  shipping: 79,
  total: 1378,
  etaLabel: '21 Dec 2026 – 23 Dec 2026',
  timeline: [{ step: 'placed', label: 'Order placed', done: true }],
  billToken: 'b'.repeat(32),
};

describe('OrderConfirmation expiry', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(PLACED_AT.getTime() + 5 * MINUTE));
    hydrateStores(); // the first hydration reloads stores from storage, so do it before seeding
    lastOrderStore.set(order);
  });

  afterEach(() => {
    cleanup();
    lastOrderStore.set(null);
    vi.useRealTimers();
  });

  it('shows a recent order', () => {
    const { queryByText } = render(<OrderConfirmation {...props} />);
    expect(queryByText('Thank you, Ananya')).not.toBeNull();
  });

  it('hides an expired order as soon as the page is visible again, without waiting for the timer', () => {
    const { queryByText } = render(<OrderConfirmation {...props} />);
    expect(queryByText('Thank you, Ananya')).not.toBeNull();

    // The tab sat in the background for two hours: the clock moved but no timer ran.
    vi.setSystemTime(new Date(PLACED_AT.getTime() + 125 * MINUTE));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(queryByText('Thank you, Ananya')).toBeNull();
    expect(queryByText('No recent order')).not.toBeNull();
    expect(lastOrderStore.get()).toBeNull(); // and the stored copy is gone
  });

  it('hides the order when its hour runs out while the page stays open', () => {
    const { queryByText } = render(<OrderConfirmation {...props} />);
    act(() => {
      vi.advanceTimersByTime(56 * MINUTE); // 5 minutes in + 56 = past the hour
    });
    expect(queryByText('Thank you, Ananya')).toBeNull();
    expect(lastOrderStore.get()).toBeNull();
  });
});
