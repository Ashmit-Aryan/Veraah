import { test } from '@playwright/test';
import { addVelvetOxblood, open, PAGES, settled, signInFor } from './helpers';

/** What a person would trip over on this page, measured. */
const measure = () => {
  const out: string[] = [];
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0';
  };
  const name = (el: Element) =>
    `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
  const all = [...document.querySelectorAll('body *')].filter(visible);
  if (document.documentElement.scrollWidth > innerWidth + 1)
    out.push(`WIDE page ${document.documentElement.scrollWidth}`);
  for (const el of all) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (own && parseFloat(s.fontSize) < 12) out.push(`SMALLTEXT ${s.fontSize} ${name(el)}`);
    if (
      el.matches('input,select,textarea') &&
      !el.matches('[type=range],[type=checkbox],[type=radio]') &&
      parseFloat(s.fontSize) < 16
    )
      out.push(`ZOOMFIELD ${s.fontSize} ${el.id}`);
    if (
      el.matches('button,a[href],summary,select,input') &&
      !el.closest('p,dd,.sr-only') &&
      r.height < 40 &&
      s.display !== 'inline'
    )
      out.push(`LOWTARGET ${Math.round(r.width)}x${Math.round(r.height)} ${name(el)}`);
    if (own && s.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1)
      out.push(`CUT ${name(el)}`);
    if (own && el.matches('p,li') && r.width / parseFloat(s.fontSize) > 50)
      out.push(`LONGLINE ${Math.round(r.width)} ${name(el)}`);
    if (
      el.matches('img') &&
      (el as HTMLImageElement).complete &&
      !(el as HTMLImageElement).naturalWidth
    )
      out.push(`BROKENIMG ${(el as HTMLImageElement).src}`);
    if (el.matches('a[href*="#"]')) {
      const u = new URL((el as HTMLAnchorElement).href);
      if (
        u.pathname === location.pathname &&
        u.hash.length > 1 &&
        !document.getElementById(u.hash.slice(1))
      )
        out.push(`DEADHASH ${u.hash}`);
    }
  }
  const h1 = document.querySelectorAll('h1').length;
  if (h1 !== 1) out.push(`H1 ${h1}`);
  const main = document.querySelector('main');
  out.push(
    `HEIGHT ${Math.round(((main?.getBoundingClientRect().height ?? 0) / innerHeight) * 10) / 10} screens`,
  );
  const act = main && [...main.querySelectorAll('.btn-primary,.btn-on-dark')].find(visible);
  if (act)
    out.push(
      `FIRSTBUTTON at ${Math.round(((act.getBoundingClientRect().top + scrollY) / innerHeight) * 100)}% ${name(act)}`,
    );
  return [...new Set(out)];
};

test('measure', async ({ page }, { project }) => {
  test.setTimeout(400_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await addVelvetOxblood(page);
  for (const url of ['/cart/', '/checkout/', ...PAGES]) {
    await signInFor(page, url);
    await open(page, url);
    await page
      .waitForFunction(() => !document.querySelector('main .skeleton'), null, { timeout: 5000 })
      .catch(() => errors.push('still loading'));
    await settled(page);
    const found = await page.evaluate(measure);
    console.log(`@@ ${project.name} ${url} | ${[...found, ...errors.splice(0)].join(' | ')}`);
  }
});
