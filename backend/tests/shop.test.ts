/** The read routes, checked with the shop's own schemas: what it would refuse, fails here. */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { z } from 'zod';
import { bundles } from '@/data/bundles';
import { collections } from '@/data/collections';
import { products } from '@/data/products';
import {
  bundleSchema,
  collectionSchema,
  productSchema,
  reviewSchema,
  settingsSchema,
} from '@/lib/schemas';
import { routesFor } from '../src/app.ts';
import { allOptions, allProducts } from '../src/catalogue.ts';
import { loadConfig } from '../src/config.ts';
import { allCustomRequests, readCustomRequest } from '../src/custom.ts';
import { openDb, run, tx } from '../src/db.ts';
import { seedCatalogue, seedDemo, seedShop } from '../src/seed.ts';
import { getSettings } from '../src/settings.ts';
import { SHOP, start } from './helpers.ts';

test('the catalogue arrives exactly as the shop knows it', async (t) => {
  const { call } = await start(t);
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

  const list = await call('GET', '/products');
  assert.equal(list.status, 200);
  const { publishedAt } = list.body[0];
  assert.ok(publishedAt);
  assert.deepEqual(
    z.array(productSchema).parse(list.body),
    plain(
      products.map((product) => ({
        ...product,
        publishedAt, // all put on sale when the database was filled
        // Nail sets are made to order: the count says only whether they are sold out.
        variants: product.variants.map((v) =>
          product.category === 'sets' ? { ...v, stock: product.soldOut ? 0 : 1000 } : v,
        ),
      })),
    ),
  );
  assert.deepEqual(
    z.array(collectionSchema).parse((await call('GET', '/collections')).body),
    plain(collections),
  );
  assert.deepEqual(
    z.array(bundleSchema).parse((await call('GET', '/bundles')).body),
    plain(bundles),
  );

  const one = await call('GET', '/products/velvet-oxblood/'); // with or without the last slash
  assert.equal(productSchema.parse(one.body).slug, 'velvet-oxblood');
  assert.equal((await call('GET', '/bundles/evening-duo')).body.price, 2149);
  assert.equal((await call('GET', '/collections/french-atelier')).status, 200);
});

test('settings have what the shop needs', async (t) => {
  const { call } = await start(t);
  const settings = (await call('GET', '/settings')).body;
  assert.equal(settings.shipping.freeShippingThreshold, 1499);
  assert.equal(settings.contact.supportEmail, 'care@veraah.in');
  assert.equal('wordmark' in settings.contact, false);
  assert.deepEqual(settings.payments, {
    methods: ['upi', 'card', 'wallet'],
    demo: true,
    byHand: false,
    giftCards: true,
  });

  const off = await start(t, {
    config: { shopOrigins: [SHOP], trustProxy: false, secureCookies: false, payments: 'off' },
  });
  const { payments } = (await off.call('GET', '/settings')).body;
  assert.deepEqual(payments, { methods: [], demo: false, byHand: false, giftCards: false });
});

test('a new shop has no made-up reviews; the demo ones only show when published', async (t) => {
  const { call, db } = await start(t);
  assert.deepEqual((await call('GET', '/reviews')).body, []);
  seedDemo(db);
  const all = z.array(reviewSchema).parse((await call('GET', '/reviews')).body);
  assert.equal(all.length, 6);
  assert.ok(all.every((r) => r.status === 'published'));
  assert.deepEqual(
    all.map((r) => r.createdAt),
    all
      .map((r) => r.createdAt)
      .toSorted()
      .toReversed(),
  );
  const own = (await call('GET', '/reviews?product=velvet-oxblood')).body;
  assert.ok(
    own.length > 0 && own.every((r: { productSlug: string }) => r.productSlug === 'velvet-oxblood'),
  );
  assert.throws(() => seedDemo(db), /already has/);
});

test('a product off sale leaves the shop, and takes the bundles that need it along', async (t) => {
  const { call, db } = await start(t);
  run(db, "UPDATE products SET status = 'draft' WHERE slug = 'velvet-oxblood'");
  assert.equal((await call('GET', '/products/velvet-oxblood')).status, 404);
  assert.equal((await call('GET', '/products')).body.length, products.length - 1);
  assert.equal((await call('GET', '/bundles/evening-duo')).status, 404);
});

test('no open address gives away the promo codes', async (t) => {
  const { call, db } = await start(t);
  const open = Object.keys(routesFor({ db, config: loadConfig({}) }))
    .map((key) => key.split(' '))
    .filter(([method, path]) => method === 'GET' && !path!.startsWith('/admin'));
  assert.ok(open.length > 8);
  for (const [, path] of [...open, ['GET', '/pricing-rules']]) {
    assert.doesNotMatch(JSON.stringify((await call('GET', path!)).body), /VERAAH10/, path);
  }
});

