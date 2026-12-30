/** The admin's changes: who may make them, what is refused, and that the shop shows them at once. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { z } from 'zod';
import { productSchema, type Product } from '@/lib/schemas';
import { routesFor } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config.ts';
import { submitReturn } from '../src/forms.ts';
import { run } from '../src/db.ts';
import { seedCatalogue } from '../src/seed.ts';
import { eveningDuo, jpgOf, OXBLOOD, oxblood, PUSHER, pusher, start } from './helpers.ts';

const config: Config = { ...loadConfig({}), payments: 'off' };

/** The product editor's fields for a product, as the admin's form sends them. */
const form = (p: Product & { status?: string }, patch: object = {}) => ({
  name: p.name,
  description: p.description,
  price: p.price,
  status: p.status,
  collection: p.collectionSlugs[0] ?? '',
  ...patch,
});

test('every admin address refuses visitors and shoppers', async (t) => {
  const { call, shopper, db } = await start(t);
  const cookie = await shopper();
  const routes = Object.keys(routesFor({ db, config })).map((key) => key.split(' '));
  const admin = routes.filter(([, path]) => path!.startsWith('/admin'));
  assert.ok(admin.length > 20);
  for (const [method, path] of admin) {
    const body = method === 'GET' ? undefined : {};
    assert.equal((await call(method!, path!, body)).status, 401, `${method} ${path} as a visitor`);
    const asShopper = await call(method!, path!, body, cookie);
    assert.equal(asShopper.status, 403, `${method} ${path} as a shopper`);
  }
  // Nothing that changes the shop is reachable anywhere else.
  const open = routes.filter(([m, p]) => m !== 'GET' && !p!.startsWith('/admin')).map((r) => r[1]!);
  assert.deepEqual(
    open.filter((p) => !p.startsWith('/auth/') && !p.startsWith('/account/')).sort(),
    [
      '/bill',
      '/contact',
      '/custom-orders',
      '/custom-orders/messages',
      '/custom-orders/open',
      '/custom-orders/pay',
      '/custom-orders/photo',
      '/custom-orders/read',
      '/custom-orders/wait',
      '/newsletter',
      '/newsletter/unsubscribe',
      '/notify-me',
      '/orders',
      '/orders/track',
      '/pay',
      '/pay/utr',
      '/quote',
      '/returns',
      '/reviews',
    ],
  );
});

test('a new price shows in the shop, in the bundle and at checkout', async (t) => {
  const { call, admin, place } = await start(t);
  const as = await admin();
  const product = (await as('GET', '/admin/products')).body.find(
    (p: Product) => p.slug === 'velvet-oxblood',
  );
  const saved = await as('PUT', '/admin/products/velvet-oxblood', form(product, { price: 1500 }));
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  const shown = productSchema.parse((await call('GET', '/products/velvet-oxblood')).body);
  assert.equal(shown.price, 1500);
  assert.equal(shown.variants.find((v) => v.id === OXBLOOD)!.price, 1500);
  const priced = shown.variants.map((v) => v.price);
  const before = (product as Product).variants.map((v) => (v.price === 1299 ? 1500 : v.price));
  assert.deepEqual(priced, before, 'variants priced apart keep their own price');
  const duo = (await call('GET', '/bundles/evening-duo')).body;
  assert.equal(duo.savings, duo.compareAtPrice - 2149);
  assert.equal((await place()).body.code, 'price-changed');
  assert.equal((await place({ items: [oxblood({ unitPrice: 1500 })] })).status, 201);
});

test('a bundle that no longer saves anything leaves the shop until it does again', async (t) => {
  const { call, admin, place } = await start(t);
  const as = await admin();
  const duo = (await call('GET', '/bundles/evening-duo')).body;
  const products: (Product & { status: string })[] = (await as('GET', '/admin/products')).body;
  const reprice = async (price: number) => {
    for (const { productSlug } of duo.items) {
      const product = products.find((p) => p.slug === productSlug)!;
      if (product.category !== 'sets') continue;
      await as('PUT', `/admin/products/${product.slug}`, form(product, { price }));
    }
  };
  await reprice(799); // the parts now cost ₹1,747, the bundle ₹2,149
  assert.equal((await call('GET', '/bundles/evening-duo')).status, 404);
  assert.equal((await place({ items: [eveningDuo()] })).body.code, 'unavailable');
  const listed = (await as('GET', '/admin/bundles')).body;
  assert.ok(
    listed.some((b: { slug: string }) => b.slug === 'evening-duo'),
    'the admin still sees it',
  );
  await reprice(1299);
  assert.equal((await call('GET', '/bundles/evening-duo')).status, 200);
});

test('variant prices and the crossed-out price', async (t) => {
  const { call, admin } = await start(t);
  const as = await admin();
  const product = (await as('GET', '/admin/products')).body.find(
    (p: Product) => p.slug === 'velvet-oxblood',
  );
  const save = (patch: object) => as('PUT', '/admin/products/velvet-oxblood', form(product, patch));
  await save({ price: 1400, compareAtPrice: 1600, variantPrices: { [OXBLOOD]: 1700 } });
  const shown: Product = (await call('GET', '/products/velvet-oxblood')).body;
  const own = shown.variants.find((v) => v.id === OXBLOOD)!;
  assert.equal(own.price, 1700);
  assert.equal(own.compareAtPrice, undefined, 'a "was" price below the price would be a lie');
  assert.ok(shown.variants.filter((v) => v.id !== OXBLOOD).every((v) => v.price === 1400));
  assert.equal(shown.compareAtPrice, 1600);
  await save({ price: 1400, compareAtPrice: null });
  assert.equal((await call('GET', '/products/velvet-oxblood')).body.compareAtPrice, undefined);
  assert.equal((await save({ variantPrices: { nope: 5 } })).status, 400);
  assert.ok((await save({ price: 0 })).body.fields.price);
  assert.equal((await as('PUT', '/admin/products/nope', form(product))).status, 404);
});

