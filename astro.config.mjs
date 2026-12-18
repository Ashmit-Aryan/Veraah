// @ts-check
import { existsSync } from 'node:fs';
import { defineConfig, fontProviders } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { JS_FLAG_SCRIPT, REVEAL_SCRIPT, scriptHash } from './src/lib/inline-scripts.mjs';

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
  // Self-hosted fonts from the installed Fontsource files (no network at build or run time).
  // Astro also generates a fallback font sized to match each one, so text doesn't jump when the
  // real font arrives: before this, product-page breadcrumbs wrapped to two lines in the fallback
  // and the page moved up 44 px (CLS 0.2 on a phone).
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Cormorant Garamond',
      cssVariable: '--font-cormorant',
      fallbacks: ['Georgia', 'serif'],
      options: {
        variants: [
          {
            src: ['@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2'],
            weight: 500,
            style: 'normal',
          },
          {
            src: ['@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2'],
            weight: 500,
            style: 'italic',
          },
          {
            src: ['@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2'],
            weight: 600,
            style: 'normal',
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Jost',
      cssVariable: '--font-jost',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          {
            src: ['@fontsource/jost/files/jost-latin-400-normal.woff2'],
            weight: 400,
            style: 'normal',
          },
          {
            src: ['@fontsource/jost/files/jost-latin-500-normal.woff2'],
            weight: 500,
            style: 'normal',
          },
        ],
      },
    },
  ],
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
  // Content Security Policy as a <meta> tag on every page. Astro hashes the scripts and styles it
  // bundles; the two layout scripts are hashed from src/lib/inline-scripts.mjs. Everything else may only come from this site. `style` attributes (star ratings,
  // progress bars) are allowed because they cannot run code. frame-ancestors and HSTS can't be
  // set from a <meta> tag; they are in public/_headers.
  // No Markdown code blocks are used; Shiki's inline styles would clash with the CSP below.
  markdown: { syntaxHighlight: false },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        'upgrade-insecure-requests',
      ],
      scriptDirective: {
        hashes: [scriptHash(JS_FLAG_SCRIPT), scriptHash(REVEAL_SCRIPT)],
      },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
    },
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },
});
