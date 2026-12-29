import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { products } from '../src/data/products';
import { isPrivatePath } from '../src/lib/config';
import { PAGES } from './helpers';

const SITE = 'https://veraah.in';
const attr = (html: string, pattern: RegExp) => {
  const text = pattern.exec(html)?.[1];
  // In one pass, so "&amp;quot;" stays "&quot;".
  return text?.replace(/&(?:#39|#38|quot|#34|amp);/g, (entity) => ENTITIES[entity]!);
};
const ENTITIES: Record<string, string> = {
  '&#39;': "'",
  '&#38;': '&',
  '&quot;': '"',
  '&#34;': '"',
  '&amp;': '&',
};
const meta = (html: string, name: string) =>
  attr(html, new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`));

type Data = Record<string, unknown> & { '@type': string };
const structured = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map(
    ([, json]) => JSON.parse(json!) as Data,
  );

const isAbsolute = (url: unknown) => typeof url === 'string' && url.startsWith(`${SITE}/`);
const filled = (value: unknown) => typeof value === 'string' && value.trim() !== '';

/** What Google asks of each kind. */
const VALID: Record<string, (data: Data, page: string) => boolean> = {
  Organization: (d) => filled(d.name) && isAbsolute(d.url) && isAbsolute(d.logo),
  WebSite: (d) => filled(d.name) && isAbsolute(d.url),
  FAQPage: (d) => (d.mainEntity as unknown[]).length > 0,
  BreadcrumbList: (d) => inOrder(d, 'item'),
  ItemList: (d) => inOrder(d, 'url'),
  Article: (d) =>
    filled(d.headline) &&
    filled(d.description) &&
    /^\d{4}-\d\d-\d\d$/.test(String(d.datePublished)) &&
    isAbsolute(d.image),
  Product: (d, page) => {
    const offer = d.offers as Record<string, unknown>;
    const rating = d.aggregateRating as { ratingValue: number; reviewCount: number } | undefined;
    return (
      filled(d.name) &&
      filled(d.description) &&
      (d.brand as { name: string }).name === 'Veraah' &&
      (d.image as unknown[]).length > 0 &&
      (d.image as unknown[]).every(isAbsolute) &&
      Number(offer.price) > 0 &&
      offer.priceCurrency === 'INR' &&
      /^https:\/\/schema\.org\/(In|OutOf)Stock$/.test(String(offer.availability)) &&
      offer.url === SITE + page &&
      (!rating || (rating.reviewCount > 0 && rating.ratingValue >= 1 && rating.ratingValue <= 5))
    );
  },
};
const inOrder = (data: Data, address: 'item' | 'url') => {
  const items = data.itemListElement as Record<string, unknown>[];
  return items.length > 0 && items.every((e, i) => e.position === i + 1 && isAbsolute(e[address]));
};

test('every page tells search engines all they need, and no two say the same', async ({
  request,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const problems: string[] = [];
  const said = new Map<string, string>();
  const { width, height } = await sharp('public/og-default.jpg').metadata();

  for (const path of PAGES) {
    const answer = await request.get(`${path}?from=instagram`); // as a counted link would
    const html = await answer.text();
    const wrong = (what: string) => problems.push(`${path}: ${what}`);
    const once = (kind: string, text: string) => {
      const other = said.get(`${kind} ${text}`);
      if (other) wrong(`same ${kind} as ${other}`);
      said.set(`${kind} ${text}`, path);
    };
    if (answer.status() !== (path === '/404/' ? 404 : 200)) wrong(`answers ${answer.status()}`);

    const title = attr(html, /<title>([^<]+)<\/title>/);
    const description = meta(html, 'description');
    if (!title || title.length > 60) wrong(`title is “${title}”`);
    else if (path !== '/404/') once('title', title);
    // Private pages are never indexed, so only public pages need a full snippet and one main heading.
    if (!isPrivatePath(path)) {
      const { length } = description ?? '';
      if (length < 70 || length > 155) wrong(`description has ${length} characters`);
      else once('description', description!);
      if (/\s\s/.test(`${title}${description}`)) wrong('double spaces');
      const headings = html.match(/<h1[\s>]/g)?.length ?? 0;
      if (headings !== 1) wrong(`${headings} h1 headings`);
    }

    const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/);
    if (canonical !== SITE + path) wrong(`canonical is ${canonical}`);
    if (meta(html, 'og:url') !== canonical) wrong('og:url is not the canonical address');

    const image = meta(html, 'og:image');
    if (!isAbsolute(image) || !existsSync(join('public', new URL(image!).pathname)))
      wrong(`share image ${image} is missing`);
    if (!meta(html, 'og:image:alt')) wrong('the share image is not described');
    const size = [meta(html, 'og:image:width'), meta(html, 'og:image:height')].join();
    const real = image === `${SITE}/og-default.jpg` ? `${width},${height}` : ',';
    if (size !== real) wrong(`share image size is “${size}”`);
    for (const [name, value] of [
      ['title', title],
      ['description', description],
      ['image', image],
      ['image:alt', meta(html, 'og:image:alt')],
    ]) {
      if (meta(html, `twitter:${name}`) !== value) wrong(`twitter:${name} differs`);
      if (meta(html, `og:${name}`) !== value) wrong(`og:${name} differs`);
    }

    for (const data of structured(html)) {
      if (!VALID[data['@type']]?.(data, path)) wrong(`${data['@type']} is not valid`);
    }
    if (/<img(?![^>]*\salt)[^>]*>/.test(html)) wrong('an image without alt');
  }
  expect(problems).toEqual([]);
});

test('the right pages carry the right structured data', async ({ request }) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const types = async (path: string) =>
    structured(await (await request.get(path)).text()).map((data) => data['@type']);
  const has = async (path: string, ...wanted: string[]) =>
    expect(await types(path), path).toEqual(expect.arrayContaining(wanted));
  await has('/', 'Organization', 'WebSite');
  await has('/faq/', 'FAQPage', 'BreadcrumbList');
  await has('/products/velvet-oxblood/', 'Product', 'BreadcrumbList');
  await has('/bundles/evening-duo/', 'Product', 'BreadcrumbList');
  await has('/sizing-guide/', 'BreadcrumbList');
  await has('/journal/before-you-start/', 'Article', 'BreadcrumbList');
  for (const list of [
    '/shop/',
    '/new-arrivals/',
    '/bestsellers/',
    '/sale/',
    '/collections/',
    '/collections/evening-oxblood/',
    '/bundles/',
    '/journal/',
  ]) {
    await has(list, 'ItemList', 'BreadcrumbList');
  }
});

test('a product shows its own photo when shared, and links lead to and from it', async ({
  request,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const read = async (path: string) => (await request.get(path)).text();
  const oxblood = await read('/products/velvet-oxblood/');
  expect(meta(oxblood, 'og:image')).toBe(`${SITE}/images/products/velvet-oxblood.svg`);
  expect(meta(oxblood, 'og:image:alt')).toBe('Velvet Oxblood press-on nail set');
  expect(attr(oxblood, /<title>([^<]+)/)).toBe('Velvet Oxblood almond press-on nails — Veraah');
  expect(oxblood).toContain('href="/collections/evening-oxblood/"');
  expect(await read('/collections/evening-oxblood/')).toContain('href="/products/velvet-oxblood/"');

  // Also those that only show after "Load more" or under Tools.
  const shop = await read('/shop/');
  for (const { slug } of products) expect(shop).toContain(`href="/products/${slug}/"`);
});

test('an old address leads on for good, and a wrong one is really not found', async ({
  request,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'the same on every screen size');
  const moved = await request.get('/products/rose-wax-classic/?from=instagram', {
    maxRedirects: 0,
  });
  expect(moved.status()).toBe(301);
  expect(moved.headers().location).toBe('/products/rose-wax-french/?from=instagram');
  for (const folder of ['products', 'collections', 'bundles', 'journal', 'policies', 'nope']) {
    const answer = await request.get(`/${folder}/not-a-page/`);
    expect(answer.status(), folder).toBe(404);
    expect(meta(await answer.text(), 'robots'), folder).toContain('noindex');
  }
});
