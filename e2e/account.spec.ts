import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addVelvetOxblood, fillAddress, noSidewaysScroll, open } from './helpers';

test.describe('account', () => {
  const signInAs = async (page: Page, email = 'ananya@example.com') => {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('longenough');
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
  };
  const buyOneSet = async (page: Page, email = 'ananya@example.com') => {
    await addVelvetOxblood(page);
    await open(page, '/checkout/');
    await fillAddress(page);
    await page.getByLabel('Email').fill(email);
    await page
      .getByRole('button', { name: /place order/i })
      .last()
      .click();
    await expect(page).toHaveURL(/\/order-confirmation\/$/);
  };

  test('a signed-out visit goes to sign in and comes back afterwards', async ({ page }) => {
    await open(page, '/account/orders/');
    await expect(page).toHaveURL(/\/account\/login\/\?redirect=%2Faccount%2Forders%2F/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back.');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/orders\/$/);
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  });

  test('a ?redirect= that points off the site is ignored', async ({ page }) => {
    await open(page, '/account/login/?redirect=//evil.example/steal');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/$/);
    expect(new URL(page.url()).hostname).not.toContain('evil');
  });

  test('sign-in explains each mistake, and sign-up checks the passwords match', async ({
    page,
  }) => {
    await open(page, '/account/login/');
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();
    expect(await noSidewaysScroll(page)).toBe(true);

    await page.getByRole('button', { name: 'Create account', exact: true }).first().click();
    await page.getByLabel('Full name').fill('Ananya Mehta');
    await page.getByLabel('Email').fill('ananya@example.com');
    await page.getByLabel('Password', { exact: true }).fill('longenough');
    await page.getByLabel('Confirm password').fill('different1');
    await page.getByRole('button', { name: 'Create account', exact: true }).last().click();
    await expect(page.getByText('Passwords do not match')).toBeVisible();

    await page.getByLabel('Confirm password').fill('longenough');
    await page.getByRole('button', { name: 'Create account', exact: true }).last().click();
    await expect(page).toHaveURL(/\/account\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back, Ananya');
  });

  test('reset password shows "Check your inbox"', async ({ page }) => {
    await open(page, '/account/login/?mode=reset');
    await page.getByLabel('Email').fill('ananya@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toContainText('Check your inbox');
    await expect(page.getByRole('status')).toContainText('ananya@example.com');
  });

  test('signing out goes home and locks the account pages again', async ({ page }) => {
    await open(page, '/account/login/');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/$/);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    // Nothing about the shopper stays on a shared device (no orders were placed in this test).
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('ananya');
    await open(page, '/account/');
    await expect(page).toHaveURL(/\/account\/login\//);
  });

  test('order history shows the order with a receipt, a reorder and a return link', async ({
    page,
  }) => {
    await buyOneSet(page);
    await open(page, '/account/login/?redirect=/account/orders/');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/orders\/$/);

    const detail = page.getByRole('article');
    await expect(detail.getByRole('heading', { name: 'Order VRH-2049' })).toBeVisible();
    await expect(detail).toContainText('Velvet Oxblood');
    await expect(detail).toContainText('₹1,378');
    await expect(detail).toContainText('14B Pali Hill Residences');
    await expect(detail).toContainText('Order placed');
    expect(await noSidewaysScroll(page)).toBe(true);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      detail.getByRole('button', { name: 'Download receipt' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Veraah-receipt-VRH-2049.html');
    const receipt = await readFile((await download.path())!, 'utf8');
    expect(receipt).toContain('VRH-2049');
    expect(receipt).toContain('₹1,378');

    await expect(detail.getByRole('link', { name: 'Request a return' })).toHaveAttribute(
      'href',
      '/returns/?order=VRH-2049',
    );
    await detail.getByRole('button', { name: 'Reorder' }).click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');

    await open(page, '/account/');
    await expect(page.getByText(/1 order\. Latest: VRH-2049/)).toBeVisible();
  });

  test('orders placed with another email are not shown', async ({ page }) => {
    await buyOneSet(page, 'someone.else@example.com');
    await open(page, '/account/login/?redirect=/account/orders/');
    await signInAs(page, 'ananya@example.com');
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
    await expect(page.getByText('VRH-2049')).toHaveCount(0);
  });

  test('every internal link on the account pages resolves', async ({ page }) => {
    const checkLinks = async (url: string) => {
      await open(page, url);
      const hrefs = await page
        .locator('a[href^="/"]:not([href^="//"])')
        .evaluateAll((links) => [
          ...new Set(links.map((a) => (a as HTMLAnchorElement).getAttribute('href')!)),
        ]);
      for (const href of hrefs) {
        const response = await page.request.get(href.split('#')[0] || '/');
        expect(response.status(), `${url} links to ${href}`).toBeLessThan(400);
      }
    };

    await checkLinks('/account/login/?mode=signup'); // signed out: the form is shown
    await open(page, '/account/login/');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/$/);
    for (const url of ['/account/', '/account/orders/']) await checkLinks(url);
  });
});
