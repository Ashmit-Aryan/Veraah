// @ts-check
/**
 * The only scripts written straight into the page (not bundled by Astro). They live here so
 * BaseLayout prints exactly this text and astro.config.mjs puts exactly its hash in the Content
 * Security Policy. Edit them here, never in the layout.
 */
import { createHash } from 'node:crypto';

/** Runs before first paint so scroll-reveal content is only hidden when JS can reveal it. */
export const JS_FLAG_SCRIPT = "document.documentElement.classList.add('js');";

/** Reveals `.reveal` elements as they scroll into view (all at once with reduced motion). */
export const REVEAL_SCRIPT = `(() => {
  const items = document.querySelectorAll('.reveal');
  if (!items.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  items.forEach((item) => observer.observe(item));
})();`;

/** CSP hash of an inline script's exact text. */
export function scriptHash(/** @type {string} */ source) {
  return /** @type {`sha256-${string}`} */ (
    `sha256-${createHash('sha256').update(source).digest('base64')}`
  );
}
