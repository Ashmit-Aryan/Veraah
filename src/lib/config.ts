/**
 * App-wide configuration exposed to pages, layouts, components and islands.
 *
 * `src/data/store-config.ts` is the single editable home for policy numbers and
 * brand placeholders; this module is the typed gateway to it (mock data is never
 * imported directly by UI code). Navigation and footer links live here so the
 * header, mobile menu and footer always agree.
 */
import { storeConfig } from '@/data/store-config';

export { storeConfig };
export type { StoreConfig } from '@/data/store-config';

/** Production launch flag. Defaults to `false`: every page is noindex until explicitly opened. */
export const allowIndexing = import.meta.env?.PUBLIC_ALLOW_INDEXING === 'true';

export const siteUrl = storeConfig.site.url;
export const brand = storeConfig.brand;
export const policies = storeConfig.policies;
export const taxes = storeConfig.taxes;
export const orderConfig = storeConfig.order;

export const freeShippingThreshold = storeConfig.policies.shipping.freeShippingThreshold;

export interface NavLink {
  label: string;
  href: string;
}

/** Exact primary navigation from SCREEN.md / DESIGN.md — order matters. */
export const PRIMARY_NAV: readonly NavLink[] = [
  { label: 'Shop', href: '/shop/' },
  { label: 'Collections', href: '/collections/' },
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
      { label: 'Returns', href: '/policies/returns-policy/' },
      { label: 'Start a return', href: '/returns/' },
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

/** Routes that must never be indexed or appear in the sitemap. */
export const PRIVATE_PATHS = [
  '/admin',
  '/account',
  '/checkout',
  '/cart',
  '/order-confirmation',
  '/wishlist',
  '/search',
  '/track-order',
  '/returns',
  '/maintenance',
  '/styleguide',
  '/404',
] as const;

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PATHS.some(
    (path) => pathname === path || pathname === `${path}/` || pathname.startsWith(`${path}/`),
  );
}

/** True when a primary nav link should show its active underline for `pathname`. */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href);
}
