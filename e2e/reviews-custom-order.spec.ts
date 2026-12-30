import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('reviews: summary from the records, and a new review is thanked but not published', async ({
  page,
}) => {
  await open(page, '/reviews/');
  await expect(page.getByText('4.5', { exact: true })).toBeVisible(); // (5+5+5+4+5+3) / 6
  const cards = page.locator('main ul > li article');
  await expect(cards).toHaveCount(6);

  await page.locator('#write').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('#write astro-island[ssr]'));
  await page.getByRole('button', { name: 'Send review' }).click();
  await expect(page.getByLabel('Set')).toBeFocused();
  await expect(page.locator('#review-rating-error')).toHaveText('Choose a rating');

  await page.getByLabel('Set').selectOption({ label: 'Lavender Mist' });
  await page.getByLabel('Rating').selectOption('5');
  await page.getByLabel('Name').fill('Ana Rao');
  await page.getByLabel('City').fill('Pune');
  await page.getByLabel('Your review').fill('Soft colour, wore them all week.');
  await page.getByRole('button', { name: 'Send review' }).click();
  await expect(page.getByRole('status')).toContainText('Your review shows once we have read it.');
  await expect(cards).toHaveCount(6);
});

test('product page: stars and structured data come from that set’s reviews only', async ({
  page,
}) => {
  const ratingOf = async () => {
    const json = await page.locator('script[type="application/ld+json"]').allTextContents();
    return json.map((text) => JSON.parse(text)).find((data) => data['@type'] === 'Product')
      ?.aggregateRating;
  };

  await open(page, '/products/velvet-oxblood/');
  await expect(page.locator('#reviews article')).toHaveCount(2);
  expect(await ratingOf()).toMatchObject({ ratingValue: 4, reviewCount: 2 });

  await open(page, '/products/lavender-mist/');
  await expect(page.getByText('No reviews of this set yet.')).toBeVisible();
  expect(await ratingOf()).toBeUndefined();
});

test('home quotes come from five-star reviews', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('section[aria-labelledby="reviews-title"] figure')).toHaveCount(3);
});

test('custom order: errors on an empty form, then a reference', async ({ page }) => {
  await open(page, '/custom-order/');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByLabel('Your sizes')).toBeFocused();

  await page.getByLabel('Your sizes').fill('M, thumbs L');
  await page
    .getByLabel('Anything else you want to add?')
    .fill('Oxblood with gold leaf for my sangeet');
  await page.getByLabel('Name').fill('Ana Rao');
  await page.getByLabel('Email').fill('ana@example.com');
  await page.getByLabel('WhatsApp number').fill('98765 43210');

  const budget = page.getByRole('slider', { name: 'Your budget' });
  await expect(page.getByText('Your budget: up to ₹2,500')).toBeVisible();
  await budget.focus();
  await page.keyboard.press('Home');
  await expect(budget).toHaveAttribute('aria-valuetext', 'Up to ₹0');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.locator('#custom-budget-error')).toHaveText(
    'Our custom sets start at ₹500. Please choose a higher budget',
  );
  await expect(budget).toBeFocused();
  // A tap on the middle of the line. Playwright waits until the page has stopped scrolling to the
  // field (smooth scrolling); a click at a place measured before could land on something else.
  await budget.click();
  await expect(page.locator('#custom-budget-error')).toBeHidden();
  await expect(budget).toHaveAttribute('aria-valuetext', 'Up to ₹3,800');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Your budget: up to ₹3,900')).toBeVisible();
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('status')).toContainText(/Your reference is #CUS-[0-9A-Z]+\./);

  await page.getByRole('link', { name: 'Open your private page' }).click();
  await expect(page.getByText('Up to ₹3,900', { exact: true })).toBeVisible();
});