test('an address from before still finds the product, and a save keeps it', async (t) => {
  const { call, admin, db } = await start(t);
  const as = await admin();
  // Changed by hand, when the admin still could.
  run(
    db,
    `UPDATE products SET slug = 'velvet-wine',
       data = json_set(data, '$.formerSlugs', json('["velvet-oxblood", "velvet-red"]'))
     WHERE slug = 'velvet-oxblood'`,
  );
  const product = (await call('GET', '/products/velvet-wine')).body;
  const edit = form(product, { price: 1500, status: 'active' });
  // An admin page that was open all this time still has the old address.
  assert.equal((await as('PUT', '/admin/products/velvet-red', edit)).status, 200);
  for (const slug of ['velvet-oxblood', 'velvet-red', 'velvet-wine']) {
    const { body } = await call('GET', `/products/${slug}`);
    assert.deepEqual([body.slug, body.price], ['velvet-wine', 1500]);
  }
  assert.deepEqual(product.formerSlugs, ['velvet-oxblood', 'velvet-red']);
});

test('a new product stays out of the shop until it is complete, then sells', async (t) => {
  const { call, admin, place } = await start(t);
  const as = await admin();
  const made = await as('POST', '/admin/products', { shapes: ['oval'], lengths: ['short'] });
  assert.equal(made.status, 201);
  const draft: Product & { status: string } = made.body;
  assert.deepEqual(
    draft.variants.map((v) => v.sizeSet),
    ['XS', 'S', 'M', 'L', 'Custom'],
  );
  assert.equal((await call('GET', `/products/${draft.slug}`)).status, 404);
  assert.notEqual((await as('POST', '/admin/products', {})).body.slug, draft.slug);

  const text = {
    name: 'Monsoon Jade',
    description: 'A deep green set with a glassy finish. Made in small batches.',
    status: 'active',
  };
  const early = await as('PUT', `/admin/products/${draft.slug}`, form(draft, text));
  assert.equal(early.status, 400);
  assert.match(early.body.fields.images, /Add a photo/);
  const images = [{ src: '/images/products/velvet-oxblood.svg', alt: 'Monsoon Jade' }];
  const evil = [{ src: 'javascript:alert(1)', alt: 'x' }];
  const save = (patch: object) =>
    as('PUT', `/admin/products/${draft.slug}`, form(draft, { ...text, ...patch }));
  assert.equal((await save({ images: evil })).status, 400);
  // The shop's pages only show pictures from the shop itself and from Google Drive.
  const outside = [{ src: 'https://cdn.example.com/a.jpg', alt: 'x' }];
  assert.equal((await save({ images: outside })).status, 400);
  const nine = await save({ images: Array(9).fill(images[0]) });
  assert.match(nine.body.fields.images, /at most 8 photos/);
  assert.equal((await save({ images: Array(8).fill(images[0]) })).body.images.length, 8);
  assert.equal((await save({ images })).status, 200);
  const id = '19Fx6pTBdS-ZkoucTCId2QZ0zVgmvOCom';
  const link = `https://drive.google.com/file/d/${id}/view?usp=sharing`;
  const fromDrive = { ...text, images: [{ src: link, alt: 'Monsoon Jade' }] };
  const drive = await as('PUT', '/admin/products/monsoon-jade', form(draft, fromDrive));
  assert.equal(drive.status, 200);
  assert.equal(drive.body.images[0].src, `https://lh3.googleusercontent.com/d/${id}=w1000`);

  const shown = productSchema.parse((await call('GET', '/products/monsoon-jade')).body);
  assert.equal(shown.shortDescription, 'A deep green set with a glassy finish.');
  const variant = shown.variants[0]!;
  const items = [oxblood({ key: variant.id, variantId: variant.id, unitPrice: 1499 })];
  assert.equal((await place({ items })).status, 201, 'it is made to order: nothing to count first');
  const soldOut = form(draft, { ...text, images, soldOut: true });
  assert.equal((await as('PUT', '/admin/products/monsoon-jade', soldOut)).status, 200);
  assert.equal((await place({ items })).body.code, 'sold-out');
});

test('stock: a sale made meanwhile is not overwritten, and changes are logged', async (t) => {
  const { call, admin, place, stockOf, db } = await start(t);
  const as = await admin();
  const path = `/admin/stock/${encodeURIComponent(PUSHER)}`;
  await place({ items: [pusher()] });
  const late = await as('POST', path, { from: 12, stock: 20 });
  assert.equal(late.status, 409);
  assert.equal(late.body.stock, 11);
  assert.equal(stockOf(PUSHER), 11);
  assert.equal((await as('POST', path, { from: 11, stock: 0 })).body.stock, 0);
  assert.equal((await as('POST', path, { stock: -1 })).status, 400);
  assert.equal((await as('POST', '/admin/stock/nope', { stock: 1 })).status, 404);
  const set = await as('POST', `/admin/stock/${encodeURIComponent(OXBLOOD)}`, { stock: 1 });
  assert.equal(set.status, 409);
  assert.match(set.body.error, /made to order/);

  const alert = { productSlug: 'cuticle-pusher', variantId: PUSHER, email: 'Rhea@example.com' };
  assert.equal((await call('POST', '/notify-me', alert)).status, 201);
  assert.equal((await call('POST', '/notify-me', alert)).status, 201);
  await as('POST', path, { stock: 3 });
  await as('POST', path, { stock: 5 });
  const told = db.prepare("SELECT recipient FROM outbox WHERE subject LIKE '%back in stock'").all();
  assert.equal(told.length, 1, 'told once');
  const log = (await as('GET', '/admin/stock-log')).body;
  assert.deepEqual(
    log.map((l: { from: number; to: number }) => [l.from, l.to]),
    [
      [3, 5],
      [0, 3],
      [11, 0],
    ],
  );
  assert.match(log[0].label, /^Cuticle Pusher/);
});

test('people waiting for a sold-out set hear about it once it can be bought again', async (t) => {
  const { call, admin, db } = await start(t);
  const as = await admin();
  const product = (await as('GET', '/admin/products')).body.find(
    (p: Product) => p.slug === 'velvet-oxblood',
  );
  const save = (patch: object) =>
    as('PUT', '/admin/products/velvet-oxblood', form(product, { soldOut: false, ...patch }));
  const told = () => db.prepare("SELECT 1 FROM outbox WHERE subject LIKE '%back in stock'").all();
  await save({ soldOut: true });
  const shown = (await call('GET', '/products/velvet-oxblood')).body as Product;
  assert.ok(shown.variants.every((v) => v.stock === 0));
  const alert = { productSlug: 'velvet-oxblood', variantId: OXBLOOD, email: 'rhea@example.com' };
  await call('POST', '/notify-me', alert);
  await save({ status: 'draft' });
  assert.equal(told().length, 0, 'not while it can’t be bought');
  await save({ status: 'active' });
  await save({ status: 'active' });
  assert.equal(told().length, 1);
});

