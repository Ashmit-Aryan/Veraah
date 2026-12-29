/** The admin, only reading. Tests that save something are in admin-changes.spec.ts. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, BACKEND } from '../playwright.config';
import { open, settled, signInAdmin, smallTargets } from './helpers';

/** axe problems, plus (on the phone project) controls under 44 px. */
async function problems(page: Page, where: string) {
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

test('asks for the admin’s email and password, opens every screen, and signs out', async ({
  page,
}) => {
  await open(page, '/admin/orders/');
  const signIn = page.getByRole('button', { name: 'Sign in' });
  await expect(signIn).toBeVisible();
  expect(await problems(page, 'sign-in')).toEqual([]);
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill('not the password');
  await signIn.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Search orders')).toHaveCount(0);
  await page.getByLabel('Password').fill(ADMIN.password);
  await signIn.click();
  await expect(page.getByRole('button', { name: /VRH-2045/ })).toBeVisible();
  await open(page, '/admin/');
  await expect(page.getByRole('heading', { name: 'Takings per day' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(signIn).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Takings per day' })).toHaveCount(0);
});

test('a shopper’s account can’t open the admin, and pages hold no private data', async ({
  page,
}) => {
  const email = `shopper-${test.info().project.name}@example.com`;
  const signUp = await page.request.post(`${BACKEND}/auth/sign-up`, {
    data: { name: 'Asha Rao', email, password: 'a long password' },
  });
  expect(signUp.ok()).toBe(true);
  await open(page, '/admin/orders/');
  await expect(page.getByRole('alert')).toContainText('can’t open the admin');
  await expect(page).toHaveURL('/admin/orders/'); // told so here, not sent to sign in and back
  await expect(page.getByText('VRH-2045')).toHaveCount(0);
  expect((await page.request.get(`${BACKEND}/admin/orders`)).status()).toBe(403);

  await signInAdmin(page);
  for (const path of ['orders', 'customers', 'custom-orders', 'reviews', 'discounts']) {
    const html = await (await page.request.get(`/admin/${path}/`)).text();
    expect(html).not.toMatch(/Rhea|Nisha|Kiara|VERAAH10|VRH-20/);
  }
});

test('a sign-in that ends asks again and keeps what was typed', async ({ page }) => {
  await signInAdmin(page);
  await open(page, '/admin/customers/?customer=rhea.shah@example.com');
  await page.locator('#customer-notes').fill('Half a note');
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Save notes' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('#customer-notes')).toBeHidden();
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('#customer-notes')).toHaveValue('Half a note');
});

test('says so when the backend can’t be reached, and tries again', async ({ page }) => {
  await signInAdmin(page);
  await page.route('**/admin/reviews', (route) => route.abort());
  await open(page, '/admin/reviews/');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute('**/admin/reviews');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: /^Waiting/ })).toBeVisible();
});

test('dashboard switches between 7 and 30 days and links low stock to inventory', async ({
  page,
}) => {
  await signInAdmin(page);
  await open(page, '/admin/');
  await expect(page.locator('#sales-title + ol > li')).toHaveCount(7);
  await page.getByRole('button', { name: 'Last 30 days' }).click();
  await expect(page.locator('#sales-title + ol > li')).toHaveCount(30);
  await page.getByRole('link', { name: /Inventory \(\d+ low\)/ }).click();
  await expect(page.getByRole('button', { name: /Low stock/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('forms say what is wrong next to the field, before anything is saved', async ({ page }) => {
  await signInAdmin(page);
  await open(page, '/admin/orders/');
  await page.getByLabel('Search orders').fill('ishita');
  await expect(page.getByRole('status').filter({ hasText: 'order' })).toHaveText(/^\d orders?$/);

  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Lavender Mist/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-name-error')).toHaveText(/Enter a name/);
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await page.getByLabel('Name', { exact: true }).fill('Lavender Mist');
  const line = page.locator('#product-shortDescription');
  const written = await line.inputValue();
  await line.fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-shortDescription-error')).toHaveText('Write a short line');
  await line.fill(written);
  // This one only the backend knows, and it saves nothing.
  await page.getByLabel('Google Drive link').fill('https://cdn.example.com/a.jpg');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-photo-error')).toContainText('Upload a photo');

  await open(page, '/admin/discounts/');
  await page.getByLabel('Code', { exact: true }).fill('VERAAH10');
  await page.getByLabel('Percent off').fill('95');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.locator('#discount-value-error')).toHaveText(/90 or below/);
  await page.getByLabel('Percent off').fill('15');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.locator('#discount-code-error')).toHaveText(/already exists/);

  await open(page, '/admin/settings/');
  await page.getByLabel('On the way, slowest (business days)').fill('1');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Make this the same or more')).toBeVisible();
  await expect(page.getByLabel('On the way, slowest (business days)')).toBeFocused();
});

test('opened editors, the order panel and the refund dialog pass axe and 44 px checks', async ({
  page,
}) => {
  await signInAdmin(page);
  const found: string[] = [];
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Lavender Mist/ }).click();
  await expect(page.getByRole('heading', { name: 'Lavender Mist' })).toBeVisible();
  await page.getByRole('button', { name: 'New set' }).click();
  await expect(page.getByRole('button', { name: 'Create draft' })).toBeVisible();
  found.push(...(await problems(page, 'product editor')));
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
  await open(page, '/admin/bundles/');
  await page.getByRole('button', { name: 'New bundle' }).click();
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByText('Choose an item').first()).toBeVisible();
  found.push(...(await problems(page, 'bundle editor')));
  if (test.info().project.name === 'mobile') {
    await page.getByRole('navigation', { name: 'Admin mobile' }).getByText('More').click();
    found.push(...(await problems(page, 'More menu')));
  }
  expect(found).toEqual([]);
});

test('phone: More opens the other admin sections', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'the bottom bar is phone-only');
  await signInAdmin(page);
  await open(page, '/admin/');
  const nav = page.getByRole('navigation', { name: 'Admin mobile' });
  await nav.getByText('More').click();
  await nav.getByRole('link', { name: 'Messages' }).click();
  await expect(page).toHaveURL(/\/admin\/messages\/$/);
});
