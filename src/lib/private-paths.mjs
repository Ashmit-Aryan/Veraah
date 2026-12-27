// @ts-check
/** The one list of private pages: the sitemap, robots.txt and each page's "noindex" all use it. */

/** Routes that must never be indexed or appear in the sitemap. */
export const PRIVATE_PATHS = [
  '/admin',
  '/account',
  '/checkout',
  '/cart',
  '/order-confirmation',
  '/bill',
  '/pay',
  '/my-custom-order',
  '/wishlist',
  '/search',
  '/track-order',
  '/returns',
  '/unsubscribe',
  '/maintenance',
  '/404',
  '/500',
];

/** @param {string} pathname */
export const isPrivatePath = (pathname) =>
  PRIVATE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