test('promo codes: made, paused and used', async (t) => {
  const { admin, place } = await start(t);
  const as = await admin();
  const code = { code: 'monsoon15', type: 'percent', value: 15, minOrder: 0, appliesTo: 'all' };
  const made = await as('POST', '/admin/discounts', { ...code, description: '15% off' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  assert.equal((await as('GET', '/admin/discounts')).body[0].code, 'MONSOON15');
  assert.equal((await as('POST', '/admin/discounts', { ...code, description: 'x' })).status, 409);
  const huge = { ...code, code: 'ALLFREE', value: 100, description: 'x' };
  assert.ok((await as('POST', '/admin/discounts', huge)).body.fields.value);
  assert.equal((await place({ promoCode: 'MONSOON15' })).body.discount, 195);

  await as('PATCH', '/admin/discounts/MONSOON15', { status: 'paused' });
  assert.equal((await place({ promoCode: 'MONSOON15' })).body.code, 'promo');
  assert.equal((await as('PATCH', '/admin/discounts/NOPE', { status: 'paused' })).status, 404);
});

test('a deleted promo code stops working, and what was ordered with it stays', async (t) => {
  const { admin, place } = await start(t);
  const as = await admin();
  const order = (await place({ promoCode: 'VERAAH10' })).body;
  assert.ok(order.discount > 0);
  assert.equal((await as('DELETE', '/admin/discounts/VERAAH10')).status, 200);
  assert.equal((await as('DELETE', '/admin/discounts/VERAAH10')).status, 404);
  const codes = (await as('GET', '/admin/discounts')).body.map((d: { code: string }) => d.code);
  assert.ok(!codes.includes('VERAAH10'));
  assert.equal((await place({ promoCode: 'VERAAH10' })).body.code, 'promo');
  assert.equal((await place()).body.discount, 0);
  const kept = (await as('GET', `/admin/orders/${order.id}`)).body;
  assert.deepEqual([kept.promoCode, kept.discount], ['VERAAH10', order.discount]);
});

test('settings change what the shop says and charges, and nonsense is refused', async (t) => {
  const { call, admin, place, db } = await start(t);
  const as = await admin();
  const settings = (await call('GET', '/settings')).body;
  const shipping = { ...settings.shipping, standardFee: 120, freeShippingThreshold: 5000 };
  assert.equal((await as('PUT', '/admin/settings', { ...settings, shipping })).status, 200);
  assert.equal((await call('GET', '/settings')).body.shipping.standardFee, 120);
  assert.equal((await place()).body.shipping, 120);
  const refused = async (patch: object, field: string) => {
    const { status, body } = await as('PUT', '/admin/settings', { ...settings, ...patch });
    assert.equal(status, 400);
    assert.ok(field in body.fields, JSON.stringify(body));
  };
  await refused({ shipping: { ...shipping, standardFee: -5 } }, 'shipping.standardFee');
  const standardEtaDays = { min: 9, max: 2 };
  await refused({ shipping: { ...shipping, standardEtaDays } }, 'shipping.standardEtaDays.max');
  const instagramUrl = 'javascript:alert(1)';
  await refused({ contact: { ...settings.contact, instagramUrl } }, 'contact.instagramUrl');
  const announcement = (...texts: string[]) => ({
    show: true,
    messages: texts.map((text) => ({ text, hidden: false })),
  });
  await refused({ announcement: announcement('x'.repeat(121)) }, 'announcement.messages.0.text');
  await refused({ announcement: announcement('Sale', ' ') }, 'announcement.messages.1.text');
  const eleven = announcement(...Array.from({ length: 11 }, (_, i) => `News ${i}`));
  await refused({ announcement: eleven }, 'announcement.messages');
  // The bar of a shop from before it took several: its one text is the first.
  const old = {
    ...settings,
    shipping,
    announcement: { show: false, text: 'Diwali orders close soon' },
  };
  assert.deepEqual((await as('PUT', '/admin/settings', old)).body.announcement, {
    show: false,
    messages: [{ text: 'Diwali orders close soon', hidden: false }],
  });
  run(
    db,
    `UPDATE settings SET data = json_set(data, '$.announcement', json('{"show":true,"text":""}'))`,
  );
  assert.deepEqual((await call('GET', '/settings')).body.announcement, {
    show: true,
    messages: [],
  });
  await as('PUT', '/admin/settings', { ...settings, shipping });
  assert.deepEqual(settings.seller, { name: '', address: '', phone: '' }, 'nothing made up');
  await refused({ seller: { ...settings.seller, phone: 'call me' } }, 'seller.phone');
  // Settings saved before the seller's details existed still open.
  run(db, "UPDATE settings SET data = json_remove(data, '$.seller')");
  assert.deepEqual((await call('GET', '/settings')).body.seller, settings.seller);
  assert.equal((await call('GET', '/settings')).body.shipping.standardFee, 120);
});

test('bundles are built, edited, priced and taken off sale by the admin', async (t) => {
  const { call, admin, place } = await start(t);
  const as = await admin();
  const pick = async (slug: string, qty: number) => {
    const { variants } = (await call('GET', `/products/${slug}`)).body as Product;
    const { price, shape, length, sizeSet } = variants[0]!;
    return { price, item: { productSlug: slug, shape, length, sizeSet, qty } };
  };
  const [pearl, silk] = [await pick('swan-lake-pearl', 2), await pick('champagne-silk', 1)];
  const worth = pearl.price * 2 + silk.price;
  const bundle = {
    name: 'Wedding Guest',
    description: 'Two pearls and a silk, for a long weekend of events.',
    price: worth - 500,
    items: [pearl.item, silk.item],
    status: 'active',
  };
  const made = await as('POST', '/admin/bundles', bundle);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const shown = (await call('GET', '/bundles/wedding-guest')).body;
  assert.equal(shown.savings, 500);
  assert.equal(shown.contents.length, 2);
  assert.match(shown.contents[0], /× 2$/);

  const line = eveningDuo({ key: 'bundle:wedding-guest', unitPrice: worth - 500 });
  assert.equal((await place({ items: [line] })).status, 201);

  const edited = {
    ...bundle,
    name: 'Wedding Weekend',
    items: [pearl.item, { ...silk.item, qty: 2 }],
  };
  assert.equal((await as('PUT', '/admin/bundles/wedding-guest', edited)).status, 200);
  assert.equal((await call('GET', '/bundles/wedding-guest')).body.savings, 500 + silk.price);
  assert.equal(
    (await as('PATCH', '/admin/bundles/wedding-guest', { price: 1999 })).body.price,
    1999,
  );
  await as('PATCH', '/admin/bundles/wedding-guest', { status: 'draft' });
  assert.equal((await call('GET', '/bundles/wedding-guest')).status, 404);
  assert.equal((await place({ items: [{ ...line, unitPrice: 1999 }] })).body.code, 'unavailable');

  const refused = async (patch: object, field: string) => {
    const answer = await as('POST', '/admin/bundles', { ...bundle, ...patch });
    assert.equal(answer.status, 400, JSON.stringify(answer.body));
    assert.ok(field in answer.body.fields, JSON.stringify(answer.body));
  };
  await refused({ price: worth }, 'price');
  await refused({ image: { src: 'https://cdn.example.com/a.jpg', alt: 'x' } }, 'image.src');
  await refused({ items: [pearl.item] }, 'items');
  await refused({ items: [pearl.item, { ...silk.item, sizeSet: 'Custom' }] }, 'items.1');
  await refused({ items: [pearl.item, pearl.item] }, 'items');
  await refused({ items: [pearl.item, { ...silk.item, productSlug: 'nope' }] }, 'items.1');
  assert.equal((await as('PATCH', '/admin/bundles/nope', { price: 1999 })).status, 404);
});

test('an order goes from new to delivered; what the shopper sees follows', async (t) => {
  const { call, admin, place, db } = await start(t);
  const as = await admin();
  const { body: order } = await place({ notes: 'Ring the bell' });
  const path = `/admin/orders/${order.id}`;
  const patch = (body: object) => as('PATCH', path, body);
  assert.match((await as('GET', path)).body.notes, /Ring the bell/);

  assert.ok((await patch({ status: 'shipped' })).body.fields.awb);
  await patch({ status: 'packed', notes: 'Fragile' });
  const shipped = await patch({ status: 'shipped', courier: 'Delhivery', awb: 'DL123' });
  assert.equal(shipped.status, 200, JSON.stringify(shipped.body));
  const { body: tracked } = await call('POST', '/orders/track', {
    orderNumber: order.id,
    email: order.customer.email,
  });
  assert.equal(tracked.status, 'shipped');
  assert.deepEqual(tracked.tracking, { courier: 'Delhivery', awb: 'DL123' });
  assert.doesNotMatch(JSON.stringify(tracked), /Fragile|Ring the bell/);
  assert.equal(tracked.timeline[0].timestamp, order.timeline[0].timestamp);

  assert.equal((await patch({ status: 'delivered' })).body.paymentStatus, 'paid');
  const subjects = db.prepare('SELECT subject FROM outbox ORDER BY id').all();
  assert.deepEqual(
    subjects.map((row) => row.subject),
    [`Your Veraah order ${order.id}`, `Your Veraah order ${order.id} is on its way`],
  );
  assert.equal((await as('PATCH', '/admin/orders/VRH-9999', {})).status, 404);
  assert.equal((await as('GET', '/admin/orders/nope')).status, 404);
});

test('cancelling and refunding give the money and the stock back, once', async (t) => {
  const refunds: [string, number][] = [];
  const { admin, place, stockOf } = await start(t, {
    payments: {
      charge: async () => 'pay_1',
      refund: async (id, amount) => {
        refunds.push([id, amount]);
        await new Promise((resolve) => setTimeout(resolve, 20));
      },
    },
  });
  const as = await admin();
  const { body: order } = await place({ items: [pusher()] });
  const patch = (status: string) => as('PATCH', `/admin/orders/${order.id}`, { status });
  assert.match((await patch('cancelled')).body.fields.status, /Issue refund/, 'it is paid');
  assert.equal(stockOf(PUSHER), 11);

  const answers = await Promise.all([patch('refunded'), patch('refunded')]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409]);
  assert.equal((await patch('refunded')).status, 200);
  assert.deepEqual(refunds, [['pay_1', order.total]]);
  assert.equal(stockOf(PUSHER), 12);
  assert.ok((await patch('new')).body.fields.status, 'its stock may be sold already');

  const { body: sent } = await place({ items: [pusher()] });
  const path = `/admin/orders/${sent.id}`;
  await as('PATCH', path, { status: 'shipped', courier: 'Delhivery', awb: 'DL1' });
  assert.equal((await as('PATCH', path, { status: 'refunded' })).body.paymentStatus, 'refunded');
  assert.equal(stockOf(PUSHER), 11, 'it has left; the team counts it in when it comes back');
});

test('what was sent never goes back into stock by itself, even if the status is moved back', async (t) => {
  const { admin, place, stockOf } = await start(t);
  const as = await admin();
  for (const [sent, left] of [
    ['shipped', 11],
    ['delivered', 10],
  ] as const) {
    const { body: order } = await place({ items: [pusher()] });
    for (const status of [sent, 'packed', 'refunded']) {
      const change = { status, courier: 'Delhivery', awb: 'DL1' };
      assert.equal((await as('PATCH', `/admin/orders/${order.id}`, change)).status, 200);
    }
    assert.equal(stockOf(PUSHER), left);
  }
});

test('a delivered order is refunded, not cancelled, and the email says how and when', async (t) => {
  const { admin, place, db } = await start(t);
  const as = await admin();
  const { body: order } = await place();
  const patch = (status: string) => as('PATCH', `/admin/orders/${order.id}`, { status });
  await patch('delivered');
  assert.match((await patch('cancelled')).body.fields.status, /delivered/);
  assert.equal((await patch('refunded')).status, 200);
  const { body } = db.prepare('SELECT body FROM outbox ORDER BY id DESC').get() as { body: string };
  assert.match(body, /have refunded ₹1,399 .* source account.*7–10 business days/);
});

test('when the refund fails, the order does not say it was refunded', async (t) => {
  t.mock.method(console, 'error', () => {});
  let down = true;
  const { admin, place } = await start(t, {
    payments: {
      charge: async () => 'pay_1',
      refund: async () => {
        if (down) throw new Error('timeout');
      },
    },
  });
  const as = await admin();
  const { body: order } = await place();
  const refund = () => as('PATCH', `/admin/orders/${order.id}`, { status: 'refunded' });
  assert.equal((await refund()).status, 502);
  assert.equal((await as('GET', `/admin/orders/${order.id}`)).body.status, 'new');
  down = false;
  assert.equal((await refund()).body.status, 'refunded');
});

test('the lists: orders are filtered, customers added up, notes kept', async (t) => {
  const { admin, place } = await start(t);
  const as = await admin();
  await place({ email: 'rhea@example.com' });
  await place({ email: 'Rhea@Example.com' });
  await place();
  const ids = async (query: string) =>
    (await as('GET', `/admin/orders?${query}`)).body.map((o: { id: string }) => o.id);
  assert.deepEqual(await ids(''), ['VRH-1003', 'VRH-1002', 'VRH-1001']);
  assert.deepEqual(await ids('q=rhea&status=new'), ['VRH-1002', 'VRH-1001']);
  assert.deepEqual(await ids('status=shipped'), []);
  assert.deepEqual(await ids('from=2099-01-01'), []);
  assert.equal((await as('GET', '/admin/orders?status=nope')).status, 400);

  const note = { email: 'rhea@example.com', note: 'Prefers size S' };
  assert.equal((await as('PUT', '/admin/customers/note', note)).status, 200);
  const nobody = { email: 'nobody@example.com', note: 'x' };
  assert.equal((await as('PUT', '/admin/customers/note', nobody)).status, 404);
  const customers = (await as('GET', '/admin/customers')).body;
  assert.equal(customers.length, 2);
  assert.equal(customers[0].note, 'Prefers size S');
  assert.equal(customers[0].spend, 1399 * 2);

  const summary = (await as('GET', '/admin/summary?days=7')).body;
  assert.equal(summary.revenue, 1399 * 3);
  assert.equal(summary.series.length, 7);
  assert.deepEqual(summary.topProducts, [{ name: 'Velvet Oxblood', units: 3 }]);
  assert.ok(summary.lowStock.every((v: { stock: number }) => v.stock <= 5));
  assert.equal((await as('GET', '/admin/summary?days=9999')).status, 400);
});

test('reviews wait for the admin, and only a buyer’s says verified', async (t) => {
  const { call, admin, place, shopper } = await start(t);
  const as = await admin();
  const cookie = await shopper();
  const review = {
    productSlug: 'velvet-oxblood',
    author: 'Ananya',
    city: 'Mumbai',
    rating: 5,
    body: 'Lasted the whole wedding week.',
    verified: true,
    status: 'published',
  };
  await call('POST', '/reviews', review);
  const { body: order } = await place({}, cookie);
  await call('POST', '/reviews', review, cookie); // bought, but not here yet
  const path = `/admin/orders/${order.id}`;
  await as('PATCH', path, { status: 'delivered' });
  await call('POST', '/reviews', review, cookie);
  assert.deepEqual((await call('GET', '/reviews')).body, []);
  const list = (await as('GET', '/admin/reviews')).body;
  assert.deepEqual(
    list.map((r: { verified: boolean }) => r.verified),
    [true, false, false],
  );
  const reply = 'Thank you, Ananya!';
  await as('PATCH', `/admin/reviews/${list[0].id}`, { status: 'published', reply });
  const [shown] = (await call('GET', '/reviews?product=velvet-oxblood')).body;
  assert.equal(shown.reply, reply);
  assert.equal((await as('PATCH', '/admin/reviews/nope', { status: 'hidden' })).status, 404);
  assert.equal((await as('DELETE', `/admin/reviews/${list[0].id}`)).status, 200);
  assert.equal((await as('DELETE', `/admin/reviews/${list[0].id}`)).status, 404);
  assert.deepEqual((await call('GET', '/reviews?product=velvet-oxblood')).body, []);
  assert.equal((await call('POST', '/reviews', { ...review, productSlug: 'nope' })).status, 400);
});

test('messages, returns, custom orders and the newsletter reach the team', async (t) => {
  const { call, admin, place } = await start(t);
  const as = await admin();
  const email = 'ananya@example.com';
  const contact = { name: 'Ananya Mehta', email, message: 'Do you ship to Goa?' };
  assert.equal((await call('POST', '/contact', contact)).status, 201);

  const { body: order } = await place();
  const wanted = { orderNumber: order.id, email, item: 'Velvet Oxblood', reason: 'damaged' };
  const early = await call('POST', '/returns', wanted);
  assert.equal(early.status, 409, 'not before it is sent');
  await as('PATCH', `/admin/orders/${order.id}`, { status: 'delivered' });
  const back = await call('POST', '/returns', wanted);
  assert.equal(back.status, 201, JSON.stringify(back.body));
  assert.match(back.body.reference, /^RET-[0-9A-Z]{7}$/);
  assert.match(back.body.message, /opening video and photos to care@veraah\.in/);
  assert.equal((await call('POST', '/returns', { ...wanted, email: 'x@example.com' })).status, 404);

  const custom = {
    measurements: '14, 11, 12, 11, 8 mm',
    designNotes: 'Ivory with fine gold lines',
    budget: 3500,
    name: 'Ananya Mehta',
    email,
    whatsapp: '9876543210',
  };
  const { body: asked } = await call('POST', '/custom-orders', custom);
  const path = `/admin/custom-requests/${asked.reference}`;
  assert.ok(
    (await as('PATCH', path, { quote: 5, makingDays: 5, message: 'Lovely idea, yes!' })).body.fields
      .quote,
  );
  for (const status of ['quoted', 'accepted']) {
    const message = 'We can do this.';
    assert.equal((await as('PATCH', path, { status, message })).status, 400, 'only with a price');
  }

  await call('POST', '/newsletter', { email });
  assert.equal((await call('POST', '/newsletter', { email })).status, 201);
  assert.equal((await as('GET', '/admin/newsletter')).body.length, 1);

  const messages = (await as('GET', '/admin/messages')).body;
  assert.deepEqual(
    messages.map((m: { kind: string }) => m.kind),
    ['return', 'contact'],
  );
  assert.equal((await as('GET', '/admin/summary')).body.openMessages, 2);
  await as('PATCH', `/admin/messages/${messages[0].id}`, { status: 'done' });
  assert.equal((await as('GET', '/admin/summary')).body.openMessages, 1);
});

test('problems with an order: cancel within a day, report damage within two, a lost parcel any time', async (t) => {
  const { admin, place, db } = await start(t);
  const as = await admin();
  const { body: order } = await place();
  const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);
  const report = (reason: string, hours: number) => () =>
    submitReturn(
      db,
      { orderNumber: order.id, email: order.customer.email, item: 'Velvet Oxblood', reason },
      later(hours),
    );
  assert.match(report('cancel', 23)().reference, /^RET-/);
  assert.throws(report('cancel', 25), /already making/);
  assert.throws(report('not-arrived', 25), /haven’t sent/);

  const path = `/admin/orders/${order.id}`;
  await as('PATCH', path, { status: 'shipped', courier: 'Delhivery', awb: 'DL1' });
  assert.throws(report('cancel', 1), /already been sent/);
  assert.match(report('wrong-item', 99)().reference, /^RET-/, 'not marked as delivered yet');
  await as('PATCH', path, { status: 'delivered' });
  assert.match(report('damaged', 47)().reference, /^RET-/);
  assert.throws(report('damaged', 49), /within 48 hours of delivery/);
  assert.match(report('not-arrived', 200)().reference, /^RET-/);
});

