import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addVelvetOxblood, fillAddress, open, smallTargets } from './helpers';

const unlock = (page: import('@playwright/test').Page) =>
  page.addInitScript(() => sessionStorage.setItem('veraah:admin-gate', 'open'));

test('the demo gate asks for the passphrase it prints, then opens every screen', async ({
  page,
}) => {
  await open(page, '/admin/');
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
  await expect(page.getByRole('dialog')).toBeVisible();
  found.push(...(await problems(page, 'refund dialog')));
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
