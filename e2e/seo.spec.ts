import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { isPrivatePath } from '../src/lib/config';
import { PAGES } from './helpers';

const attr = (html: string, pattern: RegExp) => pattern.exec(html)?.[1];

test('every page has a title, description, canonical and share image, and valid JSON-LD', async ({
  request,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const problems: string[] = [];
  const titles = new Map<string, string>();

  for (const path of PAGES) {
    const html = await (await request.get(path)).text();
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
    if (!image || !existsSync(join('public', new URL(image).pathname)))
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

test('the right pages carry the right structured data', async ({ request }) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const types = async (path: string) =>
    [...(await (await request.get(path)).text()).matchAll(/"@type":"(\w+)"/g)].map(([, t]) => t);
  expect(await types('/')).toEqual(expect.arrayContaining(['Organization', 'WebSite']));
  expect(await types('/faq/')).toEqual(expect.arrayContaining(['FAQPage', 'BreadcrumbList']));
  expect(await types('/products/velvet-oxblood/')).toEqual(
    expect.arrayContaining(['Product', 'BreadcrumbList']),
  );
  expect(await types('/sizing-guide/')).toContain('BreadcrumbList');
  expect(await types('/journal/lasting-two-weeks/')).toEqual(
    expect.arrayContaining(['Article', 'BreadcrumbList']),
  );
});
