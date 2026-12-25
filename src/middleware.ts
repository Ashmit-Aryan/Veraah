/** Runs for every page: loads the shop's settings and adds the security and cache headers. */
import { defineMiddleware } from 'astro:middleware';
import { getSettings } from '@/lib/api/settings';
import { isPrivatePath } from '@/lib/private-paths.mjs';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // Other sites aren't told where a visitor came from. Google Drive refuses many photos otherwise.
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  // HTTPS only for a year. Add `; preload` once the final domain is confirmed and always HTTPS.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

export const onRequest = defineMiddleware(async ({ locals, url, isPrerendered }, next) => {
  // Loaded before anything is sent, so an unreachable backend gives the error page, not half a page.
  // Uploaded photos need none, and a page can have many.
  if (!isPrerendered && !/^\/photos\/[^/]+\.webp$/.test(url.pathname))
    locals.settings = await getSettings();
  const response = await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  // Added to the policy Astro made. Not in astro.config.mjs: pages made at build time carry the
  // policy in a <meta> tag, where browsers don't accept this rule.
  const policy = response.headers.get('Content-Security-Policy');
  response.headers.set(
    'Content-Security-Policy',
    [policy, "frame-ancestors 'none'"].filter(Boolean).join('; '),
  );
  if (!response.headers.has('Cache-Control')) {
    // A cache in front of the shop may keep a public page for half a minute, so a sold-out set or a
    // new price shows within that time. Private pages and errors are never kept.
    const keep = response.status === 200 && !isPrivatePath(url.pathname);
    response.headers.set(
      'Cache-Control',
      keep ? 'public, max-age=0, s-maxage=30' : 'private, no-store',
    );
  }
  return response;
});
