/**
 * What stays the same until the code changes: the brand, the site's address and the links in the
 * header, menu and footer. Fees, times and contact details are not here: the admin can change them,
 * so pages read them from `Astro.locals.settings`.
 */
import { storeConfig } from '@/data/store-config';
import type { ShopSettings } from '@/lib/schemas';

export { storeConfig };
export type { StoreConfig } from '@/data/store-config';

/** Production launch flag. Defaults to `false`: every page is noindex until explicitly opened. */
export const allowIndexing = import.meta.env?.PUBLIC_ALLOW_INDEXING === 'true';

export const siteUrl = storeConfig.site.url;

export interface NavLink {
  label: string;
  href: string;
}

/** The header's links, and the large ones in the phone menu. Order matters. */
export const PRIMARY_NAV: readonly NavLink[] = [
  { label: 'Shop', href: '/shop/' },
  { label: 'Collections', href: '/collections/' },
  { label: 'Bundles', href: '/bundles/' },
  { label: 'Custom order', href: '/custom-order/' },
  { label: 'Sizing guide', href: '/sizing-guide/' },
  { label: 'Journal', href: '/journal/' },
  { label: 'About', href: '/about/' },
] as const;

/** Secondary links inside the mobile drawer, in addition to PRIMARY_NAV. */
export const MOBILE_MENU_EXTRA: readonly NavLink[] = [
  { label: 'Home', href: '/' },
  { label: 'How to apply', href: '/guide/apply-and-remove/' },
  { label: 'FAQ', href: '/faq/' },
  { label: 'Contact', href: '/contact/' },
  { label: 'Track order', href: '/track-order/' },
] as const;

export const ACCOUNT_LINKS: readonly NavLink[] = [
  { label: 'Account', href: '/account/' },
  { label: 'Wishlist', href: '/wishlist/' },
] as const;

export interface FooterColumn {
  heading: string;
  links: readonly NavLink[];
}

/** Footer columns from PLAN.md §6 navigation map. */
export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: 'Shop',
    links: [
      { label: 'All sets', href: '/shop/' },
      { label: 'Collections', href: '/collections/' },
      { label: 'Sizing kit', href: '/sizing-guide/#sizing-kit' },
      { label: 'Bundles', href: '/bundles/' },
      { label: 'Gift cards', href: '/gift-cards/' },
      { label: 'Custom order', href: '/custom-order/' },
    ],
  },
  {
    heading: 'Help',
    links: [
      { label: 'Shipping', href: '/policies/shipping-policy/' },
      { label: 'Cancelling and refunds', href: '/policies/returns-policy/' },
      { label: 'Cancel or report a problem', href: '/returns/' },
      { label: 'Track order', href: '/track-order/' },
      { label: 'FAQ', href: '/faq/' },
      { label: 'Contact', href: '/contact/' },
    ],
  },
  {
    heading: 'Brand',
    links: [
      { label: 'About', href: '/about/' },
      { label: 'Journal', href: '/journal/' },
      { label: 'Lookbook', href: '/lookbook/' },
      { label: 'Reviews', href: '/reviews/' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy policy', href: '/policies/privacy-policy/' },
      { label: 'Terms of service', href: '/policies/terms-of-service/' },
    ],
  },
] as const;

/** False for a page that has nothing to show yet: no link leads to it, and it isn't in the sitemap. */
export const isOpenPage = (href: string, { payments, has }: ShopSettings): boolean =>
  !(
    (href === '/gift-cards/' && !payments.giftCards) ||
    (href === '/collections/' && !has.collections) ||
    (href === '/bundles/' && !has.bundles) ||
    (href === '/bestsellers/' && !has.bestsellers) ||
    (href === '/sale/' && !has.sale) ||
    (href === '/journal/' && !has.journal) ||
    (href === '/lookbook/' && !has.lookbook) ||
    (href === '/sizing-guide/#sizing-kit' && !has.sizingKit)
  );

export { isPrivatePath, PRIVATE_PATHS } from './private-paths.mjs';

/** True when a primary nav link should show its active underline for `pathname`. */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href);
}
