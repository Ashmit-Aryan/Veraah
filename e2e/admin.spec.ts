import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addVelvetOxblood, fillAddress, open, settled, smallTargets } from './helpers';

const unlock = (page: import('@playwright/test').Page) =>
  page.addInitScript(() => sessionStorage.setItem('veraah:admin-gate', 'open'));

test('the demo gate asks for the passphrase it prints, then opens every screen', async ({
  page,
}) => {
  await open(page, '/admin/');
  await settled(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByLabel('Passphrase').fill('wrong');
  await page.getByRole('button', { name: 'Open admin' }).click();
  await expect(page.getByText('That is not the demo passphrase')).toBeVisible();
  await page.getByLabel('Passphrase').fill('veraah-demo');
  await page.getByRole('button', { name: 'Open admin' }).click();
  await expect(page.getByRole('heading', { name: 'Takings per day' })).toBeVisible();
  await open(page, '/admin/orders/'); // same tab: stays open
  await expect(page.getByLabel('Search orders')).toBeVisible();
});

test('dashboard switches between 7 and 30 days and links low stock to inventory', async ({
  page,
}) => {
  await unlock(page);
  await open(page, '/admin/');
  const week = await page.locator('#sales-title + ol > li').count();
  expect(week).toBe(7);
  await page.getByRole('button', { name: 'Last 30 days' }).click();
  await expect(page.locator('#sales-title + ol > li')).toHaveCount(30);
  await page.getByRole('link', { name: /Inventory \(\d+ low\)/ }).click();
  await expect(page.getByRole('button', { name: /Low stock/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('orders: filter, ship with tracking, refund after confirming, and keep the changes', async ({
  page,
}) => {
  await unlock(page);
  await open(page, '/admin/orders/');
  await page.getByLabel('Search orders').fill('tara delhi');
  await expect(page.getByRole('status').filter({ hasText: 'order' })).toHaveText('1 order');
  await page.getByRole('button', { name: /VRH-2046/ }).click();
  await expect(page).toHaveURL(/order=VRH-2046/);
  // Cash on delivery, not yet paid: the status menu can't record a refund either.
  const status = page.getByLabel('Status', { exact: true });
  await status.selectOption('refunded');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#order-status-error')).toHaveText('Only a paid order can be refunded');
  await expect(status).toBeFocused();
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await expect(page.getByText('Add the tracking number first')).toBeVisible();
  await page.getByRole('button', { name: 'Generate label' }).click();
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('shipped');

  await page.getByLabel('Search orders').fill('');
  await page.getByRole('button', { name: /VRH-2047/ }).click();
  await page.getByRole('button', { name: 'Issue refund' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep the order' }).click();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('new');
  await page.getByRole('button', { name: 'Issue refund' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Refund ₹/ })
    .click();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('refunded');

  await page.reload();
  await page.getByRole('button', { name: /Shipped \(\d+\)/ }).click();
  await expect(page.getByRole('button', { name: /VRH-2046/ })).toBeVisible();
});

test('inventory: + and − change stock, never below zero, and are logged', async ({ page }) => {
  await unlock(page);
  await open(page, '/admin/inventory/');
  await page.getByLabel('Search by product or SKU').fill('VRH-VO-AMXS');
  const row = page.getByRole('row').filter({ hasText: 'VRH-VO-AMXS' });
  const count = row.locator('span.tabular-nums');
  const before = Number(await count.textContent());
  await row.getByRole('button', { name: 'One more VRH-VO-AMXS' }).click();
  await expect(count).toHaveText(String(before + 1));
  for (let i = 0; i <= before; i++)
    await row.getByRole('button', { name: 'One fewer VRH-VO-AMXS' }).click();
  await expect(count).toHaveText('0');
  await expect(row.getByRole('button', { name: 'One fewer VRH-VO-AMXS' })).toBeDisabled();
  await expect(page.getByText(/VRH-VO-AMXS: 1 → 0/)).toBeVisible();
});

test('products: validate, save, and start a draft set with its own variants', async ({ page }) => {
  await unlock(page);
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Velvet Oxblood/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-name-error')).toHaveText(/Enter a name/);
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await page.getByLabel('Name', { exact: true }).fill('Velvet Oxblood II');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: /Velvet Oxblood II/ })).toBeVisible();

  await page.getByRole('button', { name: 'New set' }).click();
  await expect(page.getByRole('heading', { name: 'New set (draft)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Variant prices (16)' })).toBeVisible();
  await page.getByRole('button', { name: 'Coffin' }).click(); // 2 shapes → 1
  await expect(page.getByRole('heading', { name: 'Variant prices (8)' })).toBeVisible();
  await page.getByLabel('URL slug').fill('velvet-oxblood');
  await page
    .getByLabel('Description', { exact: true })
    .fill('A new set for the spring collection.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-slug-error')).toHaveText('Another product uses this slug');
});

/** axe problems, plus (on the phone project) controls under 44 px. */
async function problems(page: import('@playwright/test').Page, where: string) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const found = violations.map((v) => `${where} ${v.id}: ${v.nodes[0]?.target.join(' ')}`);
  if (test.info().project.name === 'mobile') {
    found.push(...(await smallTargets(page)).map((t) => `${where} small target ${t}`));
  }
  return found;
}

test('opened editors, the order panel and the refund dialog pass axe and 44 px checks', async ({
  page,
}) => {
  await unlock(page);
  const found: string[] = [];
  await open(page, '/admin/products/?product=velvet-oxblood');
  await expect(page.getByRole('heading', { name: 'Velvet Oxblood' })).toBeVisible();
  found.push(...(await problems(page, 'product editor')));
  await page.getByRole('button', { name: 'New set' }).click();
  await expect(page.getByRole('heading', { name: 'New set (draft)' })).toBeVisible();
  found.push(...(await problems(page, 'draft editor')));
  await open(page, '/admin/orders/?order=VRH-2045');
  await expect(page.getByRole('heading', { name: 'VRH-2045' })).toBeVisible();
  found.push(...(await problems(page, 'order panel')));
  await page.getByRole('button', { name: 'Issue refund' }).click();
  found.push(...(await problems(page, 'refund dialog')));
  await open(page, '/admin/customers/?customer=rhea.shah@example.com');
  await expect(page.getByRole('heading', { name: 'Rhea Shah' })).toBeVisible();
  found.push(...(await problems(page, 'customer profile')));
  await open(page, '/admin/custom-orders/?request=CUS-8K2PQ');
  await expect(page.getByRole('heading', { name: 'Nisha Verma' })).toBeVisible();
  found.push(...(await problems(page, 'request panel')));
  if (test.info().project.name === 'mobile') {
    await page.getByRole('navigation', { name: 'Admin mobile' }).getByText('More').click();
    found.push(...(await problems(page, 'More menu')));
  }
  expect(found).toEqual([]);
});

test('an order placed in the shop appears first in the admin and takes its stock', async ({
  page,
}) => {
  await unlock(page);
  await open(page, '/admin/inventory/');
  await page.getByLabel('Search by product or SKU').fill('VRH-VO-AMXS');
  const count = page
    .getByRole('row')
    .filter({ hasText: 'VRH-VO-AMXS' })
    .locator('span.tabular-nums');
  const before = Number(await count.textContent());

  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  await fillAddress(page);
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();
  await expect(page).toHaveURL(/\/order-confirmation\/$/);

  await open(page, '/admin/orders/');
  const first = page.getByRole('list').getByRole('button').first();
  await expect(first).toContainText('VRH-2049');
  await expect(first).toContainText('Ananya Mehta');
  await first.click();
  await expect(page.getByRole('heading', { name: 'VRH-2049' })).toBeVisible();
  await expect(page.locator('#order-detail')).toContainText('1 × Velvet Oxblood');

  await open(page, '/admin/inventory/');
  await page.getByLabel('Search by product or SKU').fill('VRH-VO-AMXS');
  await expect(count).toHaveText(String(before - 1));
});

test('customers: a repeat buyer shows both orders, sizes, and keeps notes', async ({ page }) => {
  await unlock(page);
  await open(page, '/admin/customers/');
  await page.getByLabel('Search customers').fill('bengaluru');
  await page.getByRole('button', { name: /Rhea Shah/ }).click();
  const profile = page.locator('#customer-profile');
  await expect(profile.getByRole('link', { name: 'VRH-2047' })).toBeVisible();
  await expect(profile.getByRole('link', { name: 'VRH-2040' })).toBeVisible();
  await profile.getByLabel(/Notes/).fill('Prefers WhatsApp');
  await profile.getByRole('button', { name: 'Save notes' }).click();
  await page.reload();
  await expect(page.locator('#customer-notes')).toHaveValue('Prefers WhatsApp');
});

test('bundles: a price must stay under the parts, saves, and goes back to the shop price', async ({
  page,
}) => {
  await unlock(page);
  await open(page, '/admin/bundles/');
  const duo = page.getByRole('region', { name: 'Evening Duo' });
  const price = duo.getByLabel('New price (₹)');
  await price.fill('9999');
  await duo.getByRole('button', { name: 'Save price' }).click();
  await expect(duo.getByText(/Keep it under ₹/)).toBeVisible();
  await expect(price).toBeFocused();
  expect(await problems(page, 'bundle price error')).toEqual([]);
  await price.fill('1999');
  await duo.getByRole('button', { name: 'Save price' }).click();
  await page.reload();
  await expect(duo.getByText('₹1,999')).toBeVisible(); // kept after a reload
  await duo.getByRole('button', { name: 'Use shop price (₹2,149)' }).click();
  await expect(duo.getByText('₹2,149')).toBeVisible();
  await expect(duo.getByRole('button', { name: /Use shop price/ })).toHaveCount(0);
});

test('discounts: refuse a bad code, create a good one, pause a code', async ({ page }) => {
  await unlock(page);
  await open(page, '/admin/discounts/');
  await page.getByLabel('Code', { exact: true }).fill('VERAAH10');
  await page.getByLabel('Percent off').fill('95');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.locator('#discount-value-error')).toHaveText(/90 or below/);
  await page.getByLabel('Percent off').fill('15');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.locator('#discount-code-error')).toHaveText(/already exists/);
  await page.getByLabel('Code', { exact: true }).fill('diwali15');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.getByText('DIWALI15 created')).toBeVisible();
  await expect(page.getByRole('row', { name: /DIWALI15/ })).toContainText('15% off');
  await page.getByRole('button', { name: 'Pause VERAAH10' }).click();
  await expect(page.getByRole('row', { name: /VERAAH10/ })).toContainText('Paused');
});

