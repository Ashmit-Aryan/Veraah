import { expect, test } from '@playwright/test';
import { buyOneSet, deliver, newEmail, open } from './helpers';

test('track an order from its confirmation, but only with the right email', async ({ page }) => {
  const email = newEmail();
  const number = await buyOneSet(page, email);

  await page.getByRole('link', { name: 'Track order' }).click();
  await page.waitForFunction(() => !document.querySelector('astro-island[client="load"][ssr]'));
  await expect(page.getByLabel('Order number')).toHaveValue(number);

  await page.getByLabel('Email').fill('someone@example.com');
  await page.getByRole('button', { name: 'Track order' }).click();
  await expect(page.getByRole('alert')).toContainText('We can’t find that order');

  await page.getByLabel('Email').fill(email.toUpperCase());
  await page.getByRole('button', { name: 'Track order' }).click();
  await expect(page.getByRole('heading', { name: `Order ${number}: Placed` })).toBeVisible();
  await expect(page.locator('#track-result')).toBeFocused(); // screen readers land on the result
  await expect(page.getByRole('list', { name: 'Order progress' })).toContainText('Order placed');
});

test('wishlist: saved sets at today’s prices; the heart removes them', async ({ page }) => {
  await open(page, '/wishlist/');
  await expect(page.getByText('Nothing saved yet')).toBeVisible();

  await open(page, '/products/velvet-oxblood/');
  await page.getByRole('button', { name: 'Save Velvet Oxblood to wishlist' }).first().click();
  await open(page, '/wishlist/');
  await expect(page.getByText('1 saved item')).toBeVisible();
  const card = page.locator('main article', { hasText: 'Velvet Oxblood' });
  await expect(card).toContainText('₹1,299');

  await card.getByRole('button', { name: 'Remove Velvet Oxblood from wishlist' }).press('Enter');
  await expect(page.getByText('Nothing saved yet')).toBeVisible();
  await expect(page.locator('main [tabindex="-1"]')).toBeFocused(); // focus is not dropped
});

test('return request: plain errors, then a reference', async ({ page }) => {
  const email = newEmail();
  const number = await buyOneSet(page, email);
  await open(page, `/returns/?order=${number}`);
  await expect(page.getByLabel('Order number')).toHaveValue(number);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByLabel('Email used for the order')).toBeFocused();
  await expect(page.locator('#return-reason-error')).toHaveText('Choose a reason');

  await page.getByLabel('Email used for the order').fill('someone@example.com');
  await page.getByLabel('Which set?').fill('Velvet Oxblood, size M');
  await page.getByLabel('Reason').selectOption({ label: 'Wrong size' });
  await page
    .getByLabel('What would you like?')
    .selectOption({ label: 'Exchange for another size' });
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('alert')).toContainText('couldn’t find that order');
  await page.getByLabel('Email used for the order').fill(email);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('alert')).toContainText('once it is delivered');
  await deliver(number);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('status')).toContainText(/Your reference is #RET-[0-9A-Z]+\./);
  await expect(page.getByRole('status')).toContainText('pickup within 48 hours');
});
