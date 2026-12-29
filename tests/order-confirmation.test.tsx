// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderConfirmation from '../src/components/islands/OrderConfirmation';
import { paidOrder as order, settings } from './setup';
import { lastOrderStore } from '../src/stores/orders';
import { hydrateStores } from '../src/stores/persist';

const PLACED_AT = new Date(order.createdAt);
const MINUTE = 60_000;
const props = { suggestions: [], ...settings, instagramHandle: '@veraahh' };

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
