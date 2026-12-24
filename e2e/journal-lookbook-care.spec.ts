import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('journal: newest post first, a post with its products, and no drafts', async ({ page }) => {
  await open(page, '/journal/');
  await expect(page.locator('main article h2')).toHaveText([
    'Before you start',
    'Choosing a shape',
  ]);

  await page.getByRole('link', { name: 'Before you start' }).click();
  await expect(page).toHaveURL(/\/journal\/before-you-start\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Before you start');
  await expect(page.getByText(/\d+ min read/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Start with dry nails' })).toBeVisible();
  await expect(page.locator('main .prose li')).toHaveCount(2);
  await expect(page.getByRole('img', { name: 'Velvet Oxblood on parchment' })).toBeVisible();
  const products = page.locator('section[aria-labelledby="shop-title"] h3');
  await expect(products).toHaveText(['Brush-On Nail Glue', 'Velvet Oxblood']);
  await expect(page.locator('section[aria-labelledby="next-title"] h3')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Back to the Journal' })).toHaveAttribute(
    'href',
    '/journal/',
  );
  expect((await page.request.get('/journal/not-finished/')).status()).toBe(404);
});

test('lookbook and Instagram: each photo leads to its set or its post', async ({ page }) => {
  await open(page, '/');
  await expect(
    page.locator('section[aria-labelledby="instagram-title"] li a').first(),
  ).toHaveAttribute('href', 'https://www.instagram.com/p/lavender-mist/');
  await open(page, '/lookbook/');
  const looks = page.locator('main ul > li > a');
  await expect(looks).toHaveCount(3);
  await looks.nth(1).click();
  await expect(page).toHaveURL(/\/products\/swan-lake-pearl\/$/);
});

test('care guide: four steps, reached from the application guide', async ({ page }) => {
  await open(page, '/guide/apply-and-remove/');
  await page.getByRole('link', { name: 'Care guide' }).click();
  await expect(page).toHaveURL(/\/care-guide\/$/);
  await expect(page.locator('main ol.grid > li')).toHaveCount(4);
});
