/** The sitemap: every public page, for search engines. */
import { isPrivatePath } from './private-paths.mjs';

/** "./shop/index.astro" → "/shop/". Pages with a [slug] have one address per record instead. */
export const pagePaths = (files: string[]): string[] =>
  files
    .filter((file) => !file.includes('['))
    .map((file) => file.replace(/^\.\//, '/').replace(/(\/index)?\.astro$/, '/'));

export function renderSitemap(site: string, paths: string[]): string {
  const urls = [...new Set(paths)]
    .filter((path) => !isPrivatePath(path.replace(/(?<=.)\/$/, '')))
    .sort()
    .map((path) => `<url><loc>${new URL(path, site).href}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}