test('a product is deleted once no bundle holds it; its orders stay', async (t) => {
  const { call, admin, place, db } = await start(t);
  const as = await admin();
  const order = (await place()).body; // one Velvet Oxblood
  const refused = await as('DELETE', '/admin/products/velvet-oxblood');
  assert.equal(refused.status, 409);
  assert.match(refused.body.error, /The Bridal Trio, Evening Duo/);

  for (const slug of ['bridal-trio', 'evening-duo']) {
    assert.equal((await as('DELETE', `/admin/bundles/${slug}`)).status, 200);
    assert.equal((await call('GET', `/bundles/${slug}`)).status, 404);
  }
  assert.equal((await as('DELETE', '/admin/bundles/evening-duo')).status, 404);
  assert.equal((await as('DELETE', '/admin/products/velvet-oxblood')).status, 200);
  assert.equal((await as('DELETE', '/admin/products/velvet-oxblood')).status, 404);
  assert.equal((await call('GET', '/products/velvet-oxblood')).status, 404);
  assert.equal(db.prepare('SELECT 1 FROM variants WHERE id = ?').get(OXBLOOD), undefined);
  assert.equal((await place()).body.code, 'unavailable'); // still in someone's bag

  assert.equal((await as('GET', `/admin/orders/${order.id}`)).body.items[0].name, 'Velvet Oxblood');
  const cancel = await as('PATCH', `/admin/orders/${order.id}`, { status: 'refunded' });
  assert.equal(cancel.status, 200, JSON.stringify(cancel.body)); // no stock to put it back in
});

