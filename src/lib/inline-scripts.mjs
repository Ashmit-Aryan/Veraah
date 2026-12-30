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
 * The bar at the top of the page (`#page-progress`): it shows the moment a link is tapped, until the
 * next page is there. Browsers with the Navigation API tell of every way to leave the page; for the
 * others this looks at the links.
 */
export const PROGRESS_SCRIPT = `(() => {
  const bar = document.getElementById('page-progress');
  let timer;
  const hide = () => {
    clearTimeout(timer);
    bar.hidden = true;
  };
  const show = () => {
    clearTimeout(timer);
    timer = setTimeout(hide, 20000); // the visitor stopped it, or no answer came
    bar.hidden = false;
    // Asked whether to leave without saving, and stayed.
    addEventListener(
      'beforeunload',
      (event) => setTimeout(() => event.defaultPrevented && hide()),
      { once: true },
    );
  };
  if ('navigation' in window) {
    navigation.addEventListener('navigate', ({ destination, downloadRequest }) => {
      const here = destination.url.startsWith(location.origin + '/');
      if (here && !destination.sameDocument && downloadRequest === null) show();
    });
  } else {
    addEventListener('click', (event) => {
      const link = event.target.closest?.('a[href]');
      if (!link || event.defaultPrevented || event.button) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.target || link.hasAttribute('download') || link.origin !== location.origin) return;
      const samePage = link.pathname + link.search === location.pathname + location.search;
      if (!samePage || !link.hash) show();
    });
  }
  addEventListener('keydown', (event) => event.key === 'Escape' && hide());
  // Back can bring this page back as it was left.
  addEventListener('pageshow', (event) => event.persisted && hide());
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

/**
 * The home page's menu lies on the hero's wall. Once it is stuck to the top of the window, over the
 * sections below, it gets its own bar back.
 */
export const HERO_HEADER_SCRIPT = `(() => {
  const header = document.currentScript.previousElementSibling;
  const look = () =>
    header.toggleAttribute('data-stuck', scrollY > 0 && header.getBoundingClientRect().top <= 0);
  look();
  addEventListener('scroll', look, { passive: true });
})();`;

/** CSP hash of an inline script's exact text. */
export function scriptHash(/** @type {string} */ source) {
  return /** @type {`sha256-${string}`} */ (
    `sha256-${createHash('sha256').update(source).digest('base64')}`
  );
}
