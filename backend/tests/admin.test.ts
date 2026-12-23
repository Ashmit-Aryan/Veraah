/** The admin's changes: who may make them, what is refused, and that the shop shows them at once. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productSchema, type Product } from '@/lib/schemas';
import { routesFor } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config.ts';
import { eveningDuo, OXBLOOD, oxblood, start } from './helpers.ts';

const config: Config = { ...loadConfig({}), payments: 'off' };

/** The product editor's fields for a product, as the admin's form sends them. */
const form = (p: Product & { status: string }, patch: object = {}) => ({
  name: p.name,
  slug: p.slug,
  description: p.description,
  price: p.price,
  status: p.status,
  collection: p.collectionSlugs[0] ?? '',
  metaTitle: '',
  metaDescription: '',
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
      '/contact',
      '/custom-orders',
      '/newsletter',
      '/notify-me',
      '/orders',
      '/orders/track',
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
  assert.ok((await save({ slug: 'swan-lake-pearl' })).body.fields.slug);
  assert.equal((await as('PUT', '/admin/products/nope', form(product))).status, 404);
});

test('a changed address: the old one still finds the product, and nobody else can take it', async (t) => {
  const { call, admin } = await start(t);
  const as = await admin();
  const find = async (slug: string) =>
    (await as('GET', '/admin/products')).body.find((p: Product) => p.slug === slug);
  const move = async (from: string, to: string) =>
    as('PUT', `/admin/products/${from}`, form(await find(from), { slug: to }));

  assert.equal((await move('velvet-oxblood', 'velvet-red')).status, 200);
  assert.equal((await move('velvet-red', 'velvet-wine')).status, 200);
  for (const slug of ['velvet-oxblood', 'velvet-red', 'velvet-wine']) {
    assert.equal((await call('GET', `/products/${slug}`)).body.slug, 'velvet-wine');
  }
  assert.ok((await move('swan-lake-pearl', 'velvet-red')).body.fields.slug);

  const { body: back } = await move('velvet-wine', 'velvet-oxblood');
  assert.deepEqual(back.formerSlugs, ['velvet-red', 'velvet-wine']);
});

