// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountOrders from '../src/components/islands/AccountOrders';
import { whileBusy } from '@/lib/busy-button';
import { PROGRESS_SCRIPT } from '@/lib/inline-scripts.mjs';

afterEach(cleanup);

describe('a button that is working', () => {
  it('shows it on the one that was pressed, until the work is done or failed', async () => {
    let finish = () => {};
    const work = () => new Promise<void>((_, reject) => (finish = () => reject(new Error('no'))));
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          whileBusy(work).catch(() => {});
        }}
      >
        <button type="submit">Publish</button>
        <button type="button">Hide</button>
      </form>,
    );
    const publish = screen.getByText('Publish');
    fireEvent.click(publish);
    expect(publish.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Hide').hasAttribute('aria-busy')).toBe(false);
    await act(async () => finish());
    expect(publish.hasAttribute('aria-busy')).toBe(false);
  });

  it('marks no button for work that starts by itself later', async () => {
    render(<button type="button">Close</button>);
    fireEvent.click(screen.getByText('Close'));
    await new Promise((done) => setTimeout(done, 5));
    const work = whileBusy(() => new Promise<void>((done) => setTimeout(done, 5)));
    expect(screen.getByText('Close').hasAttribute('aria-busy')).toBe(false);
    await work;
  });
});

it('orders show their shapes under the real heading until they arrive', async () => {
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/auth/me')) {
      return Response.json({ user: { name: 'Asha', email: 'a@example.com', role: 'shopper' } });
    }
    await waiting;
    return Response.json([]);
  });
  await act(async () => void render(<AccountOrders />));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your orders.');
  expect(screen.getByRole('status').textContent).toBe('Loading…');
  await act(async () => answer());
  expect(screen.queryByText('Loading…')).toBeNull();
  expect(screen.getByText('No orders yet')).toBeTruthy();
});

describe('the bar at the top, in a browser without the Navigation API', () => {
  // The script finds the bar once, so it runs once for each page here.
  const run = (html: string, init?: MouseEventInit) => {
    document.body.innerHTML = '<div id="page-progress" hidden></div>';
    const page = document.body.firstElementChild!;
    new Function(PROGRESS_SCRIPT)();
    document.body.innerHTML = html;
    document.body.prepend(page);
    // jsdom can't open another page. Added last, so the script's own listener has run.
    const stay = (event: Event) => event.preventDefault();
    window.addEventListener('click', stay);
    fireEvent.click(document.querySelector('a')!, init);
    window.removeEventListener('click', stay);
    return !(page as HTMLElement).hidden;
  };

  it.each([
    ['another page', '<a href="/shop/">Shop</a>', {}, true],
    ['the same page with other filters', '<a href="/?sort=new">New</a>', {}, true],
    ['a place on this page', '<a href="#main">Skip</a>', {}, false],
    ['another site', '<a href="https://instagram.com/veraahh">Instagram</a>', {}, false],
    ['an email address', '<a href="mailto:care@veraah.in">Write</a>', {}, false],
    ['a new tab', '<a href="/shop/" target="_blank">Shop</a>', {}, false],
    ['a tap with Ctrl', '<a href="/shop/">Shop</a>', { ctrlKey: true }, false],
  ])('%s', (_, html, init, shows) => {
    window.history.replaceState(null, '', '/');
    expect(run(html, init)).toBe(shows);
  });
});
