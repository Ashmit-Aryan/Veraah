/** The addresses of products, bundles, posts and collections: the shop makes them, nobody types them. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Product } from '@/lib/schemas';
import { allBundles, allProducts, shopProducts } from '../src/catalogue.ts';
import { openDb, run } from '../src/db.ts';
import { seedCatalogue, seedShop } from '../src/seed.ts';
import { start } from './helpers.ts';

const image = { src: '/images/products/velvet-oxblood.svg', alt: 'Nails' };
const text = {
  description: 'Painted by hand in small batches.',
  price: 1499,
  collection: '',
  images: [image],
};

test('a product’s address follows its name until it is first on sale, then stays', async (t) => {
  const { admin, call } = await start(t);
  const as = await admin();
  let slug: string = (await as('POST', '/admin/products', {})).body.slug;
  const save = async (name: string, status = 'draft', patch: object = {}) => {
    const answer = await as('PUT', `/admin/products/${slug}`, { ...text, name, status, ...patch });
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    slug = answer.body.slug;
    return answer.body;
  };
  assert.equal((await save('Rosé Gold')).slug, 'rose-gold');
  assert.equal((await save('Rose & Gold!')).publishedAt, undefined);
  assert.equal(slug, 'rose-gold');
  const first = await save('Monsoon Jade', 'active');
  assert.equal(slug, 'monsoon-jade');
  assert.match(first.publishedAt, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);

  await save('Rainy Jade', 'active');
  await save('Rainy Jade', 'draft');
  const again = await save('Winter Jade', 'active', {
    // What the form of an older version sends. It is ignored, also when it is wrong.
    slug: 'Not An Address',
    metaTitle: 'x'.repeat(200),
    metaDescription: 'x'.repeat(200),
  });
  assert.deepEqual([slug, again.publishedAt], ['monsoon-jade', first.publishedAt]);
  const shown = (await call('GET', '/products/monsoon-jade')).body;
  assert.deepEqual([shown.name, shown.publishedAt], ['Winter Jade', first.publishedAt]);
  // Links from while it was a draft, like a look in the lookbook, still find it.
  assert.equal((await call('GET', '/products/rose-gold')).body.slug, 'monsoon-jade');
});

test('no two products share an address, and an address from before is never given away', async (t) => {
  const { admin, call, db } = await start(t);
  const as = await admin();
  run(
    db,
    `UPDATE products SET data = json_set(data, '$.formerSlugs', json('["velvet-red"]'))
     WHERE slug = 'velvet-oxblood'`,
  );
  const make = async (name: string, category = 'sets') => {
    const draft: Product = (await as('POST', '/admin/products', { category })).body;
    const saved = await as('PUT', `/admin/products/${draft.slug}`, {
      ...text,
      name,
      status: 'draft',
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    return saved.body as Product;
  };
  assert.equal((await make('Velvet Oxblood')).slug, 'velvet-oxblood-2');
  assert.equal((await make('Velvet  oxblood')).slug, 'velvet-oxblood-3');
  assert.equal((await make('Velvet Red')).slug, 'velvet-red-2');
  assert.equal((await call('GET', '/products/velvet-red')).body.slug, 'velvet-oxblood');

  const hindi = await make('गुलाब');
  assert.match(hindi.slug, /^set-[0-9a-f]{6}$/);
  assert.match((await make('🌸🌸', 'tools')).slug, /^tool-[0-9a-f]{6}$/);
  const long = (await make('A very long name '.repeat(10))).slug;
  assert.ok(long.length <= 60 && /-(a|very|long|name)$/.test(long), long);
});

test('the sizing kit keeps its address, on sale or not, and no nail set can take it', async (t) => {
  const db = openDb(':memory:');
  seedShop(db);
  const { admin } = await start(t, { db });
  const as = await admin();
  const save = (slug: string, name: string) =>
    as('PUT', `/admin/products/${slug}`, { ...text, name, status: 'draft' });
  assert.equal((await save('sizing-kit', 'Find your size')).body.slug, 'sizing-kit');

  await as('DELETE', '/admin/products/sizing-kit');
  const set = (await as('POST', '/admin/products', {})).body;
  assert.equal((await save(set.slug, 'Sizing Kit')).body.slug, 'sizing-kit-2');
  const tool = (await as('POST', '/admin/products', { category: 'tools' })).body;
  assert.equal((await save(tool.slug, 'Sizing Kit')).body.slug, 'sizing-kit');
});

test('a bundle’s address follows its name until it is first on sale, then stays', async (t) => {
  const { admin, call } = await start(t);
  const as = await admin();
  const { items } = (await call('GET', '/bundles/evening-duo')).body;
  const bundle = { description: 'For dinners that run late.', price: 2000, items };
  const make = (name: string) =>
    as('POST', '/admin/bundles', { ...bundle, name, slug: 'typed-by-hand' });
  assert.equal((await make('Evening Duo')).body.slug, 'evening-duo-2');
  assert.match((await make('दुल्हन')).body.slug, /^bundle-[0-9a-f]{6}$/);
  assert.equal((await make('Late Dinner')).body.slug, 'late-dinner');

  const save = (slug: string, name: string) =>
    as('PUT', `/admin/bundles/${slug}`, { ...bundle, name, status: 'draft' });
  const moved = (await save('late-dinner', 'Early Dinner')).body;
  assert.deepEqual([moved.slug, moved.items.length], ['early-dinner', items.length]);
  assert.equal((await save('late-dinner', 'Lunch')).status, 404);
  await as('PATCH', '/admin/bundles/early-dinner', { status: 'active' });
  await as('PATCH', '/admin/bundles/early-dinner', { status: 'draft' });
  assert.equal((await save('early-dinner', 'Lunch')).body.slug, 'early-dinner');
  assert.equal((await save('evening-duo', 'Lunch')).body.slug, 'evening-duo');
});

test('a post’s address follows its title until it is first published, then stays', async (t) => {
  const { admin, call } = await start(t);
  const as = await admin();
  const post = { text: 'Clean nails first.', cover: image, products: [], status: 'draft' };
  const make = async (title: string) =>
    (await as('POST', '/admin/posts', { ...post, title })).body.slug as string;
  assert.equal(await make('Before you start'), 'before-you-start');
  assert.equal(await make('Before you start'), 'before-you-start-2');
  assert.match(await make('नमस्ते'), /^post-[0-9a-f]{6}$/);

  const save = async (slug: string, title: string, status: string) =>
    (await as('PUT', `/admin/posts/${slug}`, { ...post, title, status })).body.slug as string;
  assert.equal(await save('before-you-start', 'Prep', 'draft'), 'prep');
  assert.equal(await save('prep', 'First steps', 'published'), 'first-steps');
  assert.equal(await save('first-steps', 'Prep again', 'draft'), 'first-steps');
  assert.equal(await save('first-steps', 'Prep', 'published'), 'first-steps');
  assert.equal((await call('GET', '/posts')).body[0].slug, 'first-steps');
});

test('a collection is public at once: its address comes from its first name', async (t) => {
  const { admin } = await start(t);
  const as = await admin();
  const collection = {
    mood: 'Cool & rainy',
    description: 'Greens and greys for the rainy months.',
    story: 'It began on a wet afternoon in July.',
    image,
  };
  const make = async (title: string) =>
    (await as('POST', '/admin/collections', { ...collection, title })).body.slug as string;
  assert.equal(await make('Evening Oxblood!'), 'evening-oxblood-2');
  assert.match(await make('बारिश'), /^collection-[0-9a-f]{6}$/);
  const renamed = { ...collection, title: 'Rain' };
  const { body } = await as('PUT', '/admin/collections/evening-oxblood-2', renamed);
  assert.equal(body.slug, 'evening-oxblood-2');
});

test('a photo nobody described is described by the shop, and follows the name', async (t) => {
  const { admin } = await start(t);
  const as = await admin();
  const bare = { src: image.src, alt: ' ' };
  const { slug } = (await as('POST', '/admin/products', {})).body;
  const save = async (path: string, body: object) => (await as('PUT', path, body)).body;
  const set = { ...text, name: 'Ruby Rain', images: [bare], status: 'draft' };
  const saved = await save(`/admin/products/${slug}`, set);
  assert.equal(saved.images[0].alt, 'Ruby Rain press-on nail set');
  const renamed = { ...set, name: 'Ruby Storm', images: undefined };
  assert.equal(
    (await save(`/admin/products/${saved.slug}`, renamed)).images[0].alt,
    'Ruby Storm press-on nail set',
  );
  const own = { ...set, images: [image] };
  await save('/admin/products/ruby-storm', own);
  assert.equal(
    (await save('/admin/products/ruby-rain', { ...own, name: 'Ruby', images: undefined })).images[0]
      .alt,
    'Nails',
    'the owner’s own words stay',
  );

  const post = await as('POST', '/admin/posts', {
    title: 'Before [you] start',
    text: `![](${image.src})\n\nClean nails first.`,
    cover: bare,
    products: [],
    status: 'draft',
  });
  assert.equal(post.body.cover.alt, 'Before [you] start');
  assert.match(post.body.text, /^!\[Before you start\]\(\/images/);

  const again = await save(`/admin/posts/${post.body.slug}`, { ...post.body, title: 'Prep' });
  assert.equal(again.cover.alt, 'Prep');

  const tile = { photo: image.src, alt: '', url: 'https://www.instagram.com/p/abc/' };
  const [shown] = await save('/admin/instagram', [tile] as never);
  assert.equal(shown.alt, 'Veraah press-on nails on Instagram, photo 1');
});

test('an older database: what is on sale counts as published now, and every address stays', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'veraah-backend-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'shop.db');
  let db = openDb(file);
  seedCatalogue(db);
  run(db, "UPDATE products SET status = 'draft', slug = 'pearl' WHERE slug = 'swan-lake-pearl'");
  run(db, "UPDATE products SET meta_title = 'Typed by hand' WHERE slug = 'velvet-oxblood'");
  run(db, "UPDATE bundles SET status = 'draft' WHERE slug = 'evening-duo'");
  const addresses = (from: typeof db) =>
    [...allProducts(from), ...allBundles(from)].map((record) => record.slug);
  const before = addresses(db);
  // Back to how the version before left it.
  db.exec('ALTER TABLE products DROP COLUMN published_at');
  db.exec('ALTER TABLE bundles DROP COLUMN published_at');
  db.exec('DROP INDEX custom_messages_client');
  db.exec('ALTER TABLE custom_messages DROP COLUMN client_id'); // a later version's
  db.exec('PRAGMA user_version = 9');
  db.close();

  const started = new Date().toISOString();
  db = openDb(file);
  assert.deepEqual(addresses(db), before);
  assert.ok(shopProducts(db).every((p) => p.publishedAt! >= started));
  assert.equal(allProducts(db).find((p) => p.slug === 'pearl')!.publishedAt, undefined);
  // A bundle that is a draft now may have been on sale, and nothing leads on from an old address.
  assert.ok(allBundles(db).every((b) => b.publishedAt));
  db.close();
});
