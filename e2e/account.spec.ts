import { expect, test, type Page } from '@playwright/test';
import { BACKEND } from '../playwright.config';
import {
  buyOneSet,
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
    await page.getByLabel('Mobile number').fill('98765 43210');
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

  test('order history shows the order with its bill, a reorder and a return link', async ({
    page,
  }) => {
    const email = await signUp(page.request);
    const number = await buyOneSet(page, email);
    await open(page, '/account/orders/');

    const detail = page.getByRole('article');
    await expect(detail.getByRole('heading', { name: `Order ${number}` })).toBeVisible();
    await expect(detail).toContainText('Velvet Oxblood');
    await expect(detail).toContainText('₹1,399');
    await expect(detail).toContainText('14B Pali Hill Residences');
    await expect(detail).toContainText('Order placed');
    expect(await noSidewaysScroll(page)).toBe(true);

    await expect(detail.getByRole('link', { name: 'Download bill' })).toHaveAttribute(
      'href',
      /^\/bill\/#[0-9a-f]{32}$/,
    );

    const back = detail.getByRole('link', { name: 'Cancel or report a problem' });
    await expect(back).toHaveAttribute('href', `/returns/?order=${number}`);
    await detail.getByRole('button', { name: 'Reorder' }).click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');

    await open(page, '/account/');
    await expect(page.getByText(new RegExp(`1 order\\. Latest: ${number}`))).toBeVisible();
  });

  test('orders and custom sets from before the account are there, without the address', async ({
    page,
  }) => {
    const email = newEmail();
    const number = await buyOneSet(page, email); // as a guest
    const custom = await page.request.post(`${BACKEND}/custom-orders`, {
      data: {
        measurements: '14, 11, 12, 11, 8 mm',
        designNotes: 'Ivory with fine gold lines',
        budget: 3500,
        name: 'Ananya Mehta',
        email,
        whatsapp: '9876543210',
      },
    });
    const { reference } = (await custom.json()) as { reference: string };
    await signUp(page.request, email);
    await open(page, '/account/orders/');
    const detail = page.getByRole('article');
    await expect(detail.getByRole('heading', { name: `Order ${number}` })).toBeVisible();
    await expect(detail).toContainText('Velvet Oxblood');
    await expect(detail).toContainText('You weren’t signed in');
    await expect(detail).not.toContainText('Pali Hill');
    await expect(detail.getByRole('link', { name: 'Download bill' })).toHaveCount(0);
    const sets = page.getByRole('region', { name: 'Your custom sets' });
    await expect(sets).toContainText(reference);
    await expect(sets).toContainText('Open it with the link in our email.');
    expect(await noSidewaysScroll(page)).toBe(true);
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
