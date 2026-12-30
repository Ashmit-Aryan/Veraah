import AxeBuilder from '@axe-core/playwright';
/**
 * What the admin saves reaches the shop. These tests change records every test shares, so they run
 * last and one at a time (the `admin-changes` project in playwright.config.ts). `page` is the admin;
 * the shop is read by a visitor of its own, who shares no cookies or storage with the admin.
 */
import { expect, test as base, type Page } from '@playwright/test';
import { ADMIN, BACKEND } from '../playwright.config';
import {
  addVelvetOxblood,
  buyOneSet,
  emailsTo,
  fillAddress,
  newEmail,
  open,
  placeOrder,
  ready,
  signInAdmin,
} from './helpers';

const test = base.extend<{ visitor: Page }>({
  page: async ({ page }, use) => {
    await signInAdmin(page);
    await use(page);
  },
  visitor: async ({ browser, baseURL }, use) => {
    const context = await browser.newContext({ baseURL });
    await use(await context.newPage());
    await context.close();
  },
});
const stockOf = async (page: Page, slug: string, id: string) => {
  const answer = await page.request.get(`${BACKEND}/products/${slug}`);
  const { variants }: { variants: { id: string; stock: number }[] } = await answer.json();
  return variants.find((v) => v.id === id)!.stock;
};
const SIZE_S = 'set-velvet-oxblood:almond:medium:S';
/** The message at the foot of the page. */
const says = (page: Page, text: string | RegExp) =>
  expect(page.locator('[aria-live="polite"]').filter({ hasText: text })).toBeVisible();

test('a review waits for the admin, shows once published with its reply, and hides again', async ({
  page,
  visitor,
}) => {
  const words = 'The gloss still looks wet after nine days of typing.';
  await open(visitor, '/reviews/');
  await visitor.locator('#write').scrollIntoViewIfNeeded();
  await visitor.waitForFunction(() => !document.querySelector('#write astro-island[ssr]'));
  await visitor.getByLabel('Set').selectOption({ label: 'Lavender Mist' });
  await visitor.getByLabel('Rating').selectOption('5');
  await visitor.getByLabel('Name').fill('Meera Joshi');
  await visitor.getByLabel('City').fill('Pune');
  await visitor.getByLabel('Your review').fill(words);
  await visitor.getByRole('button', { name: 'Send review' }).click();
  await expect(visitor.getByRole('status')).toContainText('once we have read it');
  await open(visitor, '/products/lavender-mist/');
  await expect(visitor.getByText(words)).toHaveCount(0);

  await open(page, '/admin/reviews/');
  await expect(page.getByRole('button', { name: /^Waiting/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const card = page.getByRole('article').filter({ hasText: words });
  await card.getByLabel(/Reply from Veraah/).fill('Thank you, Meera!');
  await card.getByRole('button', { name: 'Publish' }).click();
  await says(page, 'Published Meera Joshi');
  await expect(card).toHaveCount(0); // no longer waiting

  await visitor.reload();
  const review = visitor.getByRole('article').filter({ hasText: words });
  await expect(review).toContainText('Meera Joshi');
  await expect(review).toContainText('Thank you, Meera!');

  await page.getByRole('button', { name: /^Published/ }).click();
  await card.getByRole('button', { name: 'Hide' }).click();
  await says(page, 'Hid Meera Joshi');
  await visitor.reload();
  await expect(visitor.getByText(words)).toHaveCount(0);

  await page.getByRole('button', { name: /^Hidden/ }).click();
  await card.getByRole('button', { name: /^Delete/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await says(page, 'review deleted');
  await expect(card).toHaveCount(0);
});

test('a product’s name and price change in the shop and in search results, not its address', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Champagne Silk/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Champagne Satin');
  await page.getByLabel('Base price (₹)').fill('1777');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Champagne Satin');

  await open(visitor, '/products/champagne-silk/');
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Champagne Satin');
  await expect(visitor.getByText('₹1,777').first()).toBeVisible();
  await expect(visitor).toHaveTitle('Champagne Satin almond press-on nails — Veraah');
  await expect(visitor.locator('meta[name="description"]')).toHaveAttribute('content', /₹1,777/);
  await expect(page.getByRole('link', { name: /products\/champagne-silk/ })).toBeVisible();

  await page
    .getByRole('group', { name: 'In the shop' })
    .getByRole('button', { name: 'Draft' })
    .click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(async () => (await visitor.reload())!.status()).toBe(404);
});

test('an address from before: old links, saved sets and the lookbook lead to today’s', async ({
  page,
  visitor,
}) => {
  await visitor.addInitScript(() => {
    if (!localStorage.getItem('veraah:wishlist:v1'))
      localStorage.setItem('veraah:wishlist:v1', '["rose-wax-classic"]');
  });
  await open(visitor, '/products/rose-wax-classic/?from=instagram');
  await expect(visitor).toHaveURL('/products/rose-wax-french/?from=instagram');
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Rose Wax French');

  const looks: { productSlug: string }[] = await (
    await page.request.get(`${BACKEND}/admin/lookbook`)
  ).json();
  const old = looks.map((look) =>
    look.productSlug === 'rose-wax-french' ? { ...look, productSlug: 'rose-wax-classic' } : look,
  );
  expect((await page.request.put(`${BACKEND}/admin/lookbook`, { data: old })).ok()).toBe(true);
  await open(visitor, '/lookbook/');
  await expect(visitor.locator('main a[href="/products/rose-wax-french/"]')).toHaveCount(1);

  await open(visitor, '/wishlist/');
  await expect(visitor.getByText('1 saved item')).toBeVisible();
  await visitor.getByRole('button', { name: 'Remove Rose Wax French from wishlist' }).click();
  await expect(visitor.getByText('Nothing saved yet')).toBeVisible();
  await page.request.put(`${BACKEND}/admin/lookbook`, { data: looks });
});

test('a new set starts as a draft that can’t go on sale without a photo', async ({ page }) => {
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: 'New set' }).click();
  await page.getByRole('button', { name: 'Coffin' }).click(); // 2 shapes → 1
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { name: 'Variants (10)' })).toBeVisible();
  await page.getByLabel('Description', { exact: true }).fill('A new set for spring evenings.');
  await page
    .getByRole('group', { name: 'In the shop' })
    .getByRole('button', { name: 'Published' })
    .click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-photo-error')).toHaveText(
    'Add a photo before putting it on sale',
  );
});

