import type { APIRoute } from 'astro';
import { allowIndexing, siteUrl } from '@/lib/config';
import { renderRobotsTxt } from '@/lib/robots';

export const prerender = true;

export const GET: APIRoute = () => {
  const body = renderRobotsTxt({ allowIndexing, sitemapUrl: siteUrl });
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
