import type { APIRoute } from 'astro';
import { getBundles, getCollections, getPosts, getProducts, getReviews } from '@/lib/api';
import { allowIndexing, siteUrl } from '@/lib/config';
import { pagePaths, publicPages, renderSitemap } from '@/lib/sitemap';

const PAGES = pagePaths(Object.keys(import.meta.glob('./**/*.astro'))); // the names; nothing is loaded

export const GET: APIRoute = async ({ locals }) => {
  if (!allowIndexing) return new Response(null, { status: 404 });
  const [products, collections, bundles, posts, reviews] = await Promise.all([
    getProducts(),
    getCollections(),
    getBundles(),
    getPosts(),
    getReviews(),
  ]);
  const shop = { settings: locals.settings, products, collections, bundles, posts, reviews };
  return new Response(renderSitemap(siteUrl, publicPages(PAGES, shop)), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
