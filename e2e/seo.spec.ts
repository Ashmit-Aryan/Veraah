import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { isPrivatePath } from '../src/lib/config';

/** Reads the built site (run `npm run build` first). */
const pages = readdirSync('dist', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('index.html'))
  .map((file) => ({
    path: `/${file.replace(/index\.html$/, '')}`,
    html: readFileSync(join('dist', file), 'utf8'),
  }));

const attr = (html: string, pattern: RegExp) => pattern.exec(html)?.[1];

test('every page has a title, description, canonical and share image, and valid JSON-LD', () => {
  test.skip(test.info().project.name !== 'desktop', 'reads files only; once is enough');
  const problems: string[] = [];
  const titles = new Map<string, string>();

  for (const { path, html } of pages) {
    const title = attr(html, /<title>([^<]+)<\/title>/);
    const description = attr(html, /<meta name="description" content="([^"]*)"/);
    const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/);
    const image = attr(html, /<meta property="og:image" content="([^"]+)"/);
    if (!title) problems.push(`${path}: no <title>`);
    else if (titles.has(title) && path !== '/404/')
      problems.push(`${path}: same title as ${titles.get(title)}`);
    else titles.set(title, path);
    // Private pages are never indexed, so only public pages need a full snippet.
    if (
      !isPrivatePath(path) &&
      (!description || description.length < 50 || description.length > 170)
    )
      problems.push(`${path}: description is ${description?.length ?? 0} characters (want 50–170)`);
    if (!canonical || new URL(canonical).pathname !== path)
      problems.push(`${path}: canonical is ${canonical}`);
    if (!image || !existsSync(join('dist', new URL(image).pathname)))
      problems.push(`${path}: share image ${image} is missing`);
    for (const [, json] of html.matchAll(
      /<script type="application\/ld\+json">([^<]*)<\/script>/g,
    )) {
      try {
        JSON.parse(json);
      } catch {
        problems.push(`${path}: JSON-LD does not parse`);
      }
    }
  }
  expect(problems).toEqual([]);
});

test('the right pages carry the right structured data', () => {
  test.skip(test.info().project.name !== 'desktop', 'reads files only; once is enough');
  const types = (path: string) =>
    [...pages.find((p) => p.path === path)!.html.matchAll(/"@type":"(\w+)"/g)].map(([, t]) => t);
  expect(types('/')).toEqual(expect.arrayContaining(['Organization', 'WebSite']));
  expect(types('/faq/')).toEqual(expect.arrayContaining(['FAQPage', 'BreadcrumbList']));
  expect(types('/products/velvet-oxblood/')).toEqual(
    expect.arrayContaining(['Product', 'BreadcrumbList']),
  );
  expect(types('/sizing-guide/')).toContain('BreadcrumbList');
  expect(types('/journal/lasting-two-weeks/')).toEqual(
    expect.arrayContaining(['Article', 'BreadcrumbList']),
  );
});
