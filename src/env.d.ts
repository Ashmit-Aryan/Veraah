/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Canonical production site URL, e.g. https://veraah.in (optional; falls back to the placeholder). */
  readonly PUBLIC_SITE_URL?: string;
  /**
   * Set to `true` only when the site is ready to be indexed.
   * Defaults to `false`: every page emits noindex and robots.txt disallows everything.
   */
  readonly PUBLIC_ALLOW_INDEXING?: string;
  /** Where the backend is, e.g. https://api.veraah.in. Left out: http://localhost:4500. */
  readonly PUBLIC_API_URL?: string;
}

declare namespace App {
  interface Locals {
    /** Put here by src/middleware.ts for every page. */
    settings: import('@/lib/schemas').ShopSettings;
  }
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
