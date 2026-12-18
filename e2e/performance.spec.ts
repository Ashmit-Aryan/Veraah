import { expect, test } from '@playwright/test';
import { open } from './helpers';

// Pages with the most text above the fold, where a font swap would move things.
const PAGES = ['/', '/shop/', '/products/velvet-oxblood/', '/faq/', '/sizing-guide/', '/checkout/'];

test('nothing on the first screen moves when the web fonts arrive', async ({ browser }) => {
  test.skip(test.info().project.name !== 'mobile', 'measured at the phone size Lighthouse uses');
  test.setTimeout(90_000);
  // Where each block of the first screen sits with only the fallback font, and with the real one.
  const layout = async (url: string, fonts: boolean) => {
    const context = await browser.newContext({ viewport: { width: 412, height: 823 } });
    const page = await context.newPage();
    if (!fonts) await page.route(/\.woff2?$/, (route) => route.abort()); // .woff too: old CSS falls back to it
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tops = await page.evaluate(() =>
      [...document.querySelectorAll('main > *, main section > *, main h1, main nav')]
        .map((el) => Math.round(el.getBoundingClientRect().top))
        .filter((top) => top < 823),
    );
    await context.close();
    return tops;
  };
  for (const url of PAGES) {
    const fallback = await layout(url, false);
    const real = await layout(url, true);
    const moved = real.filter((top, i) => Math.abs(top - (fallback[i] ?? top)) > 4).length;
    expect(moved, `${url}: ${moved} blocks move when the font loads`).toBe(0);
  }
});

test('the first row of product images is fetched first; the rest wait until needed', async ({
  page,
}) => {
  await open(page, '/shop/');
  const images = page.locator('main ul li article img:first-of-type');
  await expect(images.nth(0)).toHaveAttribute('fetchpriority', 'high');
  await expect(images.nth(1)).toHaveAttribute('loading', 'eager');
  await expect(images.nth(2)).toHaveAttribute('loading', 'lazy');
});

test('the two main fonts are preloaded and nothing loads from another site', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (request) => hosts.add(new URL(request.url()).host));
  await open(page, '/');
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(2);
  expect([...hosts]).toEqual([new URL(page.url()).host]);
});