test('a new tool is made, put on sale and shown in the shop', async ({ page, visitor }) => {
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: 'New tool' }).click();
  await expect(page.getByRole('heading', { name: 'Untitled tool' })).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Nail File');
  await page.getByLabel('Description', { exact: true }).fill('A fine file for the edges.');
  await page.getByLabel('Google Drive link').fill('/images/products/cuticle-pusher.svg');
  await page.getByRole('button', { name: 'Add this link' }).click();
  await page.getByLabel('What the photo shows').fill('A nail file');
  await page
    .getByRole('group', { name: 'In the shop' })
    .getByRole('button', { name: 'Published' })
    .click();
  const box = page.getByLabel('What’s in the box');
  await box.fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#product-inTheBox-error')).toHaveText('Write what the customer gets');
  await box.fill('Two nail files.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Nail File');
  await expect(page.getByRole('link', { name: /products\/nail-file\// })).toBeVisible();

  await open(visitor, '/shop/?category=tools');
  await visitor.getByRole('link', { name: 'Nail File' }).first().click();
  await expect(visitor).toHaveURL(/\/products\/nail-file\/$/);
  await visitor.getByText("What's in the box").click();
  await expect(visitor.getByText('Two nail files.')).toBeVisible();

  // Put on sale last, so it leads the home page's hot drops.
  await open(visitor, '/');
  const drops = visitor.getByRole('region', { name: 'Hot drops' });
  await expect(drops.getByRole('heading', { level: 3 }).first()).toHaveText('Nail File');
  await expect(drops.getByRole('article')).toHaveCount(3);
  await drops.getByRole('link', { name: /See the whole shop/ }).click();
  await expect(visitor).toHaveURL(/\/shop\/$/);
  await deleteIt(page, 'Nail File');
});

test('a pasted Google Drive link becomes the product’s photo in the shop', async ({
  page,
  visitor,
}) => {
  const id = '19Fx6pTBdS-ZkoucTCId2QZ0zVgmvOCom';
  const picture = `https://lh3.googleusercontent.com/d/${id}=w1000`;
  // Google is not called: this one answers with a picture, any other file "isn't shared".
  for (const browser of [page, visitor]) {
    await browser.route('https://lh3.googleusercontent.com/**', (route) =>
      route.request().url() === picture
        ? route.fulfill({ path: 'public/favicon-32x32.png' })
        : route.fulfill({ status: 403 }),
    );
  }
  await open(page, '/admin/products/?product=tool-cuticle-pusher');
  const photo = page.getByLabel('Google Drive link');
  const add = page.getByRole('button', { name: 'Add this link' });
  await photo.fill(`https://drive.google.com/file/d/${id.replace('Com', 'Not')}/view`);
  await add.click();
  await expect(page.getByRole('alert')).toContainText('This photo doesn’t open');
  await page.getByRole('button', { name: 'Remove photo 2' }).click();
  await page.getByRole('button', { name: 'Remove photo 1' }).click();

  await photo.fill(`https://drive.google.com/file/d/${id}/view?usp=sharing`);
  await add.click();
  await expect(page.getByRole('img', { name: 'Preview' })).toHaveJSProperty('naturalWidth', 32);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Cuticle Pusher');

  await open(visitor, '/products/cuticle-pusher/');
  const shown = visitor.locator(`main img[src="${picture}"]`).first();
  await expect(shown).toHaveJSProperty('naturalWidth', 32); // the page is allowed to load it
});

test('an uploaded photo is made smaller and shows in the shop', async ({ page, visitor }) => {
  await open(page, '/admin/products/?product=tool-brush-on-glue');
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  const file = page.getByLabel('Upload photos');
  await file.setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no') });
  await expect(page.getByRole('alert')).toContainText('can’t open that file');

  await file.setInputFiles('src/assets/brand/swan-painting.png');
  await says(page, 'Photo uploaded');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('img', { name: 'Preview' })).toHaveAttribute(
    'src',
    /^\/photos\/[0-9a-f]{32}\.webp$/,
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Brush-On');

  await open(visitor, '/products/brush-on-glue/');
  const shown = visitor.locator('main img[src^="/photos/"]').first();
  await expect
    .poll(() =>
      shown.evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight)),
    )
    .toBe(1200);
  const answer = await visitor.request.get((await shown.getAttribute('src'))!);
  expect(answer.headers()).toMatchObject({
    'content-type': 'image/webp',
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff',
  });
  for (const wrong of ['/photos/nope.webp', '/photos/nope.jpg', '/photos/nope/', '/photos/']) {
    expect((await visitor.request.get(wrong)).status(), wrong).toBe(404);
  }
});

test('several photos at once: in the shop the first leads, the others are a tap or a swipe away', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/products/?product=tool-cuticle-pusher');
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await page
    .getByLabel('Upload photos')
    .setInputFiles([
      'public/icon-512.png',
      'src/assets/brand/swan-painting.png',
      'public/favicon-32x32.png',
    ]);
  const third = page.getByRole('group', { name: 'Photo 3' });
  await third.getByLabel('What the photo shows').fill('The tip, close up');
  await page.getByRole('button', { name: 'Move photo 3 earlier' }).click();
  await page.getByRole('button', { name: 'Move photo 2 earlier' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Cuticle Pusher');

  await open(visitor, '/products/cuticle-pusher/');
  const photos = visitor.getByRole('group', { name: 'Photos' });
  await expect(photos.getByRole('img', { name: 'The tip, close up' })).toBeInViewport();
  const large = photos.getByRole('list', { name: 'Swipe for more photos' });
  const small = (n: number) => photos.getByRole('button', { name: `Show photo ${n} of 3` });
  await expect(small(1)).toHaveAttribute('aria-current', 'true');
  await small(3).click();
  await expect(small(3)).toHaveAttribute('aria-current', 'true');
  await expect(large.getByRole('listitem').nth(2)).toBeInViewport({ ratio: 0.5 });
  await large.evaluate((list) => list.scrollTo({ left: list.clientWidth })); // as a swipe does
  await expect(small(2)).toHaveAttribute('aria-current', 'true');
  expect(await new AxeBuilder({ page: visitor }).analyze()).toMatchObject({ violations: [] });
  const wide = await visitor.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wide).toBe(0);
});

