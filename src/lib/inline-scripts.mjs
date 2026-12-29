// @ts-check
/**
 * The only scripts written straight into the page (not bundled by Astro). They live here so
 * BaseLayout prints exactly this text and astro.config.mjs puts exactly its hash in the Content
 * Security Policy. Edit them here, never in the layout.
 */
import { createHash } from 'node:crypto';

/**
 * A tap on a button whose script hasn't loaded yet (the bag, the menu, Add to bag) would be lost. This
 * remembers the last one and taps it again as soon as the button works.
 */
export const EARLY_TAP_SCRIPT = `(() => {
  let last = null;
  document.addEventListener('click', (event) => {
    const button = event.target.closest('astro-island[ssr] button[type="button"]');
    if (!button) return;
    last = button;
    button.closest('astro-island').addEventListener(
      'astro:hydrate',
      () => {
        if (last !== button) return;
        last = null;
        button.click();
      },
      { once: true },
    );
  });
})();`;

/**
 * Fades `.reveal` sections in as they scroll up. What is on the first screen is never hidden, and a
 * section starts a third of a screen early, so its text is there when the shopper is.
 */
export const REVEAL_SCRIPT = `(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;
  const items = [...document.querySelectorAll('.reveal')].filter(
    (item) => item.getBoundingClientRect().top >= window.innerHeight,
  );
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.replace('is-waiting', 'is-visible');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px 35% 0px' },
  );
  items.forEach((item) => {
    item.classList.add('is-waiting');
    observer.observe(item);
  });
})();`;

/** CSP hash of an inline script's exact text. */
export function scriptHash(/** @type {string} */ source) {
  return /** @type {`sha256-${string}`} */ (
    `sha256-${createHash('sha256').update(source).digest('base64')}`
  );
}