test('custom orders: a quote is checked, sent, and sets the status', async ({ page }) => {
  await unlock(page);
  await open(page, '/admin/custom-orders/');
  await page.getByRole('button', { name: /Nisha Verma/ }).click();
  await page.getByRole('button', { name: 'Send quote' }).click();
  await expect(page.locator('#quote-quote-error')).toHaveText('Enter a price');
  await page.getByLabel('Price (₹)').fill('4200');
  await page.getByLabel('Note for Nisha').fill('We can paint the paisley by hand in 10 days.');
  await page.getByRole('button', { name: 'Send quote' }).click();
  await expect(page.getByLabel('Status')).toHaveValue('quoted');
  await expect(page.getByRole('button', { name: /Nisha Verma/ })).toContainText('Quote sent');
});

test('reviews: publish a waiting review and hide it again', async ({ page }) => {
  await unlock(page);
  await open(page, '/admin/reviews/');
  await expect(page.getByRole('button', { name: 'Waiting (2)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const kiara = page.getByRole('article').filter({ hasText: 'Kiara D.' });
  await kiara.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('button', { name: 'Waiting (1)' })).toBeVisible();
  await page.getByRole('button', { name: /^Published/ }).click();
  await page.getByLabel('Rating').selectOption('4');
  await page
    .getByRole('article')
    .filter({ hasText: 'Kiara D.' })
    .getByRole('button', { name: 'Hide' })
    .click();
  await page.getByRole('button', { name: /^Hidden/ }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Kiara D.' })).toBeVisible();
});

test('phone: More opens the other admin sections', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'the bottom bar is phone-only');
  await unlock(page);
  await open(page, '/admin/');
  const nav = page.getByRole('navigation', { name: 'Admin mobile' });
  await nav.getByText('More').click();
  await nav.getByRole('link', { name: 'Discounts' }).click();
  await expect(page).toHaveURL(/\/admin\/discounts\/$/);
});
