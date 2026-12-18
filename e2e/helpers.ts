import { expect, type Page } from '@playwright/test';

/** Go to a page and wait until its client:load React islands are interactive. */
export async function open(page: Page, url: string) {
  await page.goto(url);
  await page.waitForFunction(() => !document.querySelector('astro-island[client="load"][ssr]'));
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

export const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
