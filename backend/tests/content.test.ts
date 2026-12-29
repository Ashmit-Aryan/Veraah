import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST_SIZE_CHARTS } from '@/lib/sizing';
import { createPost, updatePost } from '../src/content.ts';
import { openDb } from '../src/db.ts';
import { start } from './helpers.ts';
import { sampleLooks, samplePosts, sampleTiles } from './sample-content.ts';

const post = samplePosts[0]!;

test('a post is a draft first, then in the shop, and can be hidden and deleted', async (t) => {
  const { admin, call } = await start(t);
  assert.equal((await call('POST', '/admin/posts', post)).status, 401);
  assert.equal((await call('GET', '/admin/posts')).status, 401);
  const as = await admin();
  const draft = { title: 'My first post', text: '', cover: null, products: [], status: 'draft' };
  const made = await as('POST', '/admin/posts', draft);
  assert.equal(made.status, 201);
  assert.deepEqual([made.body.slug, made.body.publishedAt], ['my-first-post', null]);
  assert.deepEqual((await call('GET', '/posts')).body, []);
  assert.equal((await call('GET', '/settings')).body.has.journal, false);

  const save = (patch: object) => as('PUT', '/admin/posts/my-first-post', { ...post, ...patch });
  const bare = await save({ text: '', cover: null });
  assert.deepEqual(Object.keys(bare.body.fields).sort(), ['cover', 'text']);
  assert.ok((await save({ text: '[a](javascript:x)' })).body.fields.text);
  assert.ok(
    (await save({ cover: { src: 'https://evil.example/a.jpg', alt: 'x' } })).body.fields[
      'cover.src'
    ],
  );

  // The first time it is published, its title makes its address. After that it stays.
  assert.equal((await save({ title: 'My first post!' })).status, 200);
  assert.equal((await save({ title: 'A new title' })).status, 200);
  const [shown] = (await call('GET', '/posts')).body;
  assert.deepEqual(
    [shown.slug, shown.title, 'status' in shown],
    ['my-first-post', 'A new title', false],
  );
  assert.match(shown.publishedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await call('GET', '/settings')).body.has.journal, true);

  await save({ status: 'draft' });
  assert.deepEqual((await call('GET', '/posts')).body, []);
  assert.equal((await as('DELETE', '/admin/posts/my-first-post')).status, 200);
  assert.equal((await as('DELETE', '/admin/posts/my-first-post')).status, 404);
  assert.equal((await save({})).status, 404);
});

test('a post keeps the day it was first published, in India’s time', () => {
  const db = openDb(':memory:');
  const late = new Date('2026-12-24T20:00:00Z'); // already the 25th in India
  assert.equal(createPost(db, post, late).publishedAt, '2026-12-25');
  const slug = 'choosing-a-shape';
  updatePost(db, slug, { ...post, status: 'draft' });
  assert.equal(updatePost(db, slug, post, new Date('2027-01-05')).publishedAt, '2026-12-25');
  db.close();
});

test('the lookbook shows sets on sale, and Home up to six Instagram posts', async (t) => {
  const { admin, call, db } = await start(t);
  assert.equal((await call('PUT', '/admin/lookbook', sampleLooks)).status, 401);
  assert.equal((await call('PUT', '/admin/instagram', sampleTiles)).status, 401);
  const as = await admin();
  assert.equal((await as('PUT', '/admin/lookbook', sampleLooks)).status, 200);
  assert.deepEqual((await call('GET', '/lookbook')).body, sampleLooks);
  assert.equal((await call('GET', '/settings')).body.has.lookbook, true);

  db.exec("UPDATE products SET status = 'draft' WHERE slug = 'velvet-oxblood'");
  assert.equal((await call('GET', '/lookbook')).body.length, 2, 'a hidden set stays secret');
  assert.equal((await as('GET', '/admin/lookbook')).body.length, 3);

  const [first, second] = sampleLooks;
  const bad = await as('PUT', '/admin/lookbook', [first, { ...second, productSlug: 'nope' }]);
  assert.deepEqual(bad.body.fields, { '1.productSlug': 'Choose the set in the photo' });
  assert.ok((await as('PUT', '/admin/lookbook', [{ ...first, photo: '' }])).body.fields['0.photo']);
  assert.equal(
    (await as('GET', '/admin/lookbook')).body.length,
    3,
    'a refused list changes nothing',
  );

  assert.equal((await as('PUT', '/admin/instagram', sampleTiles)).status, 200);
  assert.deepEqual((await call('GET', '/instagram')).body, sampleTiles);
  const [tile] = sampleTiles;
  for (const url of [
    'https://evil.example/p/x/',
    'https://www.instagram.com/veraahh/',
    'javascript:x',
  ]) {
    assert.ok((await as('PUT', '/admin/instagram', [{ ...tile, url }])).body.fields['0.url'], url);
  }
  assert.equal((await as('PUT', '/admin/instagram', Array(7).fill(tile))).status, 400);
});

test('the size guide starts with the first charts, and the owner changes them', async (t) => {
  const { admin, call } = await start(t);
  const first = (await call('GET', '/size-charts')).body;
  assert.deepEqual(first, FIRST_SIZE_CHARTS);
  assert.equal((await call('PUT', '/admin/size-charts', first)).status, 401);

  const as = await admin();
  const [almond, ...others] = first;
  const measured = { ...almond, widths: almond.widths.with(0, 18.5) };
  const oval = { ...almond, shape: 'oval', length: 'short' };
  assert.equal((await as('PUT', '/admin/size-charts', [measured, oval])).status, 200);
  assert.deepEqual((await call('GET', '/size-charts')).body, [measured, oval]);

  const noWidth = { ...almond, widths: [18, 17, null, 15, 14, 13, 12, 11, 10, 9] };
  const refused = async (charts: unknown) =>
    (await as('PUT', '/admin/size-charts', charts)).body.fields;
  assert.deepEqual(await refused([almond, noWidth]), {
    '1.widths.2': 'Enter a width in mm',
  });
  assert.deepEqual(await refused([...others, others[0]]), {
    [`${others.length}.shape`]: 'There is already a chart for this shape and length',
  });
  assert.equal((await as('PUT', '/admin/size-charts', [])).status, 400);
  assert.deepEqual((await call('GET', '/size-charts')).body, [measured, oval]);
});
