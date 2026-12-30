// @ts-check
import { existsSync } from 'node:fs';
import { defineConfig, fontProviders } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { backendUrl } from './src/lib/backend-url.mjs';
import {
  ADMIN_MENU_SCRIPT,
  ADMIN_MORE_SCRIPT,
  HERO_HEADER_SCRIPT,
  EARLY_TAP_SCRIPT,
  PROGRESS_SCRIPT,
  REVEAL_SCRIPT,
  scriptHash,
} from './src/lib/inline-scripts.mjs';

// PUBLIC_* values come from the environment or a local .env file.
// Defaults: placeholder production domain and indexing disabled until launch.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}
const site = process.env.PUBLIC_SITE_URL || 'https://veraah.in';
if (process.env.PUBLIC_ALLOW_INDEXING === 'true' && !process.env.PUBLIC_API_URL) {
  throw new Error('A public shop needs its backend: set PUBLIC_API_URL (see .env.example).');
}
const backend = new URL(backendUrl(process.env.PUBLIC_API_URL));

// https://astro.build/config
export default defineConfig({
  site,
  // Pages are made when they are asked for, so they always show what the backend has now.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  redirects: { '/guide': '/guide/apply-and-remove/' },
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
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
  },
  // Content Security Policy, sent as a header with every page. Astro hashes the scripts and styles it
  // bundles; the layouts’ own scripts are hashed from src/lib/inline-scripts.mjs. Everything else may
  // only come from this site (photos also from Google Drive: src/lib/drive-photo.ts), and the browser
  // may only call this site and the backend. `style` attributes (star ratings, progress bars) are
  // allowed because they cannot run code. The other security headers, and frame-ancestors, are in
  // src/middleware.ts.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob: https://lh3.googleusercontent.com",
        "font-src 'self'",
        `connect-src 'self' ${backend.origin}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        // Not with a backend on this computer: some browsers would call it over https.
        ...(backend.protocol === 'https:'
          ? /** @type {const} */ (['upgrade-insecure-requests'])
          : []),
      ],
      scriptDirective: {
        hashes: [
          EARLY_TAP_SCRIPT,
          PROGRESS_SCRIPT,
          REVEAL_SCRIPT,
          ADMIN_MENU_SCRIPT,
          ADMIN_MORE_SCRIPT,
          HERO_HEADER_SCRIPT,
        ].map(scriptHash),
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
    defaultStrategy: 'hover', // every page is made on request, so only fetch likely ones,
  },
});
