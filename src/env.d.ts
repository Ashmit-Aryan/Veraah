/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Canonical production site URL, e.g. https://veraah.in (optional; falls back to the placeholder). */
  readonly PUBLIC_SITE_URL?: string;
  /**
   * Set to `true` only when the site is ready to be indexed.
   * Defaults to `false`: every page emits noindex and robots.txt disallows everything.
   */
  readonly PUBLIC_ALLOW_INDEXING?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
