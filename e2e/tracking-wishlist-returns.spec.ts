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

  // From here, cancelling needs nothing typed but the reason.
  await page.getByRole('link', { name: 'Cancel or report a problem' }).first().click();
  await expect(page.getByLabel('Which item?')).toHaveValue(/^Velvet Oxblood · /);
  await expect(page.getByLabel('Order number')).toHaveValue(number);
  await expect(page.getByLabel('Email used for the order')).toHaveValue(new RegExp(email, 'i'));
  expect(page.url()).not.toContain('@');
  await page.getByLabel('What happened?').selectOption('cancel');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('status')).toContainText(/Your reference is #RET-/);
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

test('a problem with an order: plain errors, then a reference and where to send the video', async ({
  page,
}) => {
  const email = newEmail();
  const number = await buyOneSet(page, email);
  await open(page, `/returns/?order=${number}`);
  await expect(page.getByLabel('Order number')).toHaveValue(number);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByLabel('Email used for the order')).toBeFocused();
  await expect(page.locator('#return-reason-error')).toHaveText('Choose what happened');

  await page.getByLabel('Email used for the order').fill('someone@example.com');
  await page.getByLabel('Which item?').fill('Velvet Oxblood, size M');
  await page.getByLabel('What happened?').selectOption('damaged');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('alert')).toContainText('couldn’t find that order');
  await page.getByLabel('Email used for the order').fill(email);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('alert')).toContainText('haven’t sent order');
  await deliver(number);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('status')).toContainText(/Your reference is #RET-[0-9A-Z]+\./);
  await expect(page.getByRole('status')).toContainText(
    'opening video and photos to care@veraah.in',
  );
});
