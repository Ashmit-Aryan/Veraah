import { expect, it } from 'vitest';
import { pagePaths, renderSitemap } from '../src/lib/sitemap';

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
  const xml = renderSitemap('https://veraah.in', [...pages, '/products/velvet-oxblood/', '/shop/']);
  expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)).toEqual([
    'https://veraah.in/',
    'https://veraah.in/about/',
    'https://veraah.in/products/velvet-oxblood/',
    'https://veraah.in/shop/',
  ]);
});