test('journal: write a post with the buttons and a photo, publish it, then hide it', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/journal/');
  await page.getByRole('button', { name: 'New post' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Hello from Noida');
  const text = page.getByRole('textbox', { name: 'Text', exact: true });
  await text.fill('Shape\nPaint');
  await text.selectText();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(text).toHaveValue('- Shape\n- Paint\n\n');
  await text.fill('First words.');
  await page.getByRole('button', { name: 'Heading' }).click();
  await page.keyboard.type('Why I paint'); // the example is selected, so typing replaces it
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  const photo = page.getByRole('group', { name: 'A photo in the text' });
  await photo.getByLabel('Upload a photo').setInputFiles('public/icon-512.png');
  await says(page, 'Photo uploaded');
  await photo.getByLabel('What the photo shows').fill('My [first] brush');
  await photo.getByRole('button', { name: 'Put it in the text' }).click();
  const preview = page.getByRole('region', { name: 'How it will look' });
  await expect(preview.getByRole('heading', { name: 'Why I paint' })).toBeVisible();
  await expect(preview.getByRole('img')).toHaveJSProperty('naturalWidth', 512);
  // The sign-in ends after 12 hours. What was typed is still there after signing in again.
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Save post' }).click();
  await page.getByLabel('Email', { exact: true }).fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(preview.getByRole('heading', { name: 'Why I paint' })).toBeVisible();
  await page.getByRole('button', { name: 'Save post' }).click();
  await says(page, 'Draft saved');
  expect((await visitor.request.get('/journal/hello-from-noida/')).status()).toBe(404);

  await page.getByRole('button', { name: 'Published' }).click();
  await page.getByRole('button', { name: 'Save post' }).click();
  await expect(page.locator('#post-cover-error')).toHaveText(
    'Add a cover photo before you publish',
  );
  const cover = page.getByRole('group', { name: 'Cover photo' });
  await cover.getByLabel('Google Drive link').fill('/images/products/velvet-oxblood.svg');
  await cover.getByLabel('What the cover shows').fill('Dark red nails');
  await page.getByLabel('Velvet Oxblood').check();
  const { violations } = await new AxeBuilder({ page }).include('#post-editor').analyze();
  expect(violations).toEqual([]);
  await page.getByRole('button', { name: 'Save post' }).click();
  await says(page, 'It is in the shop');

  await open(visitor, '/journal/');
  await visitor.getByRole('link', { name: 'Hello from Noida' }).click();
  await expect(visitor.getByRole('heading', { name: 'Why I paint' })).toBeVisible();
  await expect(visitor.getByRole('img', { name: 'My first brush' })).toBeVisible();
  await expect(visitor.locator('section[aria-labelledby="shop-title"] h3')).toHaveText([
    'Velvet Oxblood',
  ]);

  await page.getByRole('button', { name: 'Back to all posts' }).click();
  await page.getByRole('button', { name: 'Edit Hello from Noida' }).click();
  await page.getByRole('button', { name: 'Draft', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Close without saving' })).toBeVisible();
  await page.getByRole('button', { name: 'Save post' }).click();
  await says(page, 'Draft saved');
  expect((await visitor.reload())!.status()).toBe(404);
});

test('size guide: the numbers of one kind of tip reach the shop', async ({ page, visitor }) => {
  const before = await (await page.request.get(`${BACKEND}/size-charts`)).json();
  await open(page, '/admin/sizes/');
  await page.getByRole('button', { name: 'Coffin, medium' }).click();
  const width = page.getByLabel('Size 3', { exact: true });
  await width.fill('16'); // as wide as size 2
  await page.getByRole('button', { name: 'Almond, long' }).click();
  await page.getByRole('button', { name: 'Save size guide' }).click();
  // Its chart opens, though another one was being looked at.
  await expect(page.locator('#width-3-error')).toHaveText('Must be narrower than size 2');
  await expect(width).toBeFocused();
  await width.fill('15.4');
  await page.getByLabel('Pinky, set M').selectOption('9');
  const { violations } = await new AxeBuilder({ page }).include('main').analyze();
  expect(violations).toEqual([]);
  await page.getByRole('button', { name: 'Save size guide' }).click();
  await says(page, 'Saved the size guide');

  await open(visitor, '/sizing-guide/?shape=coffin&length=medium');
  await expect(visitor.getByRole('row', { name: /^3 / })).toContainText('15.4 mm');
  await expect(visitor.getByRole('row', { name: /^M / })).toHaveText(/9 mm\s*$/);
  await visitor.getByRole('button', { name: 'Long', exact: true }).click();
  await expect(visitor.getByRole('row', { name: /^3 / })).toContainText('15 mm');
  await page.request.put(`${BACKEND}/admin/size-charts`, { data: before });
});

test('lookbook and Instagram: add, move and remove photos', async ({ page, visitor }) => {
  await open(page, '/admin/lookbook/');
  const looks = page.getByRole('form', { name: 'Lookbook' });
  await looks.getByRole('button', { name: 'Add a photo' }).click();
  await looks.getByRole('button', { name: 'Save Lookbook' }).click();
  const added = looks.getByRole('group', { name: 'Photo 4' });
  await expect(added.getByText('Enter a title')).toBeVisible();
  await added.getByLabel('Google Drive link').fill('/images/products/lavender-mist.svg');
  await added.getByLabel(/^Title/).fill('Sunday brunch');
  await added.getByLabel('The set in the photo').selectOption('Lavender Mist');
  await added.getByRole('button', { name: 'Move photo 4 up' }).click();
  await looks.getByRole('button', { name: 'Remove photo 1' }).click();
  const { violations } = await new AxeBuilder({ page }).include('main').analyze();
  expect(violations).toEqual([]);
  await looks.getByRole('button', { name: 'Save Lookbook' }).click();
  await says(page, 'Saved Lookbook');
  await open(visitor, '/lookbook/');
  await expect(visitor.locator('main li h2')).toHaveText([
    'Morning pheras',
    'Sunday brunch',
    'First day back',
  ]);

  const tiles = page.getByRole('form', { name: 'Instagram on Home' });
  for (let left = 2; left > 0; left -= 1) {
    await tiles.getByRole('button', { name: 'Remove photo 1' }).click();
  }
  await tiles.getByRole('button', { name: 'Save Instagram' }).click();
  await says(page, 'Saved Instagram');
  await open(visitor, '/');
  await expect(visitor.locator('#instagram-title')).toHaveCount(0); // no empty part on Home
});

test('Instagram: once connected, a link alone puts the photo on Home', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/lookbook/');
  const tiles = page.getByRole('form', { name: 'Instagram on Home' });
  await tiles.getByRole('button', { name: 'Add a photo' }).click();
  const link = tiles.getByLabel('Link of the Instagram post').last();
  await link.fill('https://www.instagram.com/p/ALBUM1/');
  await tiles.getByRole('button', { name: 'Save Instagram' }).click();
  await expect(tiles.getByText(/connect Instagram below/)).toBeVisible();

  const account = page.getByRole('region', { name: 'Your Instagram account' });
  await account.getByRole('button', { name: 'Connect' }).click();
  await expect(account.getByText(/Paste the whole access key/)).toBeVisible();
  await account.getByLabel('Access key').fill('pretend-instagram-access-key-1234567890');
  await account.getByRole('button', { name: 'Connect' }).click();
  await expect(account.getByRole('status')).toContainText('Connected: @veraahh');

  await tiles.getByRole('button', { name: 'Save Instagram' }).click();
  await says(page, 'Saved Instagram');
  await expect(tiles.getByRole('img', { name: 'Preview' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('main').analyze();
  expect(violations).toEqual([]);

  await open(visitor, '/');
  const posted = visitor.locator('section[aria-labelledby="instagram-title"] li a');
  await expect(posted).toHaveAttribute('href', 'https://www.instagram.com/p/ALBUM1/');
  await expect(posted.locator('img')).toHaveAttribute('src', /^\/photos\/[0-9a-f]{32}\.webp$/);
  await posted.scrollIntoViewIfNeeded(); // it loads only once it is near
  await expect(posted.locator('img')).not.toHaveJSProperty('naturalWidth', 0);

  await account.getByRole('button', { name: 'Disconnect' }).click();
  await expect(account.getByRole('status')).toContainText('not connected');
  await tiles
    .getByRole('button', { name: /^Remove photo/ })
    .last()
    .click();
  await tiles.getByRole('button', { name: 'Save Instagram' }).click();
});

test('stock: many counts are saved with one button, and one a sale changed is not overwritten', async ({
  page,
  visitor,
}) => {
  const [first, second] = ['VRH-AT-ASCUSTOM', 'VRH-CP-ASCUSTOM'];
  await open(page, '/admin/inventory/');
  const search = page.getByLabel('Search by product or SKU');
  const count = (sku: string) => page.getByLabel(`Stock of ${sku}`);
  const saveAll = page.getByRole('button', { name: 'Save all changes' });
  const bar = page.getByRole('group', { name: 'Unsaved changes' });
  await expect(saveAll).toBeDisabled();
  await search.fill(first);
  const before = Number(await count(first).inputValue());
  await page.getByRole('button', { name: `One more ${first}` }).click();
  await search.fill(second); // the first row is hidden now, but not forgotten
  await count(second).fill('7');
  await expect(bar).toContainText('2 changes not saved yet');
  await count(second).press('Enter'); // the same as the button
  await says(page, 'Saved 2 changes');
  await expect(page.getByText(new RegExp(`${first}: ${before} → ${before + 1}`))).toBeVisible();
  await expect(page.getByText(new RegExp(`${second}: \\d+ → 7`))).toBeVisible();
  await expect(saveAll).toBeDisabled();

  await count(second).fill('many');
  await saveAll.click();
  await expect(bar.getByRole('alert')).toContainText(`${second}: enter a whole number`);
  // Someone else changes the first one after this page was loaded.
  const id = 'tool-adhesive-tabs-24:almond:short:Custom';
  const other = await page.request.post(`${BACKEND}/admin/stock/${encodeURIComponent(id)}`, {
    data: { stock: 3 },
  });
  expect(other.ok()).toBe(true);
  await count(second).fill('8');
  await search.fill(first);
  await count(first).fill('0');
  await saveAll.click();
  await expect(bar.getByRole('alert')).toHaveText(
    `${first}: The count is now 3. Check it and save again.`,
  );
  await expect(bar).toContainText('1 change not saved yet');
  await expect(page.getByText(new RegExp(`${second}: 7 → 8`))).toBeVisible();
  await saveAll.click();
  await expect(page.getByText(new RegExp(`${first}: 3 → 0`))).toBeVisible();
  await expect(page.getByRole('button', { name: `One fewer ${first}` })).toBeDisabled();
  await count(first).fill('5');
  await page.getByRole('button', { name: 'Undo all' }).click();
  await expect(count(first)).toHaveValue('0');

  await open(visitor, '/products/adhesive-tabs-24/');
  await expect(visitor.getByText(`SKU ${first} · Sold out`)).toBeVisible();
  await count(first).fill('12');
  await saveAll.click();
  await says(page, 'Saved 1 change');
});

test('a set the team marks as sold out can’t be bought, until they put it back', async ({
  page,
  visitor,
}) => {
  const add = visitor.getByRole('button', { name: /^add to bag\b.*swan lake pearl$/i });
  const choose = async (name: string) => {
    await page
      .getByRole('group', { name: 'In the shop' })
      .getByRole('button', { name, exact: true })
      .click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await says(page, 'Saved Swan Lake Pearl');
    await open(visitor, '/products/swan-lake-pearl/');
  };
  await open(page, '/admin/products/?product=set-swan-lake-pearl');
  await choose('Sold out');
  await expect(visitor.getByRole('main')).toContainText('Sold out');
  await expect(add).toHaveCount(0);
  await page.reload();
  await choose('Published');
  await expect(add.first()).toBeVisible();
});

test('an order bought in the shop arrives, and its tracking reaches the shopper', async ({
  page,
  visitor,
}) => {
  const email = newEmail();
  const number = await buyOneSet(visitor, email);
  await open(page, '/admin/orders/');
  await page.getByRole('button', { name: new RegExp(number) }).click();
  await expect(page.locator('#order-detail')).toContainText('1 × Velvet Oxblood');
  await expect(page.locator('#order-detail')).toContainText('14B Pali Hill Residences');
  await page.locator('#order-awb').fill('5550 1234 0001');
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await says(page, `${number} marked as shipped`);

  await open(visitor, `/track-order/?order=${number}`);
  await visitor.getByLabel('Email').fill(email);
  await visitor.getByRole('button', { name: 'Track order' }).click();
  await expect(visitor.locator('#track-result')).toContainText('5550 1234 0001');
  const emails = await emailsTo(visitor.request, email);
  expect(emails.some((e) => e.body.includes('5550 1234 0001'))).toBe(true);
});

test('a paid order has its parcel and label, “Packed” asks for the pickup, and a refusal says why', async ({
  page,
  visitor,
}) => {
  const number = await buyOneSet(visitor);
  await open(page, `/admin/orders/?order=${number}`);
  const detail = page.locator('#order-detail');
  const weight = page.getByLabel('Weight of the packed box, in grams');
  const pack = page.getByRole('button', { name: 'Packed', exact: true });
  await expect(page.locator('#order-awb')).toHaveValue(`TEST${number.slice(4)}`);
  await expect(page.locator('#order-courier')).toHaveValue('Delhivery');
  await expect(detail).toContainText('The parcel is booked with Delhivery.');

  await page
    .context()
    .route('https://labels.example.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: 'The label' }),
    );
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Print the label' }).click();
  await expect((await opened).getByText('The label')).toBeVisible();

  await expect(weight).toHaveValue('300');
  await weight.fill('');
  await pack.click();
  await expect(page.locator('#order-grams-error')).toHaveText('Weigh the packed box first');
  await expect(weight).toBeFocused();
  await weight.fill('180');
  await pack.click();
  await says(page, `${number} marked as packed`);
  await expect(page.getByText('Pickup asked for tomorrow.')).toBeVisible();
  await expect(pack).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).include('#order-detail').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await says(page, `${number} marked as shipped`);

  const refused = await buyOneSet(visitor, 'refused@example.com');
  await open(page, `/admin/orders/?order=${refused}`);
  await expect(detail.getByRole('alert')).toHaveText('Delhivery didn’t book it: Wallet is empty');
  await expect(page.getByText('Parcel problem')).toBeVisible();
  await page.getByRole('button', { name: 'Book the parcel' }).click();
  await says(page, `Delhivery was asked about ${refused}`);
  await expect(detail.getByRole('alert')).toContainText('Wallet is empty');
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('new');
});

test('orders: ship with tracking, refund after confirming, and the customer is told', async ({
  page,
}) => {
  await open(page, '/admin/orders/');
  await page.getByLabel('Search orders').fill('tara delhi');
  await page.getByRole('button', { name: /VRH-2046/ }).click();
  await expect(page).toHaveURL(/order=VRH-2046/);
  const status = page.getByLabel('Status', { exact: true });
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await expect(page.locator('#order-awb-error')).toHaveText('Add the tracking number first');
  await page.locator('#order-awb').fill('1490 7788 1122');
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await says(page, 'VRH-2046 marked as shipped');
  await expect(status).toHaveValue('shipped');

  await page.getByLabel('Search orders').fill('');
  await page.getByRole('button', { name: /VRH-2047/ }).click();
  // Paid: cancelling alone would keep the money.
  await status.selectOption('cancelled');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#order-status-error')).toContainText('Use Issue refund');
  await status.selectOption('new');
  await page.getByRole('button', { name: 'Issue refund' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep the order' }).click();
  await expect(status).toHaveValue('new');
  await page.getByRole('button', { name: 'Issue refund' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Refund ₹/ })
    .click();
  await says(page, 'VRH-2047 refunded');
  await expect(status).toHaveValue('refunded');

  await page.reload();
  await page.getByRole('button', { name: /Shipped \(\d+\)/ }).click();
  await expect(page.getByRole('button', { name: /VRH-2046/ })).toBeVisible();
  const emails: { recipient: string; body: string }[] = await (
    await page.request.get(`${BACKEND}/test/emails`)
  ).json();
  expect(emails.some((e) => /^tara/.test(e.recipient) && e.body.includes('1490 7788 1122'))).toBe(
    true,
  );
  expect(emails.some((e) => /^rhea/.test(e.recipient))).toBe(true);
});

test('orders: saving a note on an old page does not undo a change made elsewhere', async ({
  page,
}) => {
  await open(page, '/admin/orders/?order=VRH-2045'); // on its way
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('shipped');
  const elsewhere = await page.request.patch(`${BACKEND}/admin/orders/VRH-2045`, {
    data: { status: 'delivered' },
  });
  expect(elsewhere.ok()).toBe(true);
  await page.locator('#order-notes').fill('Left with the neighbour');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'VRH-2045 saved');
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('delivered');
  await expect(page.locator('#order-notes')).toHaveValue('Left with the neighbour');
});

test('customers: a repeat buyer shows both orders, sizes, and keeps notes', async ({ page }) => {
  await open(page, '/admin/customers/');
  await page.getByLabel('Search customers').fill('bengaluru');
  await page.getByRole('button', { name: /Rhea Shah/ }).click();
  const profile = page.locator('#customer-profile');
  await expect(profile.getByRole('link', { name: 'VRH-2047' })).toBeVisible();
  await expect(profile.getByRole('link', { name: 'VRH-2040' })).toBeVisible();
  await profile.getByLabel(/Notes/).fill('Prefers WhatsApp');
  await profile.getByRole('button', { name: 'Save notes' }).click();
  await says(page, 'Notes saved');
  await page.reload();
  await expect(page.locator('#customer-notes')).toHaveValue('Prefers WhatsApp');
});

test('customers: one who asks loses the account, and the order stays with its bill', async ({
  page,
  visitor,
}) => {
  const email = newEmail();
  const number = await buyOneSet(visitor, email);
  const deleteOf = (address: string) =>
    page.getByRole('button', {
      name: `Delete the account and messages of ${address}`,
      exact: true,
    });
  await open(page, '/admin/customers/');
  const search = page.getByLabel('Search customers');
  const buyer = page.getByRole('button', { name: new RegExp(`Mehta.*${email}`) });
  // Someone else, whose address is only a part of this one, can be deleted without having ordered.
  const other = email.replace('shopper-', '');
  await search.fill(other);
  await expect(deleteOf(other)).toBeVisible();
  await buyer.click();
  await page.locator('#customer-notes').fill('Likes pearl');
  await page.getByRole('button', { name: 'Save notes' }).click();
  await says(page, 'Notes saved');
  await deleteOf(email).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('they are your sales records');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await says(page, `${email} deleted`);

  await buyer.click(); // still a buyer, without the note
  await expect(page.locator('#customer-notes')).toHaveValue('');
  await deleteOf(email).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Orders are kept as sales records');

  await open(page, `/admin/orders/?order=${number}`);
  await expect(page.locator('#order-detail')).toContainText('14B Pali Hill Residences');
  const [bill] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open bill' }).click(),
  ]);
  await expect(bill.getByRole('article')).toContainText('14B Pali Hill Residences');
});

test('bundles: build one from products, put it on sale, change its price, take it off', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/bundles/');
  await page.getByRole('button', { name: 'New bundle' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Rose Starter');
  await page.getByLabel('Description').fill('A first set with everything to put it on.');
  await page.getByLabel('Item 1', { exact: true }).selectOption(SIZE_S);
  const second = page.getByLabel('Item 2', { exact: true });
  const pusher = second.locator('option', { hasText: 'Cuticle Pusher' }).first();
  const pusherId = (await pusher.getAttribute('value'))!;
  await second.selectOption(pusherId);
  await page.getByLabel('Bundle price (₹)').fill('99999');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.locator('#bundle-price-error')).toHaveText(/Keep it under ₹/);
  await expect(page.getByLabel('Bundle price (₹)')).toBeFocused();
  await page.getByLabel('Bundle price (₹)').fill('799');
  await page.getByRole('button', { name: 'Create draft' }).click();
  const mine = page.getByRole('region', { name: 'Rose Starter' });
  await expect(mine).toContainText('Draft');
  expect((await visitor.goto('/bundles/rose-starter/'))!.status()).toBe(404);

  await mine.getByRole('button', { name: /Put on sale/ }).click();
  await expect(mine).toContainText('On sale');
  expect((await visitor.goto('/bundles/rose-starter/'))!.status()).toBe(200);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Rose Starter');
  await expect(visitor.getByText('₹799').first()).toBeVisible();
  expect(await (await visitor.request.get('/bundles/')).text()).toContain('/bundles/rose-starter/');

  await mine.getByRole('button', { name: /^Edit/ }).click();
  await page.getByLabel('Bundle price (₹)').fill('749');
  await page.getByRole('button', { name: 'Save bundle' }).click();
  await expect(mine).toContainText('₹749');
  await visitor.reload();
  await expect(visitor.getByText('₹749').first()).toBeVisible();

  const pushers = () => stockOf(visitor, 'cuticle-pusher', pusherId); // the set isn't counted
  const before = await pushers();
  await visitor.waitForFunction(() => !document.querySelector('astro-island[client="idle"][ssr]'));
  await visitor
    .getByRole('button', { name: /^add bundle to bag/i })
    .first()
    .click();
  await expect(visitor.getByRole('dialog', { name: 'Your bag' })).toContainText('Rose Starter');
  await open(visitor, '/checkout/');
  await fillAddress(visitor);
  await placeOrder(visitor);
  expect(await pushers()).toBe(before - 1);

  await mine.getByRole('button', { name: /Take off sale/ }).click();
  await expect(mine).toContainText('Draft');
  expect((await visitor.goto('/bundles/rose-starter/'))!.status()).toBe(404);
  await deleteIt(page, 'Rose Starter');
  await expect(mine).toHaveCount(0);
});

test('discounts: a new code works at the bag; a paused one is resumed; a deleted one is gone', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/discounts/');
  await page.getByLabel('Code', { exact: true }).fill('diwali15');
  await page.getByLabel('Percent off').fill('15');
  await page.getByRole('button', { name: 'Create code' }).click();
  const row = page.getByRole('row', { name: /DIWALI15/ });
  await expect(row).toContainText('15% off');
  await expect(page.getByRole('button', { name: /^Pause/ })).toHaveCount(0);

  await addVelvetOxblood(visitor);
  await open(visitor, '/cart/');
  await visitor.getByLabel('Promo code').fill('diwali15');
  await visitor.getByRole('button', { name: 'Apply' }).click();
  await expect(visitor.getByRole('main')).toContainText('₹195'); // 15% of ₹1,299

  // One paused before there was a Delete button.
  const paused = { data: { status: 'paused' } };
  await page.request.patch(`${BACKEND}/admin/discounts/DIWALI15`, paused);
  await page.reload();
  await expect(row).toContainText('Paused');
  await page.getByRole('button', { name: 'Resume DIWALI15' }).click();
  await expect(row).toContainText('Active');

  await page.getByRole('button', { name: 'Delete DIWALI15' }).click();
  const asked = page.getByRole('dialog', { name: 'Delete DIWALI15?' });
  await asked.getByRole('button', { name: 'Keep it' }).click();
  await expect(row).toBeVisible();
  await page.getByRole('button', { name: 'Delete DIWALI15' }).click();
  await asked.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(row).toHaveCount(0);
  await open(visitor, '/cart/');
  await expect(visitor.getByRole('main')).toContainText('isn’t a valid code');
  await expect(visitor.getByRole('main')).not.toContainText('₹195');
});

test('custom orders: from the idea to the parcel, all on the website', async ({
  page,
  visitor,
}) => {
  const axe = async (on: Page, where: string) => {
    const { violations } = await new AxeBuilder({ page: on }).analyze();
    expect(
      violations.map((v) => v.id),
      where,
    ).toEqual([]);
  };
  const email = newEmail();
  await open(visitor, '/custom-order/');
  await visitor.getByLabel('Your sizes').fill('M, thumbs L');
  await visitor.getByLabel('Anything else you want to add?').fill('Oxblood with gold leaf');
  await visitor.getByLabel(/^Photos of your nails/).setInputFiles('public/icon-512.png');
  await expect(visitor.getByRole('button', { name: 'Remove photo 1' })).toBeVisible();
  await visitor.getByLabel('Your budget').focus();
  await visitor.keyboard.press('ArrowRight');
  await visitor.getByLabel('Name').fill('Zoya Khan');
  await visitor.getByLabel('Email').fill(email);
  await visitor.getByLabel('WhatsApp number').fill('+91 98765 43210');
  await visitor.getByRole('button', { name: 'Send request' }).click();
  await visitor.getByRole('link', { name: 'Open your private page' }).click();
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('We have your request');
  await expect(visitor.getByRole('log').getByRole('img')).toHaveJSProperty('naturalWidth', 512);

  await open(page, '/admin/custom-orders/');
  const row = page.getByRole('button', { name: /Zoya Khan/ });
  await expect(row).toContainText('New message');
  await expect(row).toContainText('Up to ₹2,600');
  // One from before the budget was a slider.
  await expect(page.getByRole('button', { name: /Divya Menon/ })).toContainText('₹1,800–₹2,500');
  await row.click();
  await expect(page.getByRole('log').getByRole('img')).toHaveJSProperty('naturalWidth', 512);
  await expect(row).not.toContainText('New message'); // it is read now
  await page.getByRole('button', { name: 'Accept with this price' }).click();
  await expect(page.locator('#quote-quote-error')).toHaveText('Enter a price');
  await page.getByLabel('Price (₹)').fill('4200');
  await page.getByLabel('Business days to make it').fill('10');
  await page.getByLabel('Note for Zoya').fill('We can add the gold leaf by hand.');
  await axe(page, 'the request in the admin');
  await page.getByRole('button', { name: 'Accept with this price' }).click();
  await says(page, 'Accepted for ₹4,200');
  await expect(row).toContainText('Waiting for payment');

  // No reload on either side: the news and the messages come by themselves.
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('We can make your set');
  await expect(visitor.getByRole('log')).toContainText('We can add the gold leaf by hand.');
  await expect(visitor.getByText('within 10 business days')).toBeVisible();
  await visitor.getByLabel('Write to Veraah').fill('Lovely, thank you!');
  await visitor.getByRole('button', { name: 'Send message' }).click();
  await expect(visitor.getByRole('log')).toContainText('Lovely, thank you!');
  await expect(visitor.getByLabel('Write to Veraah')).toHaveValue('');
  await expect(page.getByRole('log')).toContainText('Lovely, thank you!');
  await page.getByLabel('Write to Zoya').fill('See you soon');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(visitor.getByRole('log')).toContainText('See you soon');
  await axe(visitor, 'the private page before paying');

  await visitor.getByRole('button', { name: 'Pay ₹4,200' }).click();
  await expect(visitor.getByLabel('First name')).toBeFocused();
  await visitor.getByLabel('First name').fill('Zoya');
  await visitor.getByLabel('Last name').fill('Khan');
  await visitor.getByLabel('Street address').fill('14B Pali Hill');
  await visitor.getByLabel('City').fill('Mumbai');
  await visitor.getByLabel('State').selectOption('Maharashtra');
  await visitor.getByLabel('PIN code').fill('400050');
  await visitor.getByLabel('Mobile number').fill('9876543210');
  await visitor.getByRole('button', { name: 'Pay ₹4,200' }).click();
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('We are making your set');
  await expect(visitor.getByText('Being made, now')).toBeVisible();
  await axe(visitor, 'the private page after paying');

  await open(page, '/admin/custom-orders/');
  await expect(row).toContainText('Paid');
  await row.click();
  await page.getByRole('link', { name: /^VRH-\d+$/ }).click();
  await ready(page);
  await expect(page.locator('#order-detail')).toContainText('Custom nail set');
  await page.getByLabel('Tracking number').fill('EM123456789IN');
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await expect(page.locator('#order-status')).toHaveValue('shipped');

  await visitor.reload();
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Your set is on its way');
  await expect(visitor.getByText('EM123456789IN')).toBeVisible();
  await visitor.getByRole('link', { name: 'Open your bill' }).click();
  await expect(visitor.getByRole('article')).toContainText('Custom nail set');
  await expect(visitor.getByRole('article')).toContainText('₹4,200');

  const sent = await emailsTo(visitor.request, email);
  expect(sent.map(({ subject }) => subject).at(-1)).toMatch(/is on its way$/);
  expect(sent.at(-1)!.body).toContain('EM123456789IN');
});

test('WhatsApp: a scanned number sends the news as well as the emails, until it is disconnected', async ({
  page,
  visitor,
}) => {
  const email = newEmail();
  const ask = async () => {
    const { ok } = await visitor.request
      .post(`${BACKEND}/custom-orders`, {
        data: {
          measurements: 'Size M',
          designNotes: 'Pearl chrome with a thin gold line',
          budget: 2500,
          name: 'Tara Nair',
          email,
          whatsapp: '9811122233',
        },
      })
      .then((answer) => ({ ok: answer.ok() }));
    expect(ok).toBe(true);
  };
  await open(page, '/admin/settings/');
  const part = page.getByRole('region', { name: 'News by WhatsApp' });
  await expect(part).toContainText('Use a spare number.');
  await part.getByRole('button', { name: 'Connect a number' }).click();
  await expect(part.getByRole('img', { name: 'QR code to connect WhatsApp' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('#whatsapp').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await expect(part).toContainText('Connected: 9000000001'); // scanned

  await part.getByLabel('Your own WhatsApp number').fill('98200 11122');
  await part.getByRole('button', { name: 'Save number' }).click();
  await says(page, 'Number saved');

  await open(visitor, '/custom-order/');
  await expect(visitor.getByText('We send news about your set here, and by email.')).toBeVisible();
  await ask();
  await expect
    .poll(async () => (await visitor.request.get(`${BACKEND}/test/whatsapp`)).json())
    .toEqual([
      expect.objectContaining({
        number: '9820011122',
        text: expect.stringMatching(/Someone asks for a custom set/),
      }),
      expect.objectContaining({
        number: '9811122233',
        text: expect.stringMatching(/We have your custom order request.*\/my-custom-order\/#/s),
      }),
    ]);
  expect(await emailsTo(visitor.request, email)).toHaveLength(1);

  await part.getByRole('button', { name: 'Disconnect' }).click();
  await says(page, 'Disconnected. The news goes by email only');
  await expect(part).toContainText('No number is connected.');
  await ask();
  expect(await emailsTo(visitor.request, email)).toHaveLength(2);
});

test('custom orders: declining says why on the private page', async ({ page, visitor }) => {
  const sent = await visitor.request.post(`${BACKEND}/custom-orders`, {
    data: {
      measurements: 'Size M',
      designNotes: 'A portrait of my cat',
      budget: 2500,
      name: 'Tara Nair',
      email: newEmail(),
      whatsapp: '9876543210',
    },
  });
  const { reference, token } = (await sent.json()) as { reference: string; token: string };
  await open(page, `/admin/custom-orders/?request=${reference}`);
  await page.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByLabel('Note for Tara')).toBeFocused();
  await page.getByLabel('Note for Tara').fill('We do not paint portraits, sorry.');
  await page.getByRole('button', { name: 'Decline' }).click();
  await says(page, 'Declined');

  await open(visitor, `/my-custom-order/#${token}`);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('We can’t make this set');
  await expect(visitor.getByRole('log')).toContainText('We do not paint portraits, sorry.');
  await expect(visitor.getByRole('button', { name: /^Pay/ })).toHaveCount(0);
});

test('messages: a contact note arrives, and is marked done', async ({ page, visitor }) => {
  const words = 'Do you ship to Leh in the winter months?';
  const sent = await visitor.request.post(`${BACKEND}/contact`, {
    data: { name: 'Stanzin D', email: 'stanzin@example.com', message: words },
  });
  expect(sent.ok()).toBe(true);
  await open(page, '/admin/messages/');
  const note = page.getByRole('article').filter({ hasText: words });
  await note.getByRole('button', { name: 'Mark as done' }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole('button', { name: /^Done/ }).click();
  await expect(note).toBeVisible();
});

test('settings: a new fee is saved and is what the shop reads', async ({ page, visitor }) => {
  await open(page, '/admin/settings/');
  const fee = page.getByLabel('Delivery fee (₹)');
  const before = await fee.inputValue();
  await fee.fill('321');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await says(page, 'Settings saved');
  const { shipping } = await (await visitor.request.get(`${BACKEND}/settings`)).json();
  expect(shipping.standardFee).toBe(321);
  await page.reload();
  await expect(fee).toHaveValue('321');
  await fee.fill(before);
  await page.getByRole('button', { name: 'Save settings' }).click();
  await says(page, 'Settings saved');
});

/** Presses a Delete button and then Delete in the window that asks. */
async function deleteIt(page: Page, name: string) {
  await page.getByRole('button', { name: `Delete ${name}`, exact: true }).click();
  const asked = page.getByRole('dialog', { name: `Delete ${name}?` });
  await asked.getByRole('button', { name: 'Delete', exact: true }).click();
  return asked;
}

test('a set in a new colour, finish and collection: made, sold in odd variants, and deleted', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/collections/');
  await page.getByRole('button', { name: 'New collection' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Monsoon Days');
  await page.getByRole('button', { name: 'Save collection' }).click();
  await expect(page.locator('#collection-mood-error')).toBeVisible();
  await page.getByLabel(/^A few words/).fill('Cool & rainy');
  await page.getByLabel('Description').fill('Greens and greys for the rainy months.');
  await page.getByLabel(/^Its story/).fill('It began on a wet afternoon in July.');
  await page.getByLabel('Google Drive link').fill('/images/collections/evening-oxblood.svg');
  await page.getByLabel('What the photo shows').fill('Green nails');
  await page.getByRole('button', { name: 'Save collection' }).click();
  await expect(page.getByRole('region', { name: 'Monsoon Days' })).toContainText('0 products');

  await open(page, '/admin/products/');
  await page.getByRole('button', { name: 'Colours, finishes and shapes' }).click();
  await page.getByLabel('New colour').fill('Mint Green');
  await page.getByRole('button', { name: 'Add colour' }).click();
  await expect(page.getByRole('button', { name: 'Delete Mint Green' })).toBeVisible();
  await page.getByLabel('New colour').fill('mint green');
  await page.getByRole('button', { name: 'Add colour' }).click();
  await expect(page.locator('#new-colour-error')).toHaveText('This colour is already there');
  await expect(page.getByLabel('New colour')).toBeFocused();
  await page.getByRole('button', { name: 'Add finish' }).click(); // empty; the colour is still wrong
  await expect(page.getByLabel('New finish')).toBeFocused();
  await page.getByLabel('New finish').fill('Matte');
  await page.getByRole('button', { name: 'Add finish' }).click();
  await expect(page.getByRole('button', { name: 'Delete Matte' })).toBeVisible();
  await page.getByLabel('New shape').fill('Ballerina');
  await page.getByRole('button', { name: 'Add shape' }).click();
  await page.getByRole('button', { name: 'Delete Ballerina' }).click();
  await says(page, 'Ballerina deleted');
  await expect(page.getByRole('button', { name: 'Delete Stiletto' })).toBeVisible();

  await page.getByRole('button', { name: 'New set' }).click();
  await page.getByRole('button', { name: 'Coffin' }).click(); // almond only
  await page.getByRole('button', { name: 'Medium' }).click(); // short only
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { name: 'Variants (5)' })).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Monsoon Jade');
  await page.getByLabel('Description', { exact: true }).fill('Deep green for a grey day.');
  await page.getByLabel('Colour', { exact: true }).selectOption('Mint Green');
  await page.getByLabel('Finish', { exact: true }).selectOption('Matte');
  await page.getByLabel('Collection', { exact: true }).selectOption('Monsoon Days');
  await page.getByLabel('Google Drive link').fill('/images/products/velvet-oxblood.svg');
  await page
    .getByRole('group', { name: 'In the shop' })
    .getByRole('button', { name: 'Published' })
    .click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Monsoon Jade');
  await expect(page.getByLabel('What the photo shows')).toHaveValue(
    'Monsoon Jade press-on nail set',
  );
  // It was left empty, so the backend wrote it, and a second save isn't refused for it.
  await expect(page.getByLabel(/^Short line/)).toHaveValue('Deep green for a grey day.');
  await expect(page.getByRole('button', { name: 'Delete Mint Green' })).toHaveCount(0); // in use
  await expect(page.getByRole('listitem').filter({ hasText: 'Mint Green' })).toContainText(
    'Used by Monsoon Jade',
  );

  // Almond · Short · XS stays; Coffin · Long · M is added. Nothing in between is made.
  for (const size of ['Size S', 'Size M', 'Size L', 'Custom']) {
    const row = page.getByRole('row', { name: new RegExp(`Almond · Short · ${size}\\b`) });
    await row.getByRole('button', { name: /^Delete/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(row).toHaveCount(0);
  }
  await expect(page.getByRole('heading', { name: 'Variants (1)' })).toBeVisible();
  const adding = page.getByRole('form', { name: 'Add a variant' });
  await adding.getByRole('button', { name: 'Add variant' }).click();
  await expect(page.locator('#variant-sizeSet-error')).toHaveText(/already comes in/);
  await adding.getByLabel('Shape').selectOption('Coffin');
  await adding.getByLabel('Length').selectOption('Long');
  await adding.getByLabel('Size').selectOption('M');
  await adding.getByLabel('Price (₹)').fill('1799');
  await adding.getByRole('button', { name: 'Add variant' }).click();
  await expect(page.getByRole('heading', { name: 'Variants (2)' })).toBeVisible();

  // The editor, open all this time, saves the variants as they are now.
  await expect(page.getByLabel(/^Price for .*COFFIN-LONG-M$/)).toHaveValue('1799');
  await page.getByLabel(/^Short line/).fill('Jade for the rains.');
  // A variant at the base price follows it, unless another price is typed, even the old base price.
  await page.getByLabel('Base price (₹)').fill('1599');
  await expect(page.getByLabel(/^Price for .*ALMOND-SHORT-XS$/)).toHaveValue('1599');
  await page.getByLabel(/^Price for .*ALMOND-SHORT-XS$/).fill('1499');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect
    .poll(async () => {
      const answer = await page.request.get(`${BACKEND}/products/monsoon-jade`);
      const { shortDescription, variants } = await answer.json();
      return [shortDescription, ...variants.map((v: { price: number }) => v.price)];
    })
    .toEqual(['Jade for the rains.', 1499, 1799]);

  await open(visitor, '/products/monsoon-jade/');
  await expect(visitor.getByText('₹1,499', { exact: true }).first()).toBeVisible();
  await visitor.getByRole('button', { name: 'Coffin' }).click();
  await expect(visitor.getByText('so your choice is now Coffin · Long · Size M')).toBeVisible();
  await expect(visitor.getByText('₹1,799', { exact: true }).first()).toBeVisible();
  await visitor.getByRole('button', { name: 'Almond' }).click();
  await expect(visitor.getByText('so your choice is now Almond · Short · Size XS')).toBeVisible();
  await visitor.getByRole('button', { name: 'Medium' }).waitFor({ state: 'hidden' });
  await open(visitor, '/shop/?colour=mint-green&finish=matte');
  await expect(visitor.getByText('Showing 1 of 1 set')).toBeVisible();
  await open(visitor, '/collections/monsoon-days/');
  await expect(visitor.getByRole('main')).toContainText('Monsoon Jade');
  await open(visitor, '/collections/');
  await expect(visitor.getByRole('main')).toContainText('Monsoon Days');

  await open(page, '/admin/collections/');
  await deleteIt(page, 'Monsoon Days');
  await expect(page.getByRole('region', { name: 'Monsoon Days' })).toHaveCount(0);
  expect((await visitor.goto('/collections/monsoon-days/'))!.status()).toBe(404);
  expect((await visitor.goto('/products/monsoon-jade/'))!.status()).toBe(200);

  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Monsoon Jade/ }).click();
  await deleteIt(page, 'Monsoon Jade');
  await says(page, 'Monsoon Jade deleted');
  await expect(page.getByRole('button', { name: /Monsoon Jade/ })).toHaveCount(0);
  expect((await visitor.goto('/products/monsoon-jade/'))!.status()).toBe(404);
  await page.getByRole('button', { name: 'Colours, finishes and shapes' }).click();
  for (const name of ['Mint Green', 'Matte']) {
    await page.getByRole('button', { name: `Delete ${name}` }).click();
    await expect(page.getByRole('button', { name: `Delete ${name}` })).toHaveCount(0);
  }
  await open(visitor, '/shop/?colour=mint-green'); // an old link: the colour is ignored
  await expect(visitor.getByRole('main')).toContainText('Velvet Oxblood');
});

test('a product in a bundle is kept, and the window says which bundle', async ({ page }) => {
  await open(page, '/admin/products/?product=set-swan-lake-pearl');
  const asked = await deleteIt(page, 'Swan Lake Pearl');
  await expect(asked.getByRole('alert')).toContainText('It is in a bundle: The Bridal Trio');
  await asked.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('heading', { name: 'Swan Lake Pearl', level: 2 })).toBeVisible();
});

test('who runs the shop: typed in the settings, shown on Contact, and gone when emptied', async ({
  page,
  visitor,
}) => {
  const save = async () => {
    await page.getByRole('button', { name: 'Save settings' }).click();
    await says(page, 'Settings saved');
    await open(visitor, '/contact/');
  };
  const shown = visitor.getByRole('heading', { name: 'Who runs Veraah' });
  await open(page, '/admin/settings/');
  await page.getByLabel(/^Your legal name/).fill('Test Owner');
  await page.getByLabel('Phone number').fill('call me');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Enter a phone number, such as')).toBeVisible();
  await page.getByLabel('Phone number').fill('+91 98765 43210');
  await save();
  await expect(shown).toBeVisible();
  const { violations } = await new AxeBuilder({ page: visitor }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByLabel(/^Your legal name/).fill('');
  await page.getByLabel('Phone number').fill('');
  await save();
  await expect(shown).toHaveCount(0);
});

test('the signature: uploaded in the settings, shown on a bill, and gone when removed', async ({
  page,
  visitor,
}) => {
  await buyOneSet(visitor);
  await visitor.getByRole('link', { name: 'Download bill' }).click();
  const bill = visitor.getByRole('article');
  await expect(bill).toContainText('Velvet Oxblood');
  await expect(bill.getByRole('img')).toHaveCount(0);

  await open(page, '/admin/settings/');
  await page.getByLabel('Upload a photo of your signature').setInputFiles('public/icon-512.png');
  await says(page, 'Signature saved');
  await expect(page.getByRole('img', { name: 'Your signature' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await visitor.reload();
  // The page is allowed to load it.
  await expect(bill.getByRole('img', { name: 'Signature' })).toHaveJSProperty('naturalWidth', 512);

  await page.getByRole('button', { name: 'Remove signature' }).click();
  await says(page, 'Signature removed');
  await visitor.reload();
  await expect(bill).toContainText('Velvet Oxblood');
  await expect(bill.getByRole('img')).toHaveCount(0);
});

test('the announcement bar: several take turns, and can be moved, hidden and deleted', async ({
  page,
  visitor,
}) => {
  const bar = visitor.getByRole('complementary', { name: 'Announcement' });
  const save = async () => {
    await page.getByRole('button', { name: 'Save settings' }).click();
    await says(page, 'Settings saved');
    await open(visitor, '/');
  };
  const add = async (text: string) => {
    await page.getByRole('button', { name: 'Add an announcement' }).click();
    await page
      .getByRole('textbox', { name: /^Announcement \d+$/ })
      .last()
      .fill(text);
  };
  await open(page, '/admin/settings/');
  await add('Diwali orders close on 1 November');
  await save();
  await expect(bar).toHaveText('Diwali orders close on 1 November');
  await expect(bar.getByRole('button')).toHaveCount(0); // one needs no pause button

  await add('New drops every Friday');
  await save();
  await expect(bar.getByText('Diwali orders close on 1 November')).toBeVisible();
  await expect(bar.getByText('New drops every Friday')).toBeVisible({ timeout: 10_000 });
  await bar.getByRole('button', { name: 'Pause the announcements' }).click();
  await expect(bar.getByRole('button', { name: 'Play the announcements' })).toBeVisible();

  await page.getByRole('button', { name: 'Move up announcement 2' }).click();
  await expect(page.getByLabel('Announcement 1', { exact: true })).toHaveValue(
    'New drops every Friday',
  );
  await page.getByLabel('Hide it for now').first().check();
  await save();
  await expect(bar).toHaveText('Diwali orders close on 1 November');

  await page.getByRole('button', { name: 'Delete announcement 2' }).click();
  await save();
  await expect(bar).toHaveText(/Complimentary shipping across India above ₹1,499/);
  await page.getByLabel(/^Show the bar/).uncheck();
  await save();
  await expect(bar).toHaveCount(0);

  await page.getByLabel(/^Show the bar/).check();
  await page.getByRole('button', { name: 'Delete announcement 1' }).click();
  await save();
  await expect(bar).toHaveText(/Complimentary shipping/);
});

test('newsletter: write it, send it to who signed up, and stop it with the link', async ({
  page,
  visitor,
}) => {
  const [stays, leaves] = [newEmail(), newEmail()];
  await open(visitor, '/');
  for (const email of [stays, leaves]) {
    await visitor.reload();
    const form = visitor.locator('footer form');
    await form.scrollIntoViewIfNeeded(); // it starts working once it is on the screen
    await expect(visitor.locator('footer astro-island[ssr]')).toHaveCount(0);
    await form.getByLabel('Letters from the atelier').fill(email);
    await form.getByRole('button', { name: 'Subscribe' }).click();
    await expect(form.getByText(email)).toBeVisible();
  }

  await open(page, '/admin/newsletter/');
  await page.getByRole('button', { name: 'New newsletter' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.locator('#letter-subject-error')).toHaveText('Enter a subject');
  await page.getByLabel('Subject').fill('New drops');
  await page.getByLabel('Text', { exact: true }).fill('Three new sets this Friday.');
  const scan = async () =>
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
  await scan();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await says(page, 'Draft saved');
  await expect(page.getByText('Draft, not sent')).toBeVisible();
  await scan();
  await page.getByRole('button', { name: 'Send New drops' }).click();
  const ask = page.getByRole('dialog', { name: 'Send New drops?' });
  await expect(ask).toContainText(/everyone who signed up: \d+ people/);
  await ask.getByRole('button', { name: 'Send' }).click();
  await says(page, 'New drops is on its way');
  await expect(page.getByText(/^Sent to 0 people · \d+ waiting/)).toBeVisible();

  const [letter] = await emailsTo(visitor.request, leaves);
  expect(letter!.body).toContain('Three new sets this Friday.');
  const link = letter!.body.match(/\/unsubscribe\/#\w+/)![0];
  await open(visitor, link);
  expect(await emailsTo(visitor.request, leaves)).toHaveLength(1); // opening it changes nothing
  await visitor.getByRole('button', { name: 'Stop the newsletter' }).click();
  await expect(visitor.getByRole('status')).toContainText('You’re off the list');
  expect(await emailsTo(visitor.request, leaves)).toHaveLength(0);
  expect(await emailsTo(visitor.request, stays)).toHaveLength(1);

  await page.reload();
  const list = page.getByRole('region', { name: 'Who gets it' });
  await expect(list).toContainText(stays);
  await expect(list).not.toContainText(leaves);
  await list.getByRole('button', { name: `Delete ${stays}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await says(page, `${stays} deleted`);
  await expect(page.getByRole('main')).not.toContainText(stays);
});
