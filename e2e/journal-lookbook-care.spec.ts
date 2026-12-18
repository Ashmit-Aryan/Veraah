import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('journal: newest story first, article with its sets, then other stories', async ({ page }) => {
  await open(page, '/journal/');
  const titles = page.locator('main article h2');
  await expect(titles).toHaveText([
    'How to make a set last two weeks', // newest, featured
    'Almond or oval? Choosing your shape',
    'Inside the keepsake box',
  ]);

  await page.getByRole('link', { name: 'How to make a set last two weeks' }).click();
  await expect(page).toHaveURL(/\/journal\/lasting-two-weeks\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'How to make a set last two weeks',
  );
  await expect(page.getByText(/\d+ min read/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Start with bare, dry nails' })).toBeVisible();
  const sets = page.locator('section[aria-labelledby="shop-title"] h3');
  await expect(sets).toHaveText(['Brush-On Nail Glue', 'Velvet Oxblood']);
  await expect(page.locator('section[aria-labelledby="next-title"] h3')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Back to the Journal' })).toHaveAttribute(
    'href',
    '/journal/',
  );
});

test('lookbook: six looks, each a link to the set it wears', async ({ page }) => {
  await open(page, '/lookbook/');
  const looks = page.locator('main ul > li > a');
  await expect(looks).toHaveCount(6);
  await expect(looks.first()).toHaveAttribute('href', '/products/velvet-oxblood/');
  await looks.nth(1).click();
  await expect(page).toHaveURL(/\/products\/swan-lake-pearl\/$/);
});

test('care guide: four steps, reached from the application guide', async ({ page }) => {
  await open(page, '/guide/apply-and-remove/');
  await page.getByRole('link', { name: 'Care guide' }).click();
  await expect(page).toHaveURL(/\/care-guide\/$/);
  await expect(page.locator('main ol.grid > li')).toHaveCount(4);
});
