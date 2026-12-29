import { expect, it } from 'vitest';
import { bundles } from '../src/data/bundles';
import { collections } from '../src/data/collections';
import { products } from '../src/data/products';
import { reviews } from '../src/data/reviews';
import { pagePaths, publicPages, renderSitemap } from '../src/lib/sitemap';
import { settings } from './setup';

it('lists every public page once, and no private or [slug] page', () => {
  const pages = pagePaths([
    './index.astro',
    './shop/index.astro',
    './about.astro',
    './products/[slug].astro',
    './admin/index.astro',
    './account/orders.astro',
    './404.astro',
  ]);
  const xml = renderSitemap(
    'https://veraah.in',
    [...pages, '/products/velvet-oxblood/', '/shop/'].map((path) => ({ path })),
  );
  expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)).toEqual([
    'https://veraah.in/',
    'https://veraah.in/about/',
    'https://veraah.in/products/velvet-oxblood/',
    'https://veraah.in/shop/',
  ]);
});

it('dates only the pages whose last change is known', () => {
  const xml = renderSitemap('https://veraah.in', [
    { path: '/about/' },
    { path: '/products/a/', updatedAt: '2026-12-28T10:00:00.000Z' },
  ]);
  expect(xml).toContain('<url><loc>https://veraah.in/about/</loc></url>');
  expect(xml).toContain(
    '<url><loc>https://veraah.in/products/a/</loc><lastmod>2026-12-28T10:00:00.000Z</lastmod></url>',
  );
});

it('leaves out pages with nothing to see', () => {
  const fixed = ['/', '/shop/', '/new-arrivals/', '/reviews/', '/bundles/', '/journal/'];
  const none = { settings, products: [], collections, bundles: [], posts: [], reviews: [] };
  const has = { ...settings.has, bundles: false, journal: false };
  const empty = publicPages(fixed, { ...none, settings: { ...settings, has } });
  expect(empty.map(({ path }) => path).filter((path) => !path.startsWith('/policies/'))).toEqual([
    '/',
  ]);
  const full = publicPages(fixed, { ...none, products, bundles, reviews }).map(({ path }) => path);
  expect(full).toEqual(
    expect.arrayContaining([
      ...fixed,
      '/products/velvet-oxblood/',
      '/collections/evening-oxblood/',
      '/bundles/evening-duo/',
      '/policies/privacy-policy/',
    ]),
  );
});
