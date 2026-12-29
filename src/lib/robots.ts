/**
 * What search engines may show: the robots.txt builder and each page's own robots tag.
 * When indexing is disabled (the default) everything is disallowed; when
 * `PUBLIC_ALLOW_INDEXING=true` private/utility paths are disallowed and the
 * sitemap is advertised.
 */
import type { ShopSettings } from '@/lib/schemas';
import { isOpenPage, isPrivatePath, PRIVATE_PATHS } from './config';

export interface RobotsOptions {
  allowIndexing: boolean;
  sitemapUrl: string;
}

export function renderRobotsTxt({ allowIndexing, sitemapUrl }: RobotsOptions): string {
  if (!allowIndexing) {
    return ['User-agent: *', 'Disallow: /', ''].join('\n');
  }

  const lines = [
    'User-agent: *',
    'Allow: /',
    '',
    '# Private, transactional and utility routes',
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}/`),
    '',
    '# Update PUBLIC_SITE_URL if the production host changes.',
    `Sitemap: ${sitemapUrl}/sitemap-index.xml`,
    '',
  ];
  return lines.join('\n');
}

/** What CatalogExplorer writes in the address. Every choice of filters shows the same few sets again. */
const FILTERS = ['category', 'shape', 'length', 'colour', 'finish', 'price', 'sort'];

interface PageRobots {
  allowIndexing: boolean;
  url: URL;
  /** Missing when the backend can't be reached. */
  settings: ShopSettings | undefined;
  noindex?: boolean;
  nofollow?: boolean;
}

/** The page's robots tag, or null for a page to show in search results. */
export function robotsFor({ allowIndexing, url, settings, noindex, nofollow }: PageRobots) {
  // PUBLIC_ALLOW_INDEXING=false (the default) keeps the whole site out of search engines.
  if (!allowIndexing) return 'noindex, nofollow';
  const hidden =
    noindex ||
    isPrivatePath(url.pathname) ||
    (settings && !isOpenPage(url.pathname, settings)) ||
    FILTERS.some((name) => url.searchParams.has(name));
  return hidden ? `noindex, ${nofollow ? 'nofollow' : 'follow'}` : null;
}
