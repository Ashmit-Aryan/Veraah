import { expect, test } from '@playwright/test';
import { addVelvetOxblood, open, PAGES, settled, signInFor } from './helpers';

/** What a person would trip over on this page. */
function faults() {
  const found: string[] = [];
  const shown = (el: Element) => el.getClientRects().length > 0;
  const { scrollWidth } = document.documentElement;
  if (scrollWidth > innerWidth + 1) found.push(`scrolls sideways: ${scrollWidth} px`);
  const fields = 'input:not([type=checkbox], [type=radio], [type=range]), select, textarea';
  for (const field of document.querySelectorAll(fields)) {
    // An iPhone zooms in on a smaller field, and stays zoomed in.
    if (shown(field) && parseFloat(getComputedStyle(field).fontSize) < 16)
      found.push(`text under 16 px in the field ${field.id}`);
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href*="#"]')) {
    const id = link.hash.slice(1);
    if (link.pathname === location.pathname && id && !document.getElementById(id))
      found.push(`a link to #${id}, which isn’t there`);
  }
  for (const image of document.querySelectorAll('img')) {
    if (shown(image) && image.complete && !image.naturalWidth)
      found.push(`no picture: ${image.src}`);
  }
  return found;
}

test('no page trips up a shopper with a full bag, or the owner', async ({ page }) => {
  test.setTimeout(180_000);
  const problems: string[] = [];
  let url = '';
  // For example React #418: the page was thrown away and drawn again while it woke up.
  page.on('pageerror', ({ message }) => problems.push(`${url} ${message}`));
  await addVelvetOxblood(page);
  for (url of ['/cart/', '/checkout/', ...PAGES]) {
    await signInFor(page, url);
    await open(page, url);
    await settled(page);
    problems.push(...(await page.evaluate(faults)).map((fault) => `${url} ${fault}`));
  }
  expect(problems).toEqual([]);
});
