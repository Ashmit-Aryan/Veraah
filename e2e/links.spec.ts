import { expect, test } from '@playwright/test';
import { PAGES } from './helpers';

test('every internal link and image on every page points at something that exists', async ({
  request,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  test.setTimeout(120_000);
  const usedOn = new Map<string, string>();
  for (const page of PAGES) {
    const html = await (await request.get(page)).text();
    for (const [, url] of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
      if (url.startsWith('//')) continue;
      const address = url.replaceAll('&amp;', '&').split('#')[0];
      if (!usedOn.has(address)) usedOn.set(address, page);
    }
  }
  expect(usedOn.size).toBeGreaterThan(40);
  const dead: string[] = [];
  for (const [url, page] of usedOn) {
    if (url !== '/404/' && !(await request.get(url)).ok()) dead.push(`${page} -> ${url}`);
  }
  expect(dead).toEqual([]);
});

test('a product, collection, bundle, article or policy that does not exist answers 404', async ({
  page,
}) => {
  for (const folder of ['products', 'collections', 'bundles', 'journal', 'policies']) {
    const response = await page.goto(`/${folder}/no-such-thing/`);
    expect(response?.status(), folder).toBe(404);
    await expect(page.getByRole('heading', { name: /slipped away/i })).toBeVisible();
  }
});
