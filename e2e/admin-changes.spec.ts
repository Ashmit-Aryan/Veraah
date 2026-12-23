/**
 * What the admin saves reaches the shop. These tests change records every test shares, so they run
 * last and one at a time (the `admin-changes` project in playwright.config.ts). `page` is the admin;
 * the shop is read by a visitor of its own, who shares no cookies or storage with the admin.
 */
import { expect, test as base, type Page } from '@playwright/test';
import { BACKEND } from '../playwright.config';
import {
  addVelvetOxblood,
  buyOneSet,
  emailsTo,
  fillAddress,
  newEmail,
  open,
  placeOrder,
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
});

test('a product’s name, price and search title change in the shop', async ({ page, visitor }) => {
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Champagne Silk/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Champagne Satin');
  await page.getByLabel('Base price (₹)').fill('1777');
  await page.getByLabel('Page title').fill('Champagne Satin nails by Veraah');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Champagne Satin');

  await open(visitor, '/products/champagne-silk/');
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Champagne Satin');
  await expect(visitor.getByText('₹1,777').first()).toBeVisible();
  await expect(visitor).toHaveTitle('Champagne Satin nails by Veraah');

  await page
    .getByRole('group', { name: 'In the shop' })
    .getByRole('button', { name: 'Draft' })
    .click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(async () => (await visitor.reload())!.status()).toBe(404);
});

test('a changed address: old links, saved sets and the lookbook lead to the new one', async ({
  page,
  visitor,
}) => {
  await open(visitor, '/products/rose-wax-french/');
  await visitor
    .getByRole('button', { name: /^Save Rose Wax French/ })
    .first()
    .click();
  const move = async (slug: string) => {
    await page.getByLabel('URL slug').fill(slug);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect
      .poll(async () => (await page.request.get(`${BACKEND}/products/${slug}`)).json())
      .toMatchObject({ slug });
  };
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: /Rose Wax French/ }).click();
  await move('rose-wax-classic');

  await open(visitor, '/products/rose-wax-french/?from=instagram');
  await expect(visitor).toHaveURL('/products/rose-wax-classic/?from=instagram');
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Rose Wax French');
  await open(visitor, '/lookbook/');
  await expect(visitor.locator('main a[href="/products/rose-wax-classic/"]')).toHaveCount(1);
  await open(visitor, '/wishlist/');
  await expect(visitor.getByText('1 saved item')).toBeVisible();
  await visitor.getByRole('button', { name: 'Remove Rose Wax French from wishlist' }).click();
  await expect(visitor.getByText('Nothing saved yet')).toBeVisible();

  await move('rose-wax-french');
});

test('a new set starts as a draft that can’t go on sale without a photo', async ({ page }) => {
  await open(page, '/admin/products/');
  await page.getByRole('button', { name: 'New set' }).click();
  await page.getByRole('button', { name: 'Coffin' }).click(); // 2 shapes → 1
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { name: 'Variant prices (8)' })).toBeVisible();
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
  const photo = page.getByLabel('Photo (paste its Google Drive link)');
  await photo.fill(`https://drive.google.com/file/d/${id.replace('Com', 'Not')}/view`);
  await expect(page.getByRole('alert')).toContainText('This photo doesn’t open');

  await photo.fill(`https://drive.google.com/file/d/${id}/view?usp=sharing`);
  await expect(page.getByRole('img', { name: 'Preview' })).toHaveJSProperty('naturalWidth', 32);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await says(page, 'Saved Cuticle Pusher');

  await open(visitor, '/products/cuticle-pusher/');
  const shown = visitor.locator(`main img[src="${picture}"]`).first();
  await expect(shown).toHaveJSProperty('naturalWidth', 32); // the page is allowed to load it
});

test('stock: typed or stepped, saved once, logged, and refused when a sale came between', async ({
  page,
  visitor,
}) => {
  const sku = 'VRH-VO-AMXS';
  await open(page, '/admin/inventory/');
  await page.getByLabel('Search by product or SKU').fill(sku);
  const count = page.getByLabel(`Stock of ${sku}`);
  const save = page.getByRole('button', { name: `Save ${sku}` });
  const before = Number(await count.inputValue());
  await page.getByRole('button', { name: `One more ${sku}` }).click();
  await save.click();
  await expect(page.getByText(new RegExp(`${sku}: ${before} → ${before + 1}`))).toBeVisible();

  // Someone else changes it after this page was loaded.
  const id = 'set-velvet-oxblood:almond:medium:XS';
  const other = await page.request.post(`${BACKEND}/admin/stock/${encodeURIComponent(id)}`, {
    data: { stock: 3 },
  });
  expect(other.ok()).toBe(true);
  await count.fill('50');
  await save.click();
  await says(page, 'The count is now 3. Check it and save again.');
  await count.fill('0');
  await save.click();
  await expect(page.getByText(new RegExp(`${sku}: 3 → 0`))).toBeVisible();
  await expect(page.getByRole('button', { name: `One fewer ${sku}` })).toBeDisabled();

  await open(visitor, '/products/velvet-oxblood/');
  await visitor.getByRole('button', { name: 'XS', exact: true }).click();
  await expect(visitor.getByText(`SKU ${sku} · Sold out`)).toBeVisible();
});