test('an emptied shop stays empty, and a new set can still be put on sale', async (t) => {
  const { admin, db } = await start(t);
  const as = await admin();
  const slugs = async (path: string) =>
    (await as('GET', path)).body.map((record: { slug: string }) => record.slug) as string[];
  for (const slug of await slugs('/admin/bundles')) await as('DELETE', `/admin/bundles/${slug}`);
  for (const slug of await slugs('/admin/products')) await as('DELETE', `/admin/products/${slug}`);
  assert.deepEqual(await slugs('/admin/products'), []);
  assert.equal(seedCatalogue(db), false, 'a restart must not bring them back, or fail');

  const draft: Product = (await as('POST', '/admin/products', {})).body;
  const images = [{ src: '/images/products/velvet-oxblood.svg', alt: 'x' }];
  const text = { name: 'Fresh Start', description: 'The first set of a new shop.', images };
  const saved = await as(
    'PUT',
    `/admin/products/${draft.slug}`,
    form(draft, { ...text, status: 'active' }),
  );
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
});

test('a new set gets an address and SKUs of its own after another was deleted', async (t) => {
  const { admin } = await start(t);
  const as = await admin();
  const draft = async (): Promise<Product> => {
    const made = await as('POST', '/admin/products', {});
    assert.equal(made.status, 201, JSON.stringify(made.body));
    return made.body;
  };
  const [first, second] = [await draft(), await draft()];
  assert.equal((await as('DELETE', `/admin/products/${first.slug}`)).status, 200);
  const third = await draft();
  assert.notEqual(third.slug, second.slug);
  const skus = [...second.variants, ...third.variants].map((v) => v.sku);
  assert.equal(new Set(skus).size, skus.length);
});

