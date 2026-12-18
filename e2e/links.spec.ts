import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

/** Run `npm run build` first: this reads the built site in dist/. */
test('every internal link and image in the built pages points at something that exists', () => {
  test.skip(test.info().project.name !== 'desktop', 'reads files only; once is enough');

  const pages = readdirSync('dist', { recursive: true, encoding: 'utf8' }).filter((f) =>
    f.endsWith('.html'),
  );
  expect(pages.length).toBeGreaterThan(20);

  const dead: string[] = [];
  for (const page of pages) {
    const html = readFileSync(join('dist', page), 'utf8');
    for (const [, url] of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
      if (url.startsWith('//')) continue;
      const path = decodeURIComponent(url.split(/[?#]/)[0]);
      const found = path.endsWith('/')
        ? existsSync(join('dist', path, 'index.html'))
        : existsSync(join('dist', path)) || existsSync(join('dist', path, 'index.html'));
      if (!found) dead.push(`${page} -> ${url}`);
    }
  }
  expect([...new Set(dead)]).toEqual([]);
});
