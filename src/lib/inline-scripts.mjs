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

/**
 * The admin's side menu. Every admin page is a full load, so this puts the menu back where it was
 * before the first paint (it runs at the end of the sidebar), and moves it only as far as needed to
 * show the section you are in. Storage can be blocked: the menu then just shows that section.
 */
export const ADMIN_MENU_SCRIPT = `(() => {
  const nav = document.currentScript.parentElement.querySelector('nav');
  const key = 'veraah.admin-menu';
  const place = () => {
    if (!nav.clientHeight) return; // hidden on a phone
    try {
      nav.scrollTop = Number(sessionStorage.getItem(key)) || 0;
    } catch {}
    const link = nav.querySelector('[aria-current="page"]');
    if (!link) return;
    const box = nav.getBoundingClientRect();
    const at = link.getBoundingClientRect();
    // Rounded up: the browser drops part pixels, which would leave the link cut by a sliver.
    if (at.top < box.top) nav.scrollTop -= Math.ceil(box.top - at.top);
    else if (at.bottom > box.bottom) nav.scrollTop += Math.ceil(at.bottom - box.bottom);
  };
  const save = () => {
    if (!nav.clientHeight) return;
    try {
      sessionStorage.setItem(key, nav.scrollTop);
    } catch {}
  };
  place();
  nav.addEventListener('scroll', save, { passive: true });
  addEventListener('pagehide', save);
  // Back can bring the old page back as it was: the menu may have moved since.
  addEventListener('pageshow', (event) => event.persisted && place());
})();`;

/** The phone's "More" list: closes on a tap outside, on Escape and on leaving the page. */
export const ADMIN_MORE_SCRIPT = `(() => {
  const more = document.currentScript.previousElementSibling.querySelector('details');
  const close = () => (more.open = false);
  document.addEventListener('pointerdown', (event) => more.contains(event.target) || close());
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !more.open) return;
    close();
    more.querySelector('summary').focus();
  });
  more.addEventListener('toggle', () => {
    if (more.open) more.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  });
  addEventListener('pagehide', close);
})();`;

/** CSP hash of an inline script's exact text. */
export function scriptHash(/** @type {string} */ source) {
  return /** @type {`sha256-${string}`} */ (
    `sha256-${createHash('sha256').update(source).digest('base64')}`
  );
}
