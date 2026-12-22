import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { open, PAGES as ALL, settled, signUp } from './helpers';

// Styleguide is a developer page, not for shoppers.
const PAGES = ALL.filter((path) => path !== '/styleguide/');

test('no page has an accessibility problem axe can find (WCAG 2.2 AA and best practice)', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // Account pages send signed-out visitors to sign in, and sign-in sends signed-in visitors on.
  // Scan each in the state where it shows its own content.
  await page.addInitScript(() => {
    const { pathname } = location;
    if (pathname.startsWith('/admin/')) sessionStorage.setItem('veraah:admin-gate', 'open'); // scan the screens
  });
  const problems: string[] = [];
  for (const url of PAGES) {
    if (/^\/account\/(login|reset)\//.test(url)) await page.context().clearCookies();
    else if (url.startsWith('/account/')) await signUp(page.request);
    await open(page, url);
    if (url.startsWith('/admin/')) await expect(page.locator('main')).not.toContainText('Loading');
    await settled(page);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .analyze();
    for (const v of violations) {
      problems.push(
        `${url} [${v.impact}] ${v.id}: ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')}`,
      );
    }
  }
  expect(problems).toEqual([]);
});
