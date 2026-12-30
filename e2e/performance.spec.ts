import { expect, test } from '@playwright/test';
import { addVelvetOxblood, open, ready } from './helpers';

// Pages with the most text above the fold, where a font swap would move things.
const PAGES = ['/', '/shop/', '/products/velvet-oxblood/', '/faq/', '/sizing-guide/', '/checkout/'];

test('nothing on the first screen moves when the web fonts arrive', async ({ browser }) => {
  test.skip(test.info().project.name !== 'mobile', 'measured at the phone size Lighthouse uses');
  test.setTimeout(90_000);
  // Where each block of the first screen sits with only the fallback font, and with the real one.
  const layout = async (url: string, fonts: boolean) => {
    const context = await browser.newContext({ viewport: { width: 412, height: 823 } });
    const page = await context.newPage();
    if (!fonts) await page.route(/\.woff2?$/, (route) => route.abort()); // .woff too: old CSS falls back to it
    await page.goto(url, { waitUntil: 'load' });
    await ready(page);
    await expect(page.locator('main .skeleton')).toHaveCount(0); // the page itself, both times
    await page.evaluate(() => document.fonts.ready);
    const tops = await page.evaluate(() =>
      [...document.querySelectorAll('main > *, main section > *, main h1, main nav')]
        .map((el) => Math.round(el.getBoundingClientRect().top))
        .filter((top) => top < 823),
    );
    await context.close();
    return tops;
  };
  for (const url of PAGES) {
    const fallback = await layout(url, false);
    const real = await layout(url, true);
    const moved = real.filter((top, i) => Math.abs(top - (fallback[i] ?? top)) > 4).length;
    expect(moved, `${url}: ${moved} blocks move when the font loads`).toBe(0);
  }
});

test('the first row of product images is fetched first; the rest wait until needed', async ({
  page,
}) => {
  await open(page, '/shop/');
  const images = page.locator('main ul li article img:first-of-type');
  await expect(images.nth(0)).toHaveAttribute('fetchpriority', 'high');
  await expect(images.nth(1)).toHaveAttribute('loading', 'eager');
  await expect(images.nth(2)).toHaveAttribute('loading', 'lazy');
});

test('the two main fonts are preloaded and nothing loads from another site', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (request) => hosts.add(new URL(request.url()).host));
  await open(page, '/');
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(2);
  expect([...hosts]).toEqual([new URL(page.url()).host]);
});

test('the hero is drawn in code, and the home artwork is ready-made small files the browser may keep', async ({
  page,
}) => {
  const answer = page.waitForResponse(/hero-hand/);
  await open(page, '/');
  const drawing = await answer;
  expect(drawing.headers()['cache-control']).toContain('immutable');
  expect(drawing.headers()['content-type']).toContain('image/svg+xml');
  expect(await drawing.text()).not.toMatch(/<image|data:image/); // shapes only, no photo inside
  const hero = page.locator('section[aria-labelledby="hero-title"]');
  await expect(hero.locator('img')).toHaveCount(1);
  await expect(hero.locator('img')).toHaveAttribute('fetchpriority', 'high');
  const card = page.getByAltText(/instruction card/);
  await expect(card).toHaveAttribute('src', /^\/_astro\/.*\.webp$/);
  await expect(card).toHaveAttribute('srcset', /\.webp 480w, .*\.webp \d+w$/);
});

test('the bar, the menu and the words lie on the hero, which fills the first screen', async ({
  page,
}) => {
  await open(page, '/');
  const hero = page.locator('section[aria-labelledby="hero-title"]');
  const box = (await hero.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.width).toBe(width);
  expect(box.y + box.height).toBeGreaterThanOrEqual(height - 4);
  // The first words are on the first screen, also on a phone.
  await expect(hero.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole('link', { name: 'Shop the set' })).toBeInViewport({ ratio: 1 });
  // On a phone the words lie on the arm, below the fingers and the name; on a computer they are beside it.
  const hand = (await hero.locator('img').boundingBox())!;
  const words = (await hero.locator('.hero-words').boundingBox())!;
  const name = (await hero.locator('.hero-name g').boundingBox())!;
  const title = (await hero.getByRole('heading', { level: 1 }).boundingBox())!;
  if (width < 1024) {
    expect(title.y).toBeLessThan(hand.y + hand.height);
    expect(name.y + name.height).toBeLessThanOrEqual(words.y);
    // The hand is in the middle of the screen, with as much room on its left as on its right.
    expect(Math.abs(hand.x + hand.width / 2 - width / 2)).toBeLessThan(width * 0.02);
  } else expect(title.x + title.width).toBeLessThanOrEqual(hand.x);
  // And the hand is in front of the wall, not behind it.
  const front = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x!, y!)?.closest('.hero-hand'),
    [hand.x + hand.width / 2, hand.y + hand.height / 3],
  );
  expect(front).toBe(true);
  // "NAILS" stands large around the hand: it starts above the fingers, clear of the menu, and ends on the arm.
  await expect(hero.locator('.hero-name')).toHaveCSS('fill', 'rgb(196, 166, 114)'); // #c4a672
  const menu = (await page.locator('.site-header').boundingBox())!;
  expect(name.width).toBeGreaterThan(hand.width * 0.6);
  expect(name.height).toBeGreaterThan(hand.width * 0.85);
  expect(name.y).toBeGreaterThan(menu.y + menu.height);
  expect(name.y).toBeLessThan(hand.y);
  expect(name.y + name.height).toBeLessThan(hand.y + hand.height);
  // The wall has one colour, and it starts at the very top.
  const wall = hero.locator('.hero-wall');
  await expect(wall).toHaveCSS('background-color', 'rgb(94, 5, 16)');
  expect((await wall.boundingBox())!.y).toBeLessThanOrEqual(0);
  const header = page.locator('.site-header');
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(header.getByRole('link', { name: /Veraah/ }).first()).toHaveCSS(
    'color',
    'rgb(246, 238, 226)',
  );
  // Over the sections below, the menu has its own bar again.
  await page.evaluate(() => scrollTo({ top: innerHeight, behavior: 'instant' }));
  await expect(header).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // Every other page keeps its bar.
  await open(page, '/about/');
  await expect(page.locator('.site-header')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('on a phone with a short screen the hand is smaller, and still in the middle', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 760 }); // a tall phone, less the bars of an in-app browser
  await open(page, '/');
  const hand = (await page.locator('.hero-hand img').boundingBox())!;
  expect(hand.width).toBeLessThan(380);
  expect(Math.abs(hand.x + hand.width / 2 - 412 / 2)).toBeLessThan(412 * 0.02);
});

