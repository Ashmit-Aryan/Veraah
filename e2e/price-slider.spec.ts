import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { noSidewaysScroll, open, settled, smallTargets } from './helpers';

/** The filters: beside the list on a computer, in a sheet on a phone. */
async function openFilters(page: Page) {
  if (test.info().project.name !== 'mobile') {
    return page.getByRole('complementary', { name: 'Filters' });
  }
  await page.getByRole('button', { name: /^Filters/ }).click();
  const sheet = page.getByRole('dialog', { name: /^Filter / });
  await settled(page);
  return sheet;
}

/** Presses on a slider's line, `share` of the way along it. */
async function pointOn(page: Page, name: string, share: number) {
  const slider = page.getByRole('slider', { name });
  await slider.scrollIntoViewIfNeeded();
  const box = (await slider.boundingBox())!;
  return { x: box.x + 22 + (box.width - 44) * share, y: box.y + box.height / 2 };
}

test('the price filter: keys move both ends, the list and the link follow', async ({ page }) => {
  await open(page, '/shop/');
  const count = page.getByText(/^Showing \d+ of/);
  await expect(count).toHaveText('Showing 6 of 6 sets');
  const filters = await openFilters(page);
  const lowest = filters.getByRole('slider', { name: 'Lowest price' });
  const highest = filters.getByRole('slider', { name: 'Highest price' });
  await expect(filters.getByText('₹0 – ₹50,000+')).toBeVisible();

  await lowest.focus();
  for (let i = 0; i < 12; i += 1) await page.keyboard.press('ArrowRight');
  await expect(lowest).toHaveAttribute('aria-valuetext', '₹1,200');
  await expect(count).toHaveText('Showing 4 of 4 sets');
  await page.keyboard.press('Tab');
  await expect(highest).toBeFocused();
  await page.keyboard.press('Home'); // it can't go below the lowest
  await expect(highest).toHaveAttribute('aria-valuetext', '₹1,200');
  for (let i = 0; i < 2; i += 1) await page.keyboard.press('ArrowRight');
  await expect(filters.getByText('₹1,200 – ₹1,400')).toBeVisible();
  await expect(count).toHaveText('Showing 3 of 3 sets');
  await expect(page).toHaveURL(/\?price=1200-1400$/);

  await page.reload();
  await expect(count).toHaveText('Showing 3 of 3 sets');
  const again = await openFilters(page);
  await expect(again.getByText('₹1,200 – ₹1,400')).toBeVisible();
  await again.getByRole('button', { name: /^(Clear all|Reset)$/ }).click();
  await expect(again.getByText('₹0 – ₹50,000+')).toBeVisible();
  await expect(page).toHaveURL(/\/shop\/$/);
});

test('the price filter: dragging a thumb, and a tap on the line', async ({ page }) => {
  await open(page, '/shop/');
  const filters = await openFilters(page);
  const highest = filters.getByRole('slider', { name: 'Highest price' });
  const lowest = filters.getByRole('slider', { name: 'Lowest price' });

  const from = await pointOn(page, 'Highest price', 1);
  const to = await pointOn(page, 'Highest price', 0.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(highest).toHaveAttribute('aria-valuetext', /^₹3,[789]00$/); // while dragging
  await page.mouse.up();
  await expect(highest).toHaveAttribute('aria-valuetext', /^₹3,[789]00$/);
  await expect(lowest).toHaveAttribute('aria-valuetext', '₹0');

  const tap = await pointOn(page, 'Lowest price', 0.18);
  await page.mouse.click(tap.x, tap.y);
  await expect(lowest).toHaveAttribute('aria-valuetext', /^₹1,[345]00$/);
  await expect(highest).toHaveAttribute('aria-valuetext', /^₹3,[789]00$/);

  // Dragged past the other one, it stops there and the other stays.
  const start = await pointOn(page, 'Lowest price', 0.18);
  const past = await pointOn(page, 'Lowest price', 0.9);
  const top = await highest.getAttribute('aria-valuetext');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(past.x, past.y, { steps: 8 });
  await page.mouse.up();
  await expect(lowest).toHaveAttribute('aria-valuetext', top!);
  await expect(highest).toHaveAttribute('aria-valuetext', top!);
});

test('the price filter: old links, tools, and no accessibility problem', async ({ page }) => {
  await open(page, '/shop/?price=under-1200');
  const count = page.getByText(/^Showing \d+ of/);
  await expect(count).toHaveText('Showing 2 of 2 sets');
  await open(page, '/shop/?category=tools&price=0-150');
  await expect(count).toHaveText('Showing 2 of 2 tools');

  const filters = await openFilters(page);
  await expect(filters.getByText('₹0 – ₹150')).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
  if (test.info().project.name === 'mobile') {
    expect(await smallTargets(page)).toEqual([]);
    await expect(page.getByRole('button', { name: 'Show 2 tools' })).toBeVisible();
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
