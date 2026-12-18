import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addVelvetOxblood, open } from './helpers';

// Every built page (run `npm run build` first), plus a search query so its results render.
const PAGES = [
  ...readdirSync('dist', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('index.html'))
    .map((file) => `/${file.replace(/index\.html$/, '')}`),
  '/search/?q=oxblood',
];

test('every page carries a strict Content Security Policy and nothing breaks it', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the policy is the same on every screen size');
  test.setTimeout(90_000);
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(
        `Refused to load: ${event.violatedDirective} ${event.blockedURI} @ ${location.pathname} ${event.sourceFile}:${event.lineNumber} ${event.sample}`,
      );
    });
  });

  await addVelvetOxblood(page); // the drawer's progress bar sets an inline style
  for (const url of PAGES) {
    await open(page, url);
    const policy = await page
      .locator('meta[http-equiv="content-security-policy"]')
      .getAttribute('content');
    expect(policy, url).toContain("default-src 'self'");
    expect(policy, url).toContain("object-src 'none'");
    expect(policy, url).toMatch(/script-src 'self'( 'sha256-[^']+')*;/); // no 'unsafe-inline' for scripts
  }
  expect(violations).toEqual([]);
});
