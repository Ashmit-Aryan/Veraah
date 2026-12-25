import { expect, test } from '@playwright/test';
import { discounts } from '../src/data/discounts';
import { addVelvetOxblood, open, PAGES as ALL, signInFor } from './helpers';

// Every page, plus a search query so its results render.
const PAGES = [...ALL, '/search/?q=oxblood'];

test('every page carries a strict Content Security Policy and nothing breaks it', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the policy is the same on every screen size');
  test.setTimeout(90_000);
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(
        `Refused to load: ${event.violatedDirective} ${event.blockedURI} @ ${location.pathname} ${event.sourceFile}:${event.lineNumber} ${event.sample}`,
      );
    });
  });

  await addVelvetOxblood(page); // the drawer's progress bar sets an inline style
  for (const url of PAGES) {
    await signInFor(page, url);
    const headers = (await open(page, url)).headers();
    // A page made at build time carries the policy inside it instead.
    const policy =
      headers['content-security-policy'] ??
      (await page
        .locator('meta[http-equiv="content-security-policy"]')
        .getAttribute('content', { timeout: 1000 }));
    expect(policy, url).toContain("default-src 'self'");
    expect(policy, url).toContain("object-src 'none'");
    expect(policy, url).toMatch(/script-src 'self'( 'sha256-[^']+')*;/); // no 'unsafe-inline' for scripts
  }
  expect(violations).toEqual([]);
});

test('pages are sent with the headers that protect them, and private ones are never kept', async ({
  request,
}) => {
  const headers = async (path: string) => (await request.get(path)).headers();
  const home = await headers('/');
  expect(home['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(home).toMatchObject({
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'same-origin',
    'cross-origin-opener-policy': 'same-origin',
    'cache-control': 'public, max-age=0, s-maxage=30',
  });
  expect(home['strict-transport-security']).toContain('max-age=31536000');
  for (const path of ['/cart/', '/checkout/', '/account/', '/admin/', '/products/nope/']) {
    expect((await headers(path))['cache-control'], path).toBe('private, no-store');
  }
});

test('no page a shopper opens gives away the promo codes', async ({ request }) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const shop = PAGES.filter((path) => !path.startsWith('/admin/'));
  const pages = await Promise.all(shop.map(async (path) => (await request.get(path)).text()));
  const scripts = new Set(pages.flatMap((html) => html.match(/\/_astro\/[\w.-]+\.js/g) ?? []));
  expect(scripts.size).toBeGreaterThan(10);
  const sent = await Promise.all(
    [...scripts].map(async (path) => (await request.get(path)).text()),
  );
  for (const { code } of discounts) {
    for (const text of [...pages, ...sent]) expect(text.includes(code)).toBe(false);
  }
});