test('a new tool is counted, has one version, and can be put on sale and bought', async (t) => {
  const { admin, call, place } = await start(t);
  const as = await admin();
  const draft: Product = (await as('POST', '/admin/products', { category: 'tools' })).body;
  assert.deepEqual([draft.category, draft.eyebrow, draft.slug], ['tools', 'Tools', 'new-tool-1']);
  assert.equal(draft.variants.length, 1);
  assert.equal(draft.variants[0]!.stock, 0);
  assert.match(draft.variants[0]!.sku, /^VRH-[0-9A-F]{6}$/);
  const second: Product = (await as('POST', '/admin/products', { category: 'tools' })).body;
  assert.equal(second.slug, 'new-tool-2');
  assert.equal((await as('POST', '/admin/products', { category: 'hats' })).status, 400);

  const patch = {
    name: 'Nail File',
    description: 'A fine file for the edges.',
    images: [{ src: '/images/products/cuticle-pusher.svg', alt: 'x' }],
    details: { ...draft.details, inTheBox: 'Two nail files.' },
    status: 'active',
  };
  const saved = await as('PUT', `/admin/products/${draft.slug}`, form(draft, patch));
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const shown: Product = (await call('GET', '/products/nail-file')).body;
  assert.equal(shown.details.inTheBox, 'Two nail files.');

  const { id, price } = shown.variants[0]!;
  const item = pusher({ key: id, variantId: id, productSlug: 'nail-file', unitPrice: price });
  assert.equal((await place({ items: [item] })).status, 409, 'none in stock');
  await as('POST', `/admin/stock/${encodeURIComponent(id)}`, { stock: 1, from: 0 });
  assert.equal((await place({ items: [item] })).status, 201);
  assert.equal((await place({ items: [item] })).status, 409, 'the last one is sold');
});

