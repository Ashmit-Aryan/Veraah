import type { APIRoute } from 'astro';
import { getBundles, getCollections, getProducts } from '@/lib/api';
import { allowIndexing, siteUrl } from '@/lib/config';
import { getPosts } from '@/lib/journal';
import { POLICY_SLUGS } from '@/lib/policies';
import { pagePaths, renderSitemap } from '@/lib/sitemap';

const PAGES = pagePaths(Object.keys(import.meta.glob('./**/*.astro'))); // the names; nothing is loaded

export const GET: APIRoute = async ({ locals }) => {
  if (!allowIndexing) return new Response(null, { status: 404 });
  const [products, collections, bundles, posts] = await Promise.all([
    getProducts(),
    getCollections(),
    getBundles(),
    getPosts(),
  ]);
  const body = renderSitemap(siteUrl, [
    ...PAGES.filter((path) => path !== '/gift-cards/' || locals.settings.payments.giftCards),
    ...products.map((p) => `/products/${p.slug}/`),
    ...collections.map((c) => `/collections/${c.slug}/`),
    ...bundles.map((b) => `/bundles/${b.slug}/`),
    ...posts.map((p) => `/journal/${p.id}/`),
    ...POLICY_SLUGS.map((slug) => `/policies/${slug}/`),
  ]);
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
