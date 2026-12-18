import { expect, test } from '@playwright/test';
import { open } from './helpers';

const recentSearches = (page: import('@playwright/test').Page) =>
  page.evaluate(() => localStorage.getItem('veraah:recent-searches:v1'));

test('recent searches keep what was searched, not words typed on the way', async ({ page }) => {
  await open(page, '/search/');
  await page.getByLabel('Search the catalog').fill('oxb'); // typing; the page searches as you pause
  await expect(page).toHaveURL(/\?q=oxb$/);
  await expect(page.getByRole('status').first()).toBeVisible();
  expect(await recentSearches(page)).toBeNull();

  await page.getByLabel('Search the catalog').press('Enter'); // the shopper chose this search
  await expect.poll(() => recentSearches(page)).toBe('["oxb"]');
});
