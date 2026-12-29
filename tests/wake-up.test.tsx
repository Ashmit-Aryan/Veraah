// @vitest-environment jsdom
import { act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeaderActions from '../src/components/islands/HeaderActions';
import WishlistButton from '../src/components/islands/WishlistButton';
import { cartStore } from '@/stores/cart';
import { wishlistStore } from '@/stores/wishlist';

const emptyCart = cartStore.get();
afterEach(() => {
  document.body.innerHTML = '';
  cartStore.set(emptyCart);
  wishlistStore.set([]);
});

/** The server's page, woken up in a browser whose saved bag and wishlist have loaded already. */
async function wakeUp(island: ReactNode, saved: () => void) {
  const page = document.createElement('div');
  page.innerHTML = renderToString(island);
  document.body.append(page);
  saved();
  const onRecoverableError = vi.fn();
  await act(async () => void hydrateRoot(page, island, { onRecoverableError }));
  expect(onRecoverableError).not.toHaveBeenCalled(); // React threw the server's page away
  return page;
}

describe('waking up after the saved data has loaded', () => {
  it('shows the bag’s count without drawing the header again', async () => {
    const page = await wakeUp(<HeaderActions />, () =>
      cartStore.set({
        ...emptyCart,
        items: [{ key: 'a', qty: 2, unitPrice: 100 }] as unknown as typeof emptyCart.items,
      }),
    );
    expect(page.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Open shopping bag, 2 items',
    );
  });

  it('fills the heart of a saved set', async () => {
    const page = await wakeUp(<WishlistButton slug="a" name="A" />, () => wishlistStore.set(['a']));
    const heart = page.querySelector('button')!;
    expect(heart.getAttribute('aria-pressed')).toBe('true');
    expect(heart.getAttribute('aria-label')).toBe('Remove A from wishlist');
  });
});
