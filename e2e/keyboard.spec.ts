import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

/** Every built shopper page (run `npm run build` first); account pages redirect when signed out. */
const PAGES = readdirSync('dist', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('index.html') && !/^(styleguide|account)/.test(f))
  .map((f) => `/${f.replace(/index\.html$/, '')}`);

const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el && el !== document.body
      ? (el.getAttribute('aria-label') ?? el.textContent ?? '').trim()
      : null;
  });

test('every page: no console errors, a visible focus ring on each Tab stop, 44 px tap targets', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  const mobile = test.info().project.name === 'mobile';

  for (const url of PAGES) {
    await open(page, url);
    if (mobile) {
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
          ),
        ]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return false;
            if (el.classList.contains('sr-only')) return false; // the skip link grows when focused
            // Links inside running text are exempt (WCAG 2.5.8 "inline").
            if (el.tagName === 'A' && el.closest('p, dd') && !el.className.includes('btn'))
              return false;
            return r.width < 44 || r.height < 44;
          })
          .map(
            (el) =>
              `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim()}"`,
          ),
      );
      for (const s of small) problems.push(`${url} small target ${s}`);
    } else {
      await page.mouse.click(1, 1);
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab');
        const missing = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const s = getComputedStyle(el);
          const ring =
            (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
          return ring
            ? null
            : `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim()}"`;
        });
        if (missing) problems.push(`${url} no focus ring on ${missing}`);
      }
    }
  }
  expect([...new Set(problems)]).toEqual([]);
});

test('the skip link is the first Tab stop and jumps to the content', async ({ page }) => {
  await open(page, '/shop/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  const box = await skip.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44); // visible and tappable once focused
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});

test('the bag drawer keeps focus inside, closes on Escape and returns focus', async ({ page }) => {
  await open(page, '/products/velvet-oxblood/');
  const add = page.getByRole('button', { name: /^add to bag\b.*velvet oxblood$/i }).first();
  await add.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Your bag' });
  await expect(drawer).toBeVisible();

  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(add).toBeFocused();
});

test('the mobile menu opens from the keyboard and gives focus back on Escape', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'the menu button only shows on small screens');
  await open(page, '/');
  const button = page.getByRole('button', { name: 'Open navigation menu' });
  await button.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('dialog');
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(await menu.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  expect(await focused(page)).toBe('Open navigation menu');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('shows every section at once and turns off movement', async ({ page }) => {
    await open(page, '/');
    // Without reduced motion, sections below the fold wait to fade in as you scroll.
    const hidden = await page
      .locator('.reveal')
      .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length);
    expect(hidden).toBe(0);
    const durations = await page
      .locator('.reveal, .btn, a img')
      .evaluateAll((els) =>
        els.map((el) => parseFloat(getComputedStyle(el).transitionDuration) || 0),
      );
    expect(Math.max(...durations)).toBeLessThan(0.01);
  });
});

test('without reduced motion, lower sections fade in as they scroll into view', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, '/');
  const last = page.locator('.reveal').last();
  await expect(last).not.toHaveClass(/is-visible/);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveClass(/is-visible/);
});