test('a new product stays out of the shop until it is complete, then sells', async (t) => {
  const { call, admin, place } = await start(t);
  const as = await admin();
  const made = await as('POST', '/admin/products', { shapes: ['oval'], lengths: ['short'] });
  assert.equal(made.status, 201);
  const draft: Product & { status: string } = made.body;
  assert.equal(draft.variants.length, 4);
  assert.equal((await call('GET', `/products/${draft.slug}`)).status, 404);
  assert.notEqual((await as('POST', '/admin/products', {})).body.slug, draft.slug);

  const text = {
    name: 'Monsoon Jade',
    slug: 'monsoon-jade',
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
  assert.equal((await place({ items })).body.code, 'sold-out');
  await as('POST', `/admin/stock/${encodeURIComponent(variant.id)}`, { stock: 1 });
  assert.equal((await place({ items })).status, 201);
});

test('stock: a sale made meanwhile is not overwritten, and changes are logged', async (t) => {
  const { call, admin, place, stockOf, db } = await start(t);
  const as = await admin();
  const path = `/admin/stock/${encodeURIComponent(OXBLOOD)}`;
  await place();
  const late = await as('POST', path, { from: 12, stock: 20 });
  assert.equal(late.status, 409);
  assert.equal(late.body.stock, 11);
  assert.equal(stockOf(OXBLOOD), 11);
  assert.equal((await as('POST', path, { from: 11, stock: 0 })).body.stock, 0);
  assert.equal((await as('POST', path, { stock: -1 })).status, 400);
  assert.equal((await as('POST', '/admin/stock/nope', { stock: 1 })).status, 404);

  const alert = { productSlug: 'velvet-oxblood', variantId: OXBLOOD, email: 'Rhea@example.com' };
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
  assert.match(log[0].label, /^Velvet Oxblood · /);
});

test('people waiting for a set hear about it when it is restocked while off sale', async (t) => {
  const { call, admin, setStock, db } = await start(t);
  const as = await admin();
  setStock(OXBLOOD, 0);
  const alert = { productSlug: 'velvet-oxblood', variantId: OXBLOOD, email: 'rhea@example.com' };
  await call('POST', '/notify-me', alert);
  const product = (await as('GET', '/admin/products')).body.find(
    (p: Product) => p.slug === 'velvet-oxblood',
  );
  const save = (status: string) =>
    as('PUT', '/admin/products/velvet-oxblood', form(product, { status }));
  const told = () => db.prepare("SELECT 1 FROM outbox WHERE subject LIKE '%back in stock'").all();
  await save('draft');
  await as('POST', `/admin/stock/${encodeURIComponent(OXBLOOD)}`, { stock: 9 });
  assert.equal(told().length, 0, 'not while it can’t be bought');
  await save('active');
  await save('active');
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

test('settings change what the shop says and charges, and nonsense is refused', async (t) => {
  const { call, admin, place } = await start(t);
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
  await refused({ shipping: { ...shipping, codFee: -5 } }, 'shipping.codFee');
  const standardEtaDays = { min: 9, max: 2 };
  await refused({ shipping: { ...shipping, standardEtaDays } }, 'shipping.standardEtaDays.max');
  const instagramUrl = 'javascript:alert(1)';
  await refused({ contact: { ...settings.contact, instagramUrl } }, 'contact.instagramUrl');
  assert.equal((await call('GET', '/settings')).body.shipping.codFee, 50);
});

test('bundles are built, edited, priced and taken off sale by the admin', async (t) => {
  const { call, admin, place, stockOf } = await start(t);
  const as = await admin();
  const pick = async (slug: string, qty: number) => {
    const { variants } = (await call('GET', `/products/${slug}`)).body as Product;
    const { id, price, shape, length, sizeSet } = variants[0]!;
    return { id, price, item: { productSlug: slug, shape, length, sizeSet, qty } };
  };
  const [pearl, silk] = [await pick('swan-lake-pearl', 2), await pick('champagne-silk', 1)];
  const worth = pearl.price * 2 + silk.price;
  const bundle = {
    slug: 'wedding-guest',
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
  const stock = [stockOf(pearl.id), stockOf(silk.id)];
  assert.equal((await place({ items: [line] })).status, 201);
  assert.deepEqual([stockOf(pearl.id), stockOf(silk.id)], [stock[0]! - 2, stock[1]! - 1]);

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

  const refused = async (patch: object, field: string, status = 400) => {
    const answer = await as('POST', '/admin/bundles', { ...bundle, slug: 'other', ...patch });
    assert.equal(answer.status, status, JSON.stringify(answer.body));
    assert.ok(field in answer.body.fields, JSON.stringify(answer.body));
  };
  await refused({ slug: 'wedding-guest' }, 'slug', 409);
  await refused({ price: worth }, 'price');
  await refused({ image: { src: 'https://cdn.example.com/a.jpg', alt: 'x' } }, 'image.src');
  await refused({ items: [pearl.item] }, 'items');
  await refused({ items: [pearl.item, pearl.item] }, 'items');
  await refused({ items: [pearl.item, { ...silk.item, productSlug: 'nope' }] }, 'items.1');
  assert.equal((await as('PATCH', '/admin/bundles/nope', { price: 1999 })).status, 404);
});

test('an order goes from new to delivered; what the shopper sees follows', async (t) => {
  const { call, admin, place, db } = await start(t);
  const as = await admin();
  const { body: order } = await place({ paymentMethod: 'cod', notes: 'Ring the bell' });
  const path = `/admin/orders/${order.id}`;
  const patch = (body: object) => as('PATCH', path, body);
  assert.match((await as('GET', path)).body.notes, /Ring the bell/);

  assert.ok((await patch({ status: 'shipped' })).body.fields.awb);
  assert.ok((await patch({ status: 'refunded' })).body.fields.status, 'nothing was paid yet');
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

test('a delivered order can’t be cancelled, and cash counts as paid only while it is delivered', async (t) => {
  const { admin, place, db } = await start(t);
  const as = await admin();
  const { body: order } = await place({ paymentMethod: 'cod' });
  const patch = (status: string) =>
    as('PATCH', `/admin/orders/${order.id}`, { status, courier: 'Delhivery', awb: 'DL1' });
  await patch('shipped');
  assert.equal((await patch('delivered')).body.paymentStatus, 'paid');
  const refused = await patch('cancelled');
  assert.equal(refused.status, 400);
  assert.match(refused.body.fields.status, /delivered/);

  // Marked delivered by mistake: the courier never got the cash, so there is nothing to refund.
  assert.equal((await patch('shipped')).body.paymentStatus, 'pending');
  assert.ok((await patch('refunded')).body.fields.status);
  assert.equal((await patch('cancelled')).status, 200, 'refused at the door');
  const { body } = db.prepare('SELECT body FROM outbox ORDER BY id DESC').get() as { body: string };
  assert.match(body, /has been cancelled/);
  assert.doesNotMatch(body, /won’t be sent/, 'it was sent');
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
  const { body: order } = await place();
  const patch = (status: string) => as('PATCH', `/admin/orders/${order.id}`, { status });
  assert.match((await patch('cancelled')).body.fields.status, /Issue refund/, 'it is paid');
  assert.equal(stockOf(OXBLOOD), 11);

  const answers = await Promise.all([patch('refunded'), patch('refunded')]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409]);
  assert.equal((await patch('refunded')).status, 200);
  assert.deepEqual(refunds, [['pay_1', order.total]]);
  assert.equal(stockOf(OXBLOOD), 12);
  assert.ok((await patch('new')).body.fields.status, 'its stock may be sold already');

  const { body: sent } = await place();
  const path = `/admin/orders/${sent.id}`;
  await as('PATCH', path, { status: 'shipped', courier: 'Delhivery', awb: 'DL1' });
  assert.equal((await as('PATCH', path, { status: 'refunded' })).body.paymentStatus, 'refunded');
  assert.equal(stockOf(OXBLOOD), 11, 'it has left; the team counts it in when it comes back');
});

test('what was sent never goes back into stock by itself, even if the status is moved back', async (t) => {
  const { admin, place, stockOf } = await start(t);
  const as = await admin();
  for (const [paymentMethod, sent, closed, left] of [
    ['cod', 'shipped', 'cancelled', 11],
    ['upi', 'delivered', 'refunded', 10],
  ] as const) {
    const { body: order } = await place({ paymentMethod });
    for (const status of [sent, 'packed', closed]) {
      const change = { status, courier: 'Delhivery', awb: 'DL1' };
      assert.equal((await as('PATCH', `/admin/orders/${order.id}`, change)).status, 200);
    }
    assert.equal(stockOf(OXBLOOD), left);
  }
});

test('cash is paid back by hand, and the email says so', async (t) => {
  const { admin, place, db } = await start(t);
  const as = await admin();
  const lastEmail = () =>
    (db.prepare('SELECT body FROM outbox ORDER BY id DESC').get() as { body: string }).body;
  const { body: cash } = await place({ paymentMethod: 'cod' });
  await as('PATCH', `/admin/orders/${cash.id}`, { status: 'delivered' });
  await as('PATCH', `/admin/orders/${cash.id}`, { status: 'refunded' });
  assert.match(lastEmail(), /write to you to arrange/);
  assert.doesNotMatch(lastEmail(), /have refunded/);
  const { body: online } = await place();
  await as('PATCH', `/admin/orders/${online.id}`, { status: 'refunded' });
  assert.match(lastEmail(), /have refunded ₹1,378/);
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
  assert.deepEqual(await ids(''), ['VRH-2051', 'VRH-2050', 'VRH-2049']);
  assert.deepEqual(await ids('q=rhea&status=new'), ['VRH-2050', 'VRH-2049']);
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
  assert.equal(customers[0].spend, 1378 * 2);

  const summary = (await as('GET', '/admin/summary?days=7')).body;
  assert.equal(summary.revenue, 1378 * 3);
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
  assert.equal((await call('POST', '/reviews', { ...review, productSlug: 'nope' })).status, 400);
});

test('messages, returns, custom orders and the newsletter reach the team', async (t) => {
  const { call, admin, place, db } = await start(t);
  const as = await admin();
  const email = 'ananya@example.com';
  const contact = { name: 'Ananya Mehta', email, message: 'Do you ship to Goa?' };
  assert.equal((await call('POST', '/contact', contact)).status, 201);

  const { body: order } = await place();
  const wanted = {
    orderNumber: order.id,
    email,
    item: 'Velvet Oxblood',
    resolution: 'refund',
    reason: 'wrong-size',
  };
  const early = await call('POST', '/returns', wanted);
  assert.equal(early.status, 409, 'not before it is delivered');
  assert.match(early.body.error, /once it is delivered/);
  await as('PATCH', `/admin/orders/${order.id}`, { status: 'delivered' });
  const back = await call('POST', '/returns', wanted);
  assert.equal(back.status, 201, JSON.stringify(back.body));
  assert.match(back.body.reference, /^RET-[0-9A-Z]{7}$/);
  assert.equal((await call('POST', '/returns', { ...wanted, email: 'x@example.com' })).status, 404);

  const custom = {
    measurements: '14, 11, 12, 11, 8 mm',
    designNotes: 'Ivory with fine gold lines',
    budget: '₹2,500–₹3,500',
    name: 'Ananya Mehta',
    email,
  };
  const { body: asked } = await call('POST', '/custom-orders', custom);
  const path = `/admin/custom-requests/${asked.reference}`;
  assert.ok(
    (await as('PATCH', path, { quote: 5, message: 'Lovely idea, yes!' })).body.fields.quote,
  );
  assert.equal(
    (await as('PATCH', path, { status: 'quoted' })).status,
    400,
    'a quote needs a price',
  );
  const quoted = await as('PATCH', path, { quote: 2800, message: 'We can do this by Friday.' });
  assert.equal(quoted.body.status, 'quoted');
  assert.equal(quoted.body.quote, 2800);
  assert.equal((await as('PATCH', path, { status: 'accepted' })).body.quote, 2800);
  const { body: quote } = db.prepare('SELECT body FROM outbox ORDER BY id DESC').get() as {
    body: string;
  };
  assert.match(quote, /₹2,800/);
  assert.doesNotMatch(quote, /Ananya/, 'a name typed by a stranger stays out of our emails');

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
