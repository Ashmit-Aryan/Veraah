/** What shows while something loads. The answers are held back, so there is time to look. */
import { expect, test, type Page } from '@playwright/test';
import { addVelvetOxblood, open, signInAdmin, signUp } from './helpers';

/** Holds back every request to this address until the returned function is called. */
async function hold(page: Page, address: string | RegExp) {
  let go = () => {};
  const wait = new Promise<void>((resolve) => (go = resolve));
  await page.route(address, async (route) => {
    await wait;
    await route.continue();
  });
  return go;
}

/** Adds up how far the page's content jumps, from now on. */
const watchJumps = (page: Page) =>
  page.addInitScript(() => {
    const jumps = { total: 0 };
    Object.assign(window, { jumps });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        jumps.total += (entry as PerformanceEntry & { value: number }).value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
const jumps = (page: Page) =>
  page.evaluate(() => (window as unknown as { jumps: { total: number } }).jumps.total);

test('a bar shows the moment a link is tapped, and not for a place on the same page', async ({
  page,
}) => {
  await open(page, '/faq/');
  const bar = page.locator('#page-progress');
  await expect(bar).toBeHidden();
  await page.evaluate(() => (location.hash = 'main'));
  await expect(bar).toBeHidden();

  // Playwright can't look at a page that is being left, so the page itself notes what it showed.
  await bar.evaluate((element) => {
    new MutationObserver(() => {
      if (element.checkVisibility()) sessionStorage.setItem('bar', location.pathname);
    }).observe(element, { attributes: true });
  });
  await page.locator('footer a[href="/about/"]').first().click();
  await expect(page).toHaveURL(/\/about\/$/);
  await expect(bar).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem('bar'))).toBe('/faq/');
});

test('the account shows the shapes of the orders until they arrive', async ({ page }) => {
  await signUp(page.request);
  const go = await hold(page, '**/account/orders');
  await open(page, '/account/orders/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your orders.');
  await expect(page.locator('main .skeleton').first()).toBeVisible();
  go();
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  await expect(page.locator('main .skeleton')).toHaveCount(0);
});

test('the bag shows its shapes before its scripts work, in the place of the real lines', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await watchJumps(page);
  const go = await hold(page, /\/_astro\/.*\.js/);
  await page.goto('/cart/', { waitUntil: 'commit' });
  const shapes = page.locator('main .skeleton');
  await expect(shapes.first()).toBeVisible();
  go();
  await expect(page.locator('main').getByText('Velvet Oxblood').first()).toBeVisible();
  await expect(shapes).toHaveCount(0);
  expect(await jumps(page)).toBeLessThan(0.1);
});

test('an admin screen shows its shapes, and the button that saves shows that it works', async ({
  page,
}) => {
  await signInAdmin(page);
  const go = await hold(page, /\/admin\/messages$/);
  await open(page, '/admin/messages/');
  await expect(page.locator('main .skeleton').first()).toBeVisible();
  go();
  await expect(page.getByRole('group', { name: 'Message status' })).toBeVisible();

  await open(page, '/admin/settings/');
  // Refused by this test, so nothing is changed.
  let refuse = () => {};
  const waiting = new Promise<void>((resolve) => (refuse = resolve));
  await page.route(/\/admin\/settings$/, async (route) => {
    if (route.request().method() !== 'PUT') return route.continue();
    await waiting;
    await route.abort();
  });
  const save = page.getByRole('button', { name: 'Save settings' });
  const before = await save.boundingBox();
  await save.click();
  await expect(save).toHaveAttribute('aria-busy', 'true');
  expect((await save.boundingBox())!.width).toBeCloseTo(before!.width, 0);
  refuse();
  await expect(save).not.toHaveAttribute('aria-busy', 'true');
});
