import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  buyOneSet,
  deliver,
  emailsTo,
  newEmail,
  noSidewaysScroll,
  open,
  PASSWORD,
  ready,
  signUp,
} from './helpers';

test.describe('account', () => {
  const signInAs = async (page: Page, email: string, password = PASSWORD) => {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
  };

  test('a signed-out visit goes to sign in and comes back afterwards', async ({
    page,
    request,
  }) => {
    const email = await signUp(request);
    await open(page, '/account/orders/');
    await expect(page).toHaveURL(/\/account\/login\/\?redirect=%2Faccount%2Forders%2F/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back.');
    await ready(page);
    await signInAs(page, email, 'not the password');
    await expect(page.getByRole('alert')).toContainText('That email and password don’t match.');
    await signInAs(page, email);
    await expect(page).toHaveURL(/\/account\/orders\/$/);
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  });

  test('a ?redirect= that points off the site is ignored', async ({ page, request }) => {
    const email = await signUp(request);
    await open(page, '/account/login/?redirect=//evil.example/steal');
    await signInAs(page, email);
    await expect(page).toHaveURL(/\/account\/$/);
    expect(new URL(page.url()).hostname).not.toContain('evil');
  });

  test('sign-in explains each mistake, and sign-up checks the passwords match', async ({
    page,
    request,
  }) => {
    await open(page, '/account/login/');
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();
    expect(await noSidewaysScroll(page)).toBe(true);

    const signUpButton = page.getByRole('button', { name: 'Create account', exact: true });
    await signUpButton.first().click();
    await page.getByLabel('Full name').fill('Ananya Mehta');
    await page.getByLabel('Email').fill(await signUp(request));
    await page.getByLabel('Password', { exact: true }).fill('longenough');
    await page.getByLabel('Confirm password').fill('different1');
    await signUpButton.last().click();
    await expect(page.getByText('Passwords do not match')).toBeVisible();

    await page.getByLabel('Confirm password').fill('longenough');
    await signUpButton.last().click();
    await expect(page.getByText('There is already an account with this email')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();

    await page.getByLabel('Email').fill(newEmail());
    await signUpButton.last().click();
    await expect(page).toHaveURL(/\/account\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back, Ananya');
  });

  test('a forgotten password: the email’s link sets a new one, once', async ({ page, request }) => {
    const email = await signUp(request);
    await open(page, '/account/login/?mode=reset');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toContainText('Check your inbox');
    await expect(page.getByRole('status')).toContainText(email);

    const [reset] = await emailsTo(request, email);
    const link = reset!.body.match(/\/account\/reset\/#\S+/)![0];
    const choose = async (password: string) => {
      await open(page, '/'); // the address differs only after "#", which alone doesn't reload
      await open(page, link);
      await page.getByLabel('New password').fill(password);
      await page.getByLabel('Confirm password').fill(password);
      await page.getByRole('button', { name: 'Save password' }).click();
    };
    await choose('a brand new password');
    await expect(page.getByRole('status')).toContainText('Your password is changed');
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.getByRole('link', { name: 'Sign in' }).click();
    await page.waitForFunction(() => !document.querySelector('astro-island[client="load"][ssr]'));
    await signInAs(page, email); // the old one
    await expect(page.getByRole('alert')).toContainText('don’t match');
    await signInAs(page, email, 'a brand new password');
    await expect(page).toHaveURL(/\/account\/$/);

    await choose('another password');
    await expect(page.getByRole('alert')).toContainText('expired or was already used');
  });

  test('signing out goes home and locks the account pages again', async ({ page }) => {
    const email = await signUp(page.request);
    await open(page, '/account/');
    await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/'); // the home page itself, not only any address that ends in "/"
    // Nothing about the shopper stays on a shared device (no orders were placed in this test).
    const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, document.cookie]));
    expect(kept).not.toMatch(/ananya|shopper-/i);
    await open(page, '/account/');
    await expect(page).toHaveURL(/\/account\/login\//);
  });

  test('order history shows the order with a receipt, a reorder and a return link', async ({
    page,
  }) => {
    const email = await signUp(page.request);
    const number = await buyOneSet(page, email);
    await open(page, '/account/orders/');

    const detail = page.getByRole('article');
    await expect(detail.getByRole('heading', { name: `Order ${number}` })).toBeVisible();
    await expect(detail).toContainText('Velvet Oxblood');
    await expect(detail).toContainText('₹1,378');
    await expect(detail).toContainText('14B Pali Hill Residences');
    await expect(detail).toContainText('Order placed');
    expect(await noSidewaysScroll(page)).toBe(true);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      detail.getByRole('button', { name: 'Download receipt' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(`Veraah-receipt-${number}.html`);
    const receipt = await readFile((await download.path())!, 'utf8');
    expect(receipt).toContain(number);
    expect(receipt).toContain('₹1,378');

    const back = detail.getByRole('link', { name: 'Request a return' });
    await expect(back).toHaveCount(0); // nothing to send back yet
    await deliver(number);
    await open(page, '/account/orders/');
    await expect(back).toHaveAttribute('href', `/returns/?order=${number}`);
    await detail.getByRole('button', { name: 'Reorder' }).click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');

    await open(page, '/account/');
    await expect(page.getByText(new RegExp(`1 order\\. Latest: ${number}`))).toBeVisible();
  });

  test('signing up with someone’s email does not show their earlier orders', async ({ page }) => {
    const email = newEmail();
    const number = await buyOneSet(page, email); // as a guest
    await signUp(page.request, email);
    await open(page, '/account/orders/');
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
    await expect(page.getByText(number)).toHaveCount(0);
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
    await signUp(page.request);
    for (const url of ['/account/', '/account/orders/']) await checkLinks(url);
  });
});
