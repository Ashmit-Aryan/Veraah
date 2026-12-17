/**
 * robots.txt builder — shared by the static `/robots.txt` endpoint and unit tests.
 * When indexing is disabled (the default) everything is disallowed; when
 * `PUBLIC_ALLOW_INDEXING=true` private/utility paths are disallowed and the
 * sitemap is advertised.
 */
import { PRIVATE_PATHS } from './config';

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
    '# Private, transactional and utility routes (kept in sync with astro.config.mjs)',
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}/`),
    '',
    '# Update PUBLIC_SITE_URL if the production host changes.',
    `Sitemap: ${sitemapUrl}/sitemap-index.xml`,
    '',
  ];
  return lines.join('\n');
}
