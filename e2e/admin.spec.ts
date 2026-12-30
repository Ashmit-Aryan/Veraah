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
    data: { name: 'Asha Rao', email, password: 'a long password', phone: '9876543210' },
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

test('the side menu stays where it was after moving to another section', async ({ page }) => {
  test.skip(test.info().project.name === 'mobile', 'the side menu is desktop-only');
  await page.setViewportSize({ width: 1440, height: 600 });
  await signInAdmin(page);
  await open(page, '/admin/');
  const menu = page.getByRole('navigation', { name: 'Admin', exact: true });
  const at = () => menu.evaluate((nav) => nav.scrollTop);
  const bottom = await menu.evaluate((nav) => (nav.scrollTop = nav.scrollHeight));
  expect(await at()).toBeGreaterThan(0);
  const end = await at();
  expect(end).toBeLessThanOrEqual(bottom);
  await menu.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/$/);
  expect(await at()).toBe(end);
  await expect(menu.getByRole('link', { name: 'Settings' })).toBeInViewport({ ratio: 1 });

  // Not only at an end: a place in the middle is kept too, also after a reload and after going back.
  await menu.evaluate((nav) => (nav.scrollTop = 200));
  await menu.getByRole('link', { name: 'Customers' }).click();
  await expect(page).toHaveURL(/\/admin\/customers\/$/);
  expect(await at()).toBe(200);
  await page.reload();
  expect(await at()).toBe(200);
  await menu.evaluate((nav) => (nav.scrollTop = 230));
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/settings\/$/);
  // Settings would be out of sight at 230, so the menu moves just far enough to show it.
  await expect(menu.getByRole('link', { name: 'Settings' })).toBeInViewport({ ratio: 1 });
});

test('the side menu shows the section you are in, with or without storage', async ({ page }) => {
  test.skip(test.info().project.name === 'mobile', 'the side menu is desktop-only');
  await page.setViewportSize({ width: 1440, height: 600 });
  await signInAdmin(page);
  const current = page
    .getByRole('navigation', { name: 'Admin', exact: true })
    .locator('[aria-current="page"]');
  await open(page, '/admin/settings/');
  await expect(current).toBeInViewport({ ratio: 1 });

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get: () => {
        throw new Error('blocked');
      },
    }),
  );
  await open(page, '/admin/content/');
  await expect(current).toBeInViewport({ ratio: 1 });
  expect(errors.filter((message) => message === 'blocked')).toEqual([]);
});

test('phone: More fits a short screen and closes on a tap outside or Escape', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'the bottom bar is phone-only');
  await page.setViewportSize({ width: 360, height: 480 });
  await signInAdmin(page);
  await open(page, '/admin/settings/');
  const nav = page.getByRole('navigation', { name: 'Admin mobile' });
  const more = nav.locator('summary');
  const list = nav.locator('details ul');
  await more.click();

  const [box, bar] = [(await list.boundingBox())!, (await nav.boundingBox())!];
  expect(box.y).toBeGreaterThan(0); // room left above to tap outside
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  expect(await list.evaluate((ul) => ul.scrollHeight > ul.clientHeight)).toBe(true);
  // The section you are in is marked, and in sight without scrolling for it.
  const current = list.locator('[aria-current="page"]');
  await expect(current).toHaveText('Settings');
  await expect(current).toBeInViewport({ ratio: 1 });

  await page.mouse.click(180, box.y / 2);
  await expect(list).toBeHidden();
  await more.click();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(more).toBeFocused();
});