test('an order bought in the shop arrives, takes its stock, and its tracking reaches the shopper', async ({
  page,
  visitor,
}) => {
  const before = await stockOf(visitor, 'velvet-oxblood', SIZE_S);
  const email = newEmail();
  const number = await buyOneSet(visitor, email);
  expect(await stockOf(visitor, 'velvet-oxblood', SIZE_S)).toBe(before - 1);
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

test('orders: ship with tracking, refund after confirming, and the customer is told', async ({
  page,
}) => {
  await open(page, '/admin/orders/');
  await page.getByLabel('Search orders').fill('tara delhi');
  await page.getByRole('button', { name: /VRH-2046/ }).click();
  await expect(page).toHaveURL(/order=VRH-2046/);
  // Cash on delivery, not yet paid: the status menu can't record a refund.
  const status = page.getByLabel('Status', { exact: true });
  await status.selectOption('refunded');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('#order-status-error')).toHaveText('Only a paid order can be refunded');
  await expect(status).toBeFocused();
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

  const parts = () =>
    Promise.all([
      stockOf(visitor, 'velvet-oxblood', SIZE_S),
      stockOf(visitor, 'cuticle-pusher', pusherId),
    ]);
  const before = await parts();
  await visitor.waitForFunction(() => !document.querySelector('astro-island[client="idle"][ssr]'));
  await visitor
    .getByRole('button', { name: /^add bundle to bag/i })
    .first()
    .click();
  await expect(visitor.getByRole('dialog', { name: 'Your bag' })).toContainText('Rose Starter');
  await open(visitor, '/checkout/');
  await fillAddress(visitor);
  await placeOrder(visitor);
  expect(await parts()).toEqual(before.map((count) => count - 1));

  await mine.getByRole('button', { name: /Take off sale/ }).click();
  await expect(mine).toContainText('Draft');
  expect((await visitor.goto('/bundles/rose-starter/'))!.status()).toBe(404);
});

test('discounts: a new code works at the bag, and a paused one is refused', async ({
  page,
  visitor,
}) => {
  await open(page, '/admin/discounts/');
  await page.getByLabel('Code', { exact: true }).fill('diwali15');
  await page.getByLabel('Percent off').fill('15');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.getByRole('row', { name: /DIWALI15/ })).toContainText('15% off');
  await page.getByRole('button', { name: 'Pause DIWALI15' }).click();
  await expect(page.getByRole('row', { name: /DIWALI15/ })).toContainText('Paused');

  await addVelvetOxblood(visitor);
  await open(visitor, '/cart/');
  await visitor.getByLabel('Promo code').fill('diwali15');
  await visitor.getByRole('button', { name: 'Apply' }).click();
  await expect(visitor.locator('main .field-error, main [role="alert"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Resume DIWALI15' }).click();
  await expect(page.getByRole('row', { name: /DIWALI15/ })).toContainText('Active');
  await visitor.getByRole('button', { name: 'Apply' }).click();
  await expect(visitor.getByRole('main')).toContainText('DIWALI15');
  await expect(visitor.getByRole('main')).toContainText('₹195'); // 15% of ₹1,299
});

test('custom orders: a quote is checked, sent, and sets the status', async ({ page }) => {
  await open(page, '/admin/custom-orders/');
  await page.getByRole('button', { name: /Nisha Verma/ }).click();
  await page.getByRole('button', { name: 'Send quote' }).click();
  await expect(page.locator('#quote-quote-error')).toHaveText('Enter a price');
  await page.getByLabel('Price (₹)').fill('4200');
  await page.getByLabel('Note for Nisha').fill('We can paint the paisley by hand in 10 days.');
  await page.getByRole('button', { name: 'Send quote' }).click();
  await expect(page.getByLabel('Status')).toHaveValue('quoted');
  await expect(page.getByRole('button', { name: /Nisha Verma/ })).toContainText('Quote sent');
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
  const fee = page.getByLabel('Express fee (₹)');
  const before = await fee.inputValue();
  await fee.fill('321');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await says(page, 'Settings saved');
  const { shipping } = await (await visitor.request.get(`${BACKEND}/settings`)).json();
  expect(shipping.expressFee).toBe(321);
  await page.reload();
  await expect(fee).toHaveValue('321');
  await fee.fill(before);
  await page.getByRole('button', { name: 'Save settings' }).click();
  await says(page, 'Settings saved');
});
