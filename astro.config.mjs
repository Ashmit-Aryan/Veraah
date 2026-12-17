// @ts-check
import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// PUBLIC_* values come from the environment or a local .env file.
// Defaults: placeholder production domain and indexing disabled until launch.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}
const site = process.env.PUBLIC_SITE_URL || 'https://veraah.in';
const allowIndexing = process.env.PUBLIC_ALLOW_INDEXING === 'true';

/**
 * Routes that must never appear in the sitemap (private, transactional or utility).
 * Keep in sync with `PRIVATE_PATHS` in `src/lib/config.ts` (and `/robots.txt` endpoint).
 */
const PRIVATE_PATHS = [
  '/admin',
  '/account',
  '/checkout',
  '/cart',
  '/order-confirmation',
  '/wishlist',
  '/search',
  '/track-order',
  '/maintenance',
  '/styleguide',
  '/404',
];

/** @param {string} page Full URL emitted by Astro */
function isPrivatePage(page) {
  const { pathname } = new URL(page);
  return PRIVATE_PATHS.some(
    (path) => pathname === path || pathname === `${path}/` || pathname.startsWith(`${path}/`),
  );
}

// https://astro.build/config
export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  integrations: [
    react(),
    sitemap({
      // When indexing is disabled, keep the sitemap empty as well.
      filter: (page) => allowIndexing && !isPrivatePage(page),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },
});