test('what does not exist, and what is not allowed, is said clearly', async (t) => {
  const { call } = await start(t);
  assert.deepEqual((await call('GET', '/products/nope')).body, { error: 'Not found.' });
  assert.equal((await call('GET', '/nope')).status, 404);
  assert.equal((await call('GET', '/products/%ZZ')).status, 400);
  assert.equal((await call('DELETE', '/products')).status, 405);
  assert.equal((await call('GET', '/admin/orders')).status, 401);
  assert.equal((await call('GET', '/admin/nope')).status, 401); // not even whether it exists
  assert.equal((await call('GET', '/account/orders')).status, 401);
  const head = await call('HEAD', '/products');
  assert.equal(head.status, 200);
  assert.equal(head.body, undefined);
});

test('only the shop may use the backend from a browser', async (t) => {
  const { call } = await start(t);
  const ours = await call('GET', '/products', undefined, { Origin: SHOP });
  assert.equal(ours.headers.get('access-control-allow-origin'), SHOP);
  assert.equal(ours.headers.get('access-control-allow-credentials'), 'true');
  for (const Origin of ['https://evil.example', 'null', `${SHOP}.evil.example`]) {
    const theirs = await call('POST', '/quote', {}, { Origin });
    assert.equal(theirs.status, 403);
    assert.equal(theirs.headers.get('access-control-allow-origin'), null);
  }
  const preflight = await call('OPTIONS', '/orders', undefined, { Origin: SHOP });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /Idempotency-Key/);
});

test('bad bodies are refused without details of the server', async (t) => {
  const { base, call } = await start(t);
  const send = (body: string, type = 'application/json') =>
    fetch(`${base}/quote`, { method: 'POST', body, headers: { 'Content-Type': type } });
  assert.equal((await send('{broken')).status, 400);
  assert.equal((await send('items=1', 'application/x-www-form-urlencoded')).status, 415);
  assert.equal((await send(`"${'x'.repeat(200_000)}"`)).status, 413);
  const empty = await call('POST', '/quote', { items: [] });
  assert.equal(empty.status, 400);
  assert.deepEqual(empty.body, {
    error: 'Your bag is empty',
    fields: { items: 'Your bag is empty' },
  });
});

test('an address that is not a valid path does not stop the server', async (t) => {
  const { base, call } = await start(t);
  const status = await new Promise((resolve, reject) => {
    const { hostname, port } = new URL(base);
    request({ hostname, port, path: '//' }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on('error', reject)
      .end();
  });
  assert.equal(status, 400);
  assert.equal((await call('GET', '/health')).body.ok, true);
});

test('a surprise inside the server answers 500 and keeps its details to itself', async (t) => {
  const { call, db } = await start(t);
  const seen = t.mock.method(console, 'error', () => {});
  run(db, "UPDATE products SET data = '{broken'");
  const { status, body } = await call('GET', '/products');
  assert.equal(status, 500);
  assert.deepEqual(body, { error: 'Something went wrong. Please try again.' });
  assert.equal(seen.mock.callCount(), 1);
});

test('a database from before the admin’s own colours and announcement still works', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'veraah-backend-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'shop.db');
  let db = openDb(file);
  seedCatalogue(db);
  run(db, "UPDATE products SET price = 1777 WHERE slug = 'velvet-oxblood'");
  // Back to how the first version left it.
  run(db, "UPDATE settings SET data = json_remove(data, '$.announcement')");
  db.exec('DROP TABLE options; DROP TABLE photos; DROP TABLE posts; DROP TABLE lists');
  db.exec('DROP TABLE letter_sends; DROP TABLE letters; DROP INDEX newsletter_token');
  db.exec('ALTER TABLE newsletter DROP COLUMN token');
  db.exec(
    "INSERT INTO newsletter VALUES ('a@example.com', '2026-01-01'), ('b@example.com', '2026-01-01')",
  );
  db.exec('DROP TABLE signature; DROP INDEX orders_bill');
  db.exec('DROP TABLE custom_messages; DROP INDEX custom_requests_token');
  for (const column of ['token', 'making_days', 'unread_team', 'unread_customer']) {
    db.exec(`ALTER TABLE custom_requests DROP COLUMN ${column}`);
  }
  db.exec("ALTER TABLE custom_requests ADD COLUMN message TEXT NOT NULL DEFAULT ''");
  db.exec('DROP INDEX orders_custom_request; ALTER TABLE orders DROP COLUMN custom_request');
  for (const [id, message] of [
    ['CUS-1', 'Yes, by Friday.'],
    ['CUS-2', ''],
  ]) {
    run(
      db,
      `INSERT INTO custom_requests (id, created_at, status, quote, message, data)
       VALUES (?, '2026-01-01T00:00:00.000Z', 'quoted', 2800, ?, '{}')`,
      id!,
      message!,
    );
  }
  for (const number of [1001, 1002]) {
    run(
      db,
      `INSERT INTO orders (number, email, created_at, payment_method, data)
       VALUES (?, 'a@example.com', '2026-01-01', 'upi', '{"total":1299}')`,
      number,
    );
  }
  db.exec('DROP INDEX orders_utr');
  for (const column of ['booked_awb', 'pickup', 'parcel_problem', 'pay_by', 'refused_utr']) {
    db.exec(`ALTER TABLE orders DROP COLUMN ${column}`);
  }
  db.exec('ALTER TABLE products DROP COLUMN published_at');
  db.exec('ALTER TABLE bundles DROP COLUMN published_at');
  db.exec('PRAGMA user_version = 1');
  db.close();

  db = openDb(file);
  assert.equal(allProducts(db).find((p) => p.slug === 'velvet-oxblood')!.price, 1777);
  const { colour, finish } = allOptions(db);
  assert.ok(
    allProducts(db).every((p) => colour.includes(p.colorFamily) && finish.includes(p.finish)),
  );
  assert.deepEqual(settingsSchema.parse(getSettings(db)).announcement, {
    show: true,
    messages: [],
  });
  const tokens = db
    .prepare('SELECT DISTINCT token FROM newsletter')
    .all()
    .map((row) => row.token);
  assert.equal(tokens.length, 2, 'who joined before can stop the newsletter too');
  assert.ok(tokens.every((token) => /^[0-9a-f]{32}$/.test(String(token))));
  const bills = db
    .prepare(
      "SELECT DISTINCT data ->> 'billToken' AS token FROM orders WHERE data ->> 'total' = 1299",
    )
    .all()
    .map((row) => row.token);
  assert.equal(bills.length, 2, 'older orders get a bill of their own too');
  assert.ok(bills.every((token) => /^[0-9a-f]{32}$/.test(String(token))));
  const asked = allCustomRequests(db);
  assert.deepEqual(
    asked.map(({ id, status, quote }) => [id, status, quote]).sort(),
    [
      ['CUS-1', 'quoted', 2800],
      ['CUS-2', 'quoted', 2800],
    ],
    'older custom requests are kept',
  );
  assert.deepEqual(
    readCustomRequest(db, 'CUS-1').messages.map(({ sender, text }) => [sender, text]),
    [['team', 'Yes, by Friday.']],
    'and so is what the shop wrote',
  );
  assert.deepEqual(readCustomRequest(db, 'CUS-2').messages, []);
  const links = db.prepare('SELECT DISTINCT token FROM custom_requests').all();
  assert.equal(links.length, 2);
  db.close();
});

