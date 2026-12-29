/** The sitemap: every public page, for search engines. */
import { isOpenPage, isPrivatePath } from './config';
import { POLICY_SLUGS } from './policies';
import type { Bundle, Collection, Post, Product, Review, ShopSettings } from './schemas';

/** "./shop/index.astro" → "/shop/". Pages with a [slug] have one address per record instead. */
export const pagePaths = (files: string[]): string[] =>
  files
    .filter((file) => !file.includes('['))
    .map((file) => file.replace(/^\.\//, '/').replace(/(\/index)?\.astro$/, '/'));

export interface SitemapPage {
  path: string;
  /** When the page last changed. Left out when nobody knows: a wrong date is worse than none. */
  updatedAt?: string;
}

interface Shop {
  settings: ShopSettings;
  products: Product[];
  collections: Collection[];
  bundles: Bundle[];
  posts: Post[];
  reviews: Review[];
}

/** Every page with something to see. `paths` are the fixed ones; the rest have one page per record. */
export function publicPages(paths: string[], shop: Shop): SitemapPage[] {
  const { settings, products, collections, bundles, posts, reviews } = shop;
  const sets = products.filter(({ category }) => category === 'sets');
  // The same pages say "noindex" while they are empty.
  const empty = [
    ...(products.length ? [] : ['/shop/']),
    ...(sets.some(({ tags }) => tags.includes('new')) ? [] : ['/new-arrivals/']),
    ...(reviews.length ? [] : ['/reviews/']),
  ];
  const pagesOf = (folder: string, records: { slug: string; updatedAt?: string }[]) =>
    records.map(({ slug, updatedAt }) => ({ path: `/${folder}/${slug}/`, updatedAt }));
  return [
    ...paths
      .filter((path) => isOpenPage(path, settings) && !empty.includes(path))
      .map((path) => ({ path })),
    ...pagesOf('products', products),
    ...pagesOf(
      'collections',
      collections.filter(({ slug }) => sets.some((set) => set.collectionSlugs.includes(slug))),
    ),
    ...pagesOf('bundles', bundles),
    ...pagesOf('journal', posts),
    ...pagesOf(
      'policies',
      POLICY_SLUGS.map((slug) => ({ slug })),
    ),
  ];
}

export function renderSitemap(site: string, pages: SitemapPage[]): string {
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const urls = [...byPath.values()]
    .filter(({ path }) => !isPrivatePath(path.replace(/(?<=.)\/$/, '')))
    .sort((a, b) => (a.path < b.path ? -1 : 1))
    .map(({ path, updatedAt }) => {
      const changed = updatedAt ? `<lastmod>${updatedAt}</lastmod>` : '';
      return `<url><loc>${new URL(path, site).href}</loc>${changed}</url>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}