test('the bag opens at once, with its pictures', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await addVelvetOxblood(page);
  await open(page, '/');
  await page.waitForLoadState('networkidle');
  // Measured inside the page, from the tap to the first frame that has the drawer on the screen.
  const measured = page.evaluate(
    () =>
      new Promise<{ ms: number; slide: number; pictures: boolean }>((resolve) => {
        document.addEventListener(
          'click',
          () => {
            const start = performance.now();
            const look = () => {
              const drawer = document.getElementById('cart-drawer');
              if (!drawer || drawer.getBoundingClientRect().left >= innerWidth) {
                requestAnimationFrame(look);
                return;
              }
              resolve({
                ms: performance.now() - start,
                slide: Number(drawer.getAnimations()[0]?.effect?.getTiming().duration ?? 0),
                pictures: [...drawer.querySelectorAll('img')].every((img) => img.naturalWidth > 0),
              });
            };
            requestAnimationFrame(look);
          },
          { capture: true, once: true },
        );
      }),
  );
  await page.getByRole('button', { name: /^Open shopping bag/ }).click();
  const { ms, slide, pictures } = await measured;
  expect(ms).toBeLessThan(500); // generous: test computers are busy
  expect(slide).toBeLessThanOrEqual(150);
  expect(pictures).toBe(true);
});

test('a tap on the bag before the page’s scripts have loaded still opens it', async ({ page }) => {
  let load = () => {};
  const tapped = new Promise<void>((resolve) => (load = resolve));
  await page.route(/\/_astro\/.*\.js/, async (route) => {
    await tapped;
    await route.continue();
  });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/', { waitUntil: 'commit' });
  await page.getByRole('button', { name: /^Open shopping bag/ }).click();
  load();
  await expect(page.getByRole('dialog', { name: 'Your bag' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('nothing on the first screen starts hidden, and lower sections show before you reach them', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 2000 }); // several sections
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const sections = await page.locator('.reveal').evaluateAll((all) =>
    all.map((el) => ({
      onScreen: el.getBoundingClientRect().top < innerHeight,
      shown: getComputedStyle(el).opacity === '1' && el.getAnimations().length === 0,
    })),
  );
  expect(sections.filter(({ onScreen }) => onScreen).length).toBeGreaterThan(0);
  expect(sections.filter(({ onScreen, shown }) => onScreen && !shown)).toEqual([]);

  // A section that is still a little below the screen has already begun to show, and quickly.
  const last = page.locator('.reveal').last();
  await expect(last).not.toHaveClass(/is-visible/);
  await last.evaluate((el) =>
    scrollTo({
      top: el.getBoundingClientRect().top + scrollY - innerHeight - 100,
      behavior: 'instant',
    }),
  );
  await expect(last).toHaveClass(/is-visible/);
  expect(await last.evaluate((el) => el.getBoundingClientRect().top - innerHeight)).toBeGreaterThan(
    0,
  );
  const length = await last.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
  expect(length).toBeLessThanOrEqual(0.18);
});

for (const path of ['/cart/', '/checkout/']) {
  test(`${path} shows the bag without waiting for the backend, and nothing jumps`, async ({
    page,
  }) => {
    await addVelvetOxblood(page);
    let answer = () => {};
    const asked = new Promise<void>((resolve) => (answer = resolve));
    await page.route('**/quote', async (route) => {
      await asked;
      await route.continue();
    });
    await page.addInitScript(() => {
      const shifts = { total: 0 };
      Object.assign(window, { shifts });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          shifts.total += (entry as PerformanceEntry & { value: number }).value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await open(page, path);
    const main = page.locator('main');
    // On a phone the checkout keeps its lines in a closed summary, so look for the total, with delivery.
    await expect(
      main
        .getByText(/₹1,[23]99/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    const answered = page.waitForResponse('**/quote');
    answer();
    await answered;
    await page.waitForTimeout(300); // time for a late jump to happen
    const total = await page.evaluate(
      () => (window as unknown as { shifts: { total: number } }).shifts.total,
    );
    expect(total).toBeLessThan(0.02);
  });
}