test('variants are added and deleted one at a time, and the last one stays', async (t) => {
  const { call, admin } = await start(t);
  const as = await admin();
  const pearl = async () => (await call('GET', '/products/swan-lake-pearl')).body as Product;
  const add = (patch: object) =>
    as('POST', '/admin/products/swan-lake-pearl/variants', {
      shape: 'squoval',
      length: 'long',
      sizeSet: 'M',
      price: 1599,
      ...patch,
    });
  assert.deepEqual((await pearl()).lengths, ['short', 'medium']);
  const made = await add({});
  assert.equal(made.status, 201, JSON.stringify(made.body));
  assert.deepEqual((await pearl()).lengths, ['short', 'medium', 'long']);
  assert.deepEqual({ ...(await pearl()).variants.at(-1), stock: 0 }, made.body);
  assert.equal((await add({})).status, 409);
  const square = await add({ shape: 'square' });
  assert.equal(square.status, 201);
  assert.notEqual(square.body.sku, made.body.sku); // both shapes start with an S
  assert.ok((await add({ sizeSet: 'S', price: 0 })).body.fields.price);
  const tool = { shape: 'oval', length: 'short', sizeSet: 'S', price: 99 };
  assert.equal((await as('POST', '/admin/products/cuticle-pusher/variants', tool)).status, 400);

  const remove = (id: string) => as('DELETE', `/admin/variants/${encodeURIComponent(id)}`);
  assert.equal((await remove(square.body.id)).status, 200);
  assert.equal((await remove(made.body.id)).status, 200);
  assert.deepEqual((await pearl()).lengths, ['short', 'medium']);
  assert.equal((await remove(made.body.id)).status, 404);
  const answers = [];
  for (const { id } of (await pearl()).variants) answers.push(await remove(id));
  assert.match(answers.find((a) => a.status !== 200)!.body.error, /bundle/);
  for (const slug of ['bridal-trio', 'soft-atelier-duo']) {
    await as('DELETE', `/admin/bundles/${slug}`);
  }
  for (const { id } of (await pearl()).variants.slice(1)) await remove(id);
  const last = await remove((await pearl()).variants[0]!.id);
  assert.equal(last.status, 409);
  assert.match(last.body.error, /last variant/);
  assert.equal((await pearl()).variants.length, 1);
});

test('colours and finishes are added, used, and deleted only when nothing uses them', async (t) => {
  const { call, admin } = await start(t);
  const as = await admin();
  const silk: Product = (await call('GET', '/products/champagne-silk')).body;
  const paint = (colorFamily: string) =>
    as('PUT', '/admin/products/champagne-silk', form(silk, { colorFamily, status: 'active' }));

  assert.ok((await paint('mint-green')).body.fields.colorFamily);
  const added = await as('POST', '/admin/options/colour', { name: ' Mint Green ' });
  assert.equal(added.status, 201);
  assert.equal(added.body.colour.at(-1), 'mint-green');
  assert.equal((await as('POST', '/admin/options/colour', { name: 'mint green' })).status, 409);
  assert.ok((await as('POST', '/admin/options/colour', { name: '!!' })).body.fields.name);
  assert.equal((await as('POST', '/admin/options/smell', { name: 'rose' })).status, 400);
  assert.equal((await paint('mint-green')).status, 200);
  const shown = productSchema.parse((await call('GET', '/products/champagne-silk')).body);
  assert.equal(shown.colorFamily, 'mint-green');

  const inUse = await as('DELETE', '/admin/options/colour/mint-green');
  assert.equal(inUse.status, 409);
  assert.match(inUse.body.error, /Champagne Silk/);
  await paint('champagne');
  assert.equal((await as('DELETE', '/admin/options/colour/mint-green')).status, 200);
  assert.equal((await as('DELETE', '/admin/options/colour/mint-green')).status, 404);
  assert.ok(!(await as('GET', '/admin/options')).body.colour.includes('mint-green'));
});

test('shapes are added, used for a new set and a variant, and deleted only when nothing uses them', async (t) => {
  const { call, admin } = await start(t);
  const as = await admin();
  const shapes = async () => (await as('GET', '/admin/options')).body.shape as string[];
  assert.deepEqual(await shapes(), ['almond', 'coffin', 'oval', 'square', 'squoval', 'stiletto']);

  assert.ok((await as('POST', '/admin/products', { shapes: ['ballerina'] })).body.fields.shapes);
  const added = await as('POST', '/admin/options/shape', { name: 'Ballerina' });
  assert.equal(added.status, 201);
  assert.equal(added.body.shape.at(-1), 'ballerina');
  assert.equal((await as('POST', '/admin/options/shape', { name: 'ballerina' })).status, 409);

  const made = await as('POST', '/admin/products', { shapes: ['ballerina'], lengths: ['short'] });
  assert.equal(made.status, 201);
  assert.ok(made.body.variants.every((v: { shape: string }) => v.shape === 'ballerina'));
  const inUse = await as('DELETE', '/admin/options/shape/ballerina');
  assert.equal(inUse.status, 409);
  assert.match(inUse.body.error, /Untitled set/);
  assert.equal((await as('DELETE', `/admin/products/${made.body.slug}`)).status, 200);

  // A variant alone holds on to its shape too.
  const silk = (await call('GET', '/products/champagne-silk')).body as Product;
  const variant = { shape: 'ballerina', length: silk.lengths[0], sizeSet: 'M', price: 1599 };
  assert.equal((await as('POST', '/admin/products/champagne-silk/variants', variant)).status, 201);
  assert.equal((await as('DELETE', '/admin/options/shape/ballerina')).status, 409);
  const shown = (await call('GET', '/products/champagne-silk')).body as Product;
  const id = shown.variants.find((v) => v.shape === 'ballerina')!.id;
  assert.equal((await as('DELETE', `/admin/variants/${id}`)).status, 200);
  assert.equal((await as('DELETE', '/admin/options/shape/ballerina')).status, 200);
  const gone = { ...variant, shape: 'ballerina' };
  const refused = await as('POST', '/admin/products/champagne-silk/variants', gone);
  assert.ok(refused.body.fields.shape);
  // Stiletto is there for every shop, and a new set starts with the first two shapes.
  assert.ok((await shapes()).includes('stiletto'));
  const plain = await as('POST', '/admin/products', {});
  assert.deepEqual(plain.body.shapes, ['almond', 'coffin']);
});

