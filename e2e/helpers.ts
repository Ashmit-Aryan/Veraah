import { readdirSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { ADMIN, BACKEND } from '../playwright.config';
import { bundles } from '../src/data/bundles';
import { collections } from '../src/data/collections';
import { products } from '../src/data/products';
import { POLICIES } from '../src/lib/policies';
import { pagePaths } from '../src/lib/sitemap';

const files = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' });
const slugs = (folder: string, records: { slug: string }[]) =>
  records.map(({ slug }) => `/${folder}/${slug}/`);

/** Every page of the shop and the admin. The test backend starts with the records in src/data. */
export const PAGES = [
  ...pagePaths(
    files('src/pages')
      .filter((file) => file.endsWith('.astro'))
      .map((f) => `./${f}`),
  ),
  ...slugs('products', products),
  ...slugs('collections', collections),
  ...slugs('bundles', bundles),
  ...slugs('policies', POLICIES),
  ...slugs(
    'journal',
    files('src/content/journal').map((f) => ({ slug: f.replace(/\.md$/, '') })),
  ),
].filter((path) => path !== '/500/'); // only shown when something is broken

/** Go to a page and wait until its client:load React islands are interactive. */
export async function open(page: Page, url: string) {
  const response = await page.goto(url);
  await page.waitForFunction(() => !document.querySelector('astro-island[client="load"][ssr]'));
  return response!;
}

/** Signs this browser in as the admin, without the form. */
export async function signInAdmin(page: Page) {
  expect((await page.request.post(`${BACKEND}/auth/sign-in`, { data: ADMIN })).ok()).toBe(true);
}

export async function addVelvetOxblood(page: Page) {
  await open(page, '/products/velvet-oxblood/');
  await page
    .getByRole('button', { name: /^add to bag\b.*velvet oxblood$/i })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');
}

export async function fillAddress(page: Page) {
  await page.getByLabel('Email').fill('ananya@example.com');
  await page.getByLabel('Mobile number').fill('9876543210');
  await page.getByLabel('First name').fill('Ananya');
  await page.getByLabel('Last name').fill('Mehta');
  await page.getByLabel('Street address').fill('14B Pali Hill Residences');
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
export const smallTargets = (page: Page) =>
  page.evaluate(() =>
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
