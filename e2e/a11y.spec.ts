import { readdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { open, settled } from './helpers';

// Every built page (run `npm run build` first). Styleguide is a developer page, not for shoppers.
const PAGES = readdirSync('dist', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('index.html') && !file.startsWith('styleguide'))
  .map((file) => `/${file.replace(/index\.html$/, '')}`);

test('no page has an accessibility problem axe can find (WCAG 2.2 AA and best practice)', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // Account pages send signed-out visitors to sign in, and sign-in sends signed-in visitors on.
  // Scan each in the state where it shows its own content.
  await page.addInitScript(() => {
    const { pathname } = location;
    if (pathname.startsWith('/admin/')) sessionStorage.setItem('veraah:admin-gate', 'open'); // scan the screens
    if (pathname.startsWith('/account/login')) localStorage.removeItem('veraah:auth:v1');
    else if (pathname.startsWith('/account/')) {
      const user = { name: 'Ananya Mehta', email: 'ananya@example.com' };
      localStorage.setItem('veraah:auth:v1', JSON.stringify({ user, names: {} }));
    }
  });
  const problems: string[] = [];
  for (const url of PAGES) {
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