test('collections are made, changed and deleted; their products stay', async (t) => {
  const { call, admin } = await start(t);
  const as = await admin();
  const collection = {
    title: 'Monsoon Rosé',
    mood: 'Cool & rainy',
    description: 'Greens and greys for the rainy months.',
    story: 'It began on a wet afternoon in July.',
    image: { src: '/images/collections/evening-oxblood.svg', alt: 'Green nails' },
  };
  const made = await as('POST', '/admin/collections', collection);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  assert.deepEqual([made.body.slug, made.body.index], ['monsoon-rose', 4]);
  const outside = { src: 'https://cdn.example.com/a.jpg', alt: 'x' };
  const bad = await as('POST', '/admin/collections', { ...collection, image: outside });
  assert.ok(bad.body.fields['image.src']);

  const silk: Product = (await call('GET', '/products/champagne-silk')).body;
  const move = (to: string) =>
    as('PUT', '/admin/products/champagne-silk', form(silk, { collection: to, status: 'active' }));
  assert.ok((await move('nope')).body.fields.collection);
  assert.equal((await move('monsoon-rose')).status, 200);
  const renamed = { ...collection, title: 'Rainy Days' };
  assert.equal((await as('PUT', '/admin/collections/monsoon-rose', renamed)).status, 200);
  assert.equal((await call('GET', '/collections/monsoon-rose')).body.title, 'Rainy Days');

  assert.equal((await as('DELETE', '/admin/collections/evening-oxblood')).status, 200);
  assert.equal((await as('DELETE', '/admin/collections/evening-oxblood')).status, 404);
  assert.equal((await as('DELETE', '/admin/collections/monsoon-rose')).status, 200);
  const left = (await call('GET', '/collections')).body;
  assert.deepEqual(
    left.map((c: { index: number }) => c.index),
    [1, 2],
  );
  const products = z.array(productSchema).parse((await call('GET', '/products')).body);
  assert.equal(products.length, 10);
  assert.ok(products.every((p) => !p.collectionSlugs.some((c) => /monsoon|evening/.test(c))));
});

test('an uploaded photo becomes a WebP, is kept once, shown to everyone, and can only be a JPG from the admin', async (t) => {
  const { admin, base, call, db, shopper } = await start(t);
  const body = { jpeg: await jpgOf(1200) };
  assert.equal((await call('POST', '/admin/photos', body)).status, 401);
  assert.equal((await call('POST', '/admin/photos', body, await shopper())).status, 403);

  const as = await admin();
  const saved = await as('POST', '/admin/photos', body);
  assert.equal(saved.status, 201);
  assert.match(saved.body.src, /^\/photos\/[0-9a-f]{32}\.webp$/);
  assert.equal((await as('POST', '/admin/photos', body)).body.src, saved.body.src);
  assert.equal(db.prepare('SELECT count(*) AS n FROM photos').get()!.n, 1);

  const shown = await fetch(base + saved.body.src.replace('.webp', ''));
  assert.equal(shown.headers.get('content-type'), 'image/webp');
  assert.match(shown.headers.get('cache-control')!, /immutable/);
  const { format, width } = await sharp(await shown.arrayBuffer()).metadata();
  assert.deepEqual({ format, width }, { format: 'webp', width: 1200 });
  assert.equal((await fetch(`${base}/photos/nope`)).status, 404);

  const svg = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
  const broken = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64');
  const unpacksToTooMuch = await jpgOf(2001);
  for (const jpeg of [svg, broken, unpacksToTooMuch, '', 'not base64!', undefined]) {
    assert.equal((await as('POST', '/admin/photos', { jpeg })).status, 400, String(jpeg));
  }
  const huge = Buffer.alloc(2_300_000, 0xff).toString('base64');
  assert.equal((await as('POST', '/admin/photos', { jpeg: huge })).status, 413);
  // Every other address still takes only a little.
  assert.equal((await as('POST', '/admin/products', { x: 'x'.repeat(100_001) })).status, 413);
});

test('the signature: only the admin changes it, and only the admin and a bill show it', async (t) => {
  const { admin, base, call, place, shopper } = await start(t);
  const jpeg = await jpgOf();
  const buyer = await shopper();
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const body = method === 'PUT' ? { jpeg } : undefined;
    assert.equal((await call(method, '/admin/signature', body)).status, 401, method);
    assert.equal((await call(method, '/admin/signature', body, buyer)).status, 403, method);
  }

  const as = await admin();
  assert.deepEqual((await as('GET', '/admin/signature')).body, { signature: null });
  const svg = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
  assert.equal((await as('PUT', '/admin/signature', { jpeg: svg })).status, 400);
  assert.equal((await as('PUT', '/admin/signature', { jpeg })).status, 200);
  assert.equal((await as('PUT', '/admin/signature', { jpeg })).status, 200, 'replaces the old one');
  const { signature } = (await as('GET', '/admin/signature')).body;
  assert.match(signature, /^data:image\/webp;base64,UklGR/);

  const { body: order } = await place();
  const billOf = async () => (await call('POST', '/bill', { token: order.billToken })).body;
  assert.equal((await billOf()).signature, signature);
  assert.ok(!(await (await fetch(`${base}/settings`)).text()).includes(signature));

  assert.equal((await as('DELETE', '/admin/signature')).status, 200);
  assert.equal((await billOf()).signature, null);
});
