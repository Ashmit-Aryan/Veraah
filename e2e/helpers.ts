import { readdirSync } from 'node:fs';
import { randomInt, randomUUID } from 'node:crypto';
import { expect, request, type APIRequestContext, type Page } from '@playwright/test';
import { ADMIN, BACKEND } from '../playwright.config';
import { samplePosts } from '../backend/tests/sample-content';
import { bundles } from '../src/data/bundles';
import { collections } from '../src/data/collections';
import { products } from '../src/data/products';
import { slugOf } from '../src/lib/admin';
import { POLICY_SLUGS } from '../src/lib/policies';
import { pagePaths } from '../src/lib/sitemap';

const files = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' });
const slugs = (folder: string, records: { slug: string }[]) =>
  records.map(({ slug }) => `/${folder}/${slug}/`);

/** Every page of the shop and the admin. The test backend starts with the records in src/data and
 * backend/tests/sample-content.ts. */
export const PAGES = [
  ...pagePaths(
    files('src/pages')
      .filter((file) => file.endsWith('.astro'))
      .map((f) => `./${f}`),
  ),
  ...slugs('products', products),
  ...slugs('collections', collections),
  ...slugs('bundles', bundles),
  ...POLICY_SLUGS.map((slug) => `/policies/${slug}/`),
  ...slugs(
    'journal',
    samplePosts
      .filter(({ status }) => status === 'published')
      .map(({ title }) => ({ slug: slugOf(title) })),
  ),
].filter((path) => path !== '/500/'); // only shown when something is broken

/** Waits until the page's client:load React islands are interactive. What is typed before that is lost. */
export const ready = (page: Page) =>
  page.waitForFunction(() => !document.querySelector('astro-island[client="load"][ssr]'));

/** Go to a page and wait until it is ready. */
export async function open(page: Page, url: string) {
  const response = await page.goto(url);
  await ready(page);
  return response!;
}

/** Signs this browser in as the admin, without the form. */
export async function signInAdmin(page: Page) {
  expect((await page.request.post(`${BACKEND}/auth/sign-in`, { data: ADMIN })).ok()).toBe(true);
}

/** Size S. A set is made to order, so many tests can buy it at the same time. */
export async function addVelvetOxblood(page: Page) {
  await open(page, '/products/velvet-oxblood/');
  await page.getByRole('button', { name: 'S', exact: true }).click();
  await page
    .getByRole('button', { name: /^add to bag\b.*velvet oxblood$/i })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');
}

/** All tests share one backend, so each one that needs a person makes its own. */
export const newEmail = () => `shopper-${randomUUID()}@example.com`;
export const PASSWORD = 'longenough';

/** Makes an account. With `page.request`, that page is then signed in to it. */
export async function signUp(request: APIRequestContext, email = newEmail()) {
  const data = { name: 'Ananya Mehta', email, password: PASSWORD, phone: '9876543210' };
  const response = await request.post(`${BACKEND}/auth/sign-up`, { data });
  expect(response.status()).toBe(201);
  return email;
}

/**
 * Signs in or out so that `url` shows its own content. Account pages send signed-out visitors to
 * sign in, and sign-in sends signed-in visitors on: that would also break off the next page a test opens.
 */
export async function signInFor(page: Page, url: string) {
  await page.goto('about:blank'); // the page before this one may still be asking who is signed in
  if (/^\/account\/(login|reset)\//.test(url)) await page.context().clearCookies();
  else if (url.startsWith('/account/')) await signUp(page.request);
  else if (url.startsWith('/admin/')) await signInAdmin(page);
}

/** What the backend has written to this person. Nothing is really sent in these tests. */
export async function emailsTo(request: APIRequestContext, email: string) {
  const emails = (await (await request.get(`${BACKEND}/test/emails`)).json()) as {
    recipient: string;
    subject: string;
    body: string;
  }[];
  return emails.filter(({ recipient }) => recipient === email);
}

/** Sends the checkout form and returns the number of the new order. */
export async function placeOrder(page: Page) {
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();
  await expect(page).toHaveURL(/\/order-confirmation\/$/);
  return (await page.getByText(/Order #VRH-\d{4}/).textContent())!.match(/VRH-\d{4}/)![0];
}

export async function buyOneSet(page: Page, email?: string) {
  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  await fillAddress(page, email);
  return placeOrder(page);
}

/** Marks an order as delivered, as the team would. */
export async function deliver(number: string) {
  const admin = await request.newContext({ baseURL: BACKEND });
  await admin.post('/auth/sign-in', { data: ADMIN });
  const answer = await admin.patch(`/admin/orders/${number}`, { data: { status: 'delivered' } });
  expect(answer.status()).toBe(200);
  await admin.dispose();
}

/** Someone new each time: a code works once per email address, phone number and address. */
export async function fillAddress(page: Page, email = newEmail()) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mobile number').fill(`9${randomInt(1e8, 1e9)}`);
  await page.getByLabel('First name').fill('Ananya');
  await page.getByLabel('Last name').fill('Mehta');
  await page.getByLabel('Street address').fill(`14B Pali Hill Residences, Flat ${randomInt(1e8)}`);
  await page.getByLabel('City').fill('Mumbai');
  await page.getByLabel('State').selectOption('Maharashtra');
  await page.getByLabel('PIN code').fill('400050');
}

/**
 * Wait for running animations and transitions to finish, so a scan measures the colours a person
 * sees, not a mid-fade blend. Endless ones (spinners) are skipped: they never finish. Two frames
 * first, so a fade a click or scroll has only just started is caught too.
 */
export const settled = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 2; i += 1) await new Promise((done) => requestAnimationFrame(done));
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => undefined)), // a cancelled animation is settled too
    );
  });

export const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** Visible controls smaller than 44 × 44 px (WCAG 2.5.8), as `TAG "label"`. */
export async function smallTargets(page: Page) {
  await settled(page); // halfway through a fade, a 44 px button can measure 43.9999
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
      ),
    ]
      .filter((el) => {
        // A tick box is tapped by its whole label.
        const label = el.matches('[type="checkbox"], [type="radio"]') && el.closest('label');
        const r = (label || el).getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return false;
        if (el.classList.contains('sr-only')) return false; // the skip link grows when focused
        // Links inside running text are exempt (WCAG 2.5.8 "inline").
        if (el.tagName === 'A' && el.closest('p, dd') && !el.className.includes('btn'))
          return false;
        return r.width < 44 || r.height < 44;
      })
      .map(
        (el) => `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim()}"`,
      ),
  );
}