test('a real shop opens without the made-up catalogue', async (t) => {
  const db = openDb(':memory:');
  assert.equal(seedShop(db), true);
  const { call, admin } = await start(t, { db });
  assert.deepEqual((await call('GET', '/products')).body, []);
  assert.deepEqual((await call('GET', '/collections')).body, []);
  assert.deepEqual((await call('GET', '/bundles')).body, []);
  const none = {
    collections: false,
    bundles: false,
    bestsellers: false,
    sale: false,
    journal: false,
    lookbook: false,
  };
  assert.deepEqual((await call('GET', '/settings')).body.has, none, 'no links to empty pages');

  const [kit, ...others] = allProducts(db);
  assert.equal(kit!.slug, 'sizing-kit');
  assert.equal(kit!.status, 'draft');
  assert.ok(kit!.variants.every((v) => v.stock === 0));
  assert.deepEqual(others, []);

  // With nothing to copy from, the owner can still make the first set and put it on sale.
  const owner = await admin();
  const { slug, price, variants } = (await owner('POST', '/admin/products', {})).body;
  assert.ok(variants.length > 0);
  const saved = await owner('PUT', `/admin/products/${slug}`, {
    name: 'First set',
    description: 'Painted by hand.',
    price,
    collection: '',
    status: 'active',
    images: [{ src: '/images/products/velvet-oxblood.svg', alt: 'First set' }],
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal((await call('GET', '/products')).body.length, 1);
});

test('the database file keeps its data, is private, and is only filled once', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'veraah-backend-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'deep', 'shop.db');
  let db = openDb(file);
  assert.equal(seedCatalogue(db), true);
  run(db, "UPDATE products SET price = 1777 WHERE slug = 'velvet-oxblood'");
  db.close();
  assert.equal(statSync(file).mode & 0o077, 0);
  assert.equal(readFileSync(join(folder, 'deep', '.gitignore'), 'utf8'), '*\n');
  db = openDb(file);
  assert.equal(seedCatalogue(db), false);
  assert.deepEqual(
    { ...db.prepare("SELECT price FROM products WHERE slug = 'velvet-oxblood'").get() },
    { price: 1777 },
  );
  assert.throws(
    () =>
      tx(db, () => {
        run(db, 'DELETE FROM bundle_items');
        throw new Error('stop');
      }),
    /stop/,
  );
  assert.ok(
    db.prepare('SELECT 1 FROM bundle_items').get(),
    'a failed transaction undoes everything',
  );
  db.exec('PRAGMA user_version = 999');
  db.close();
  assert.throws(() => openDb(file), /newer version/);
});
