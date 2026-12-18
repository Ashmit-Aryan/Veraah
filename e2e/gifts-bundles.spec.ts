import { expect, test } from '@playwright/test';
import { fillAddress, open } from './helpers';

const placeOrder = (page: import('@playwright/test').Page) =>
  page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();

test('a custom gift card checks out on its own, with no shipping and no discount', async ({
  page,
}) => {
  await open(page, '/gift-cards/');
  await page.getByRole('button', { name: 'Custom' }).click();
  await page.getByLabel(/custom amount/i).fill('50');
  await page.getByRole('button', { name: 'Add gift card to bag' }).click();
  await expect(page.getByText(/enter a whole amount from ₹500/i)).toBeVisible();
  await expect(page.getByLabel(/custom amount/i)).toBeFocused();

  await page.getByLabel(/custom amount/i).fill('2500');
  await page.getByLabel('Recipient’s name').fill('Riya');
  await page.getByLabel('Recipient’s email').fill('riya@example.com');
  await page.getByRole('button', { name: 'Add gift card to bag' }).click();
  const bag = page.getByRole('dialog', { name: 'Your bag' });
  await expect(bag).toContainText('Veraah gift card');
  await expect(bag).toContainText('For Riya');

  await open(page, '/cart/');
  await page.getByLabel('Promo code').fill('VERAAH10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('alert')).toContainText('minimum order'); // gift cards aren't discounted

  await open(page, '/checkout/');
  await expect(page.getByText('Shipping method')).toHaveCount(0); // nothing to ship
  await expect(page.getByText('Cash on delivery')).toHaveCount(0); // nobody to collect cash
  await fillAddress(page);
  await placeOrder(page);
  await expect(page).toHaveURL(/\/order-confirmation\/$/);
  await expect(page.getByText('Veraah gift card')).toBeVisible();
  await expect(page.getByText(/estimated arrival: by email on/i)).toBeVisible();
  await expect(page.getByText('₹2,500').first()).toBeVisible();
});

test('a bundle is one line in the bag and checks out at the bundle price', async ({ page }) => {
  await open(page, '/bundles/');
  await page.waitForFunction(() => !document.querySelector('astro-island[client="idle"][ssr]')); // client:idle
  await expect(page.getByText('Save ₹747')).toBeVisible();
  await page.getByRole('link', { name: 'The Bridal Trio' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'The Bridal Trio' })).toBeVisible();
  await expect(page.getByText('You save ₹747')).toBeVisible();
  if (test.info().project.name === 'mobile') {
    // A phone gets the sticky bar only while the page's own button is scrolled away.
    const addButtons = page.getByRole('button', { name: /^add bundle to bag/i });
    await addButtons.first().scrollIntoViewIfNeeded();
    await expect(addButtons).toHaveCount(1);
    await page.getByRole('heading', { name: 'What’s inside' }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 1500);
    await expect(addButtons).toHaveCount(2);
  }
  await page.waitForFunction(() => !document.querySelector('astro-island[client="idle"][ssr]'));
  await page
    .getByRole('button', { name: /^add bundle to bag\b.*the bridal trio$/i })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('The Bridal Trio');

  await open(page, '/checkout/');
  await fillAddress(page);
  await placeOrder(page);
  await expect(page).toHaveURL(/\/order-confirmation\/$/);
  await expect(page.getByText('The Bridal Trio')).toBeVisible();
  await expect(page.getByText('₹3,299').first()).toBeVisible(); // free shipping above ₹1,499
});

test('new arrivals, bestsellers and sale show only their sets', async ({ page }) => {
  const names = async () =>
    page.locator('main ul li article h2, main ul li article h3').allInnerTexts();
  await open(page, '/sale/');
  await expect(page.getByRole('link', { name: 'Sale' })).toHaveAttribute('aria-current', 'page');
  expect(await names()).toEqual(['Rose Wax French']);
  await expect(page.locator('main .line-through')).toHaveText('₹1,399'); // the original price

  await open(page, '/new-arrivals/');
  expect((await names()).sort()).toEqual(['Atelier Keepsake', 'Lavender Mist', 'Velvet Oxblood']);

  await open(page, '/bestsellers/');
  expect(await names()).not.toContain('Lavender Mist');
});
