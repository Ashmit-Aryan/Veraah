import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { openDb } from '../src/db.ts';
import { instagramAccount, refreshInstagram } from '../src/instagram.ts';
import { photoBytes } from '../src/photos.ts';
import { start } from './helpers.ts';
import { BUSINESS_KEY, pretendInstagram, PRETEND_KEY } from './pretend-instagram.ts';

const tile = (code: string, photo = '') => ({
  photo,
  alt: '',
  url: `https://www.instagram.com/p/${code}/?igsh=abc`,
});

async function shop(t: TestContext) {
  const instagram = pretendInstagram();
  const server = await start(t, { instagramFetch: instagram.fetch });
  const as = await server.admin();
  const connect = () => as('PUT', '/admin/instagram-account', { token: PRETEND_KEY });
  const save = (...tiles: object[]) => as('PUT', '/admin/instagram', tiles);
  /** The colour of a saved photo, as red, green, blue. */
  const colour = async (src: string) => {
    const bytes = photoBytes(server.db, src.slice('/photos/'.length, -'.webp'.length));
    const { channels } = await sharp(bytes).stats();
    return channels.map((channel) => Math.round(channel.mean / 255));
  };
  return { ...server, as, instagram, connect, save, colour };
}

test('only the owner connects Instagram, and the key is never given back', async (t) => {
  const { call, as, connect } = await shop(t);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    assert.equal((await call(method, '/admin/instagram-account')).status, 401, method);
  }
  assert.deepEqual((await as('GET', '/admin/instagram-account')).body, { connected: false });
  const wrong = await as('PUT', '/admin/instagram-account', { token: 'x'.repeat(40) });
  assert.match(wrong.body.fields.token, /Instagram didn’t accept this key/);

  const connected = { connected: true, username: 'veraahh', expired: false };
  assert.deepEqual((await connect()).body, connected);
  assert.deepEqual((await as('GET', '/admin/instagram-account')).body, connected);
  assert.deepEqual((await as('DELETE', '/admin/instagram-account')).body, { connected: false });
});

test('without Instagram connected, a link alone asks for a photo', async (t) => {
  const { save, call, instagram } = await shop(t);
  const answer = await save(tile('PHOTO1'));
  assert.match(answer.body.fields['0.photo'], /connect Instagram/);
  assert.deepEqual((await call('GET', '/instagram')).body, []);
  assert.deepEqual(instagram.calls, []);
});

test('a link alone brings the first photo of the post', async (t) => {
  const { connect, save, call, colour } = await shop(t);
  await connect();
  const answer = await save(tile('PHOTO1'), tile('ALBUM1'), tile('REEL1'));
  assert.equal(answer.status, 200);
  assert.deepEqual((await call('GET', '/instagram')).body, answer.body);
  const colours = [];
  for (const { photo } of answer.body) {
    assert.match(photo, /^\/photos\/[0-9a-f]{32}\.webp$/);
    colours.push(await colour(photo));
  }
  // The photo, the first of the album and the cover of the reel.
  assert.deepEqual(colours, [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]);
});

test('a changed link brings its own photo, and an uploaded photo stays', async (t) => {
  const { connect, save, colour, instagram } = await shop(t);
  await connect();
  const [red] = (await save(tile('PHOTO1'))).body;
  const calls = instagram.calls.length;
  await save(red);
  assert.equal(instagram.calls.length, calls, 'nothing changed, nothing fetched');

  const [reel] = (await save(tile('REEL1', red.photo))).body;
  assert.deepEqual(await colour(reel.photo), [0, 0, 1]);

  const own = '/images/products/lavender-mist.svg';
  const [kept] = (await save(tile('PHOTO1', own))).body;
  assert.equal(kept.photo, own);
});

test('a post that isn’t on the account is refused, and nothing changes', async (t) => {
  const { connect, save, call } = await shop(t);
  await connect();
  const answer = await save(tile('PHOTO1'), tile('SOMEONE'));
  assert.match(answer.body.fields['1.url'], /isn’t on @veraahh/);
  assert.deepEqual((await call('GET', '/instagram')).body, []);
});

test('a signed-out key says so', async (t) => {
  const { connect, save, instagram } = await shop(t);
  await connect();
  instagram.key = 'changed-at-instagram';
  assert.match((await save(tile('PHOTO1'))).body.fields['0.url'], /Connect it again/);
});

test('pictures only come from Instagram’s own servers', async (t) => {
  const { connect, save, instagram } = await shop(t);
  await connect();
  for (const media_url of [
    'https://evil.example/x.jpg',
    'https://evilcdninstagram.com/ff0000.jpg', // only looks like one
    'http://scontent.cdninstagram.com/ff0000.jpg',
  ]) {
    instagram.posts = [{ code: 'BAD1', media_type: 'IMAGE', media_url }];
    assert.ok((await save(tile('BAD1'))).body.fields['0.url'], media_url);
    assert.ok(!instagram.calls.includes(media_url), media_url);
  }
});

test('a key from Meta’s Unified login page connects and fetches too', async (t) => {
  const { as, save, colour, instagram } = await shop(t);
  instagram.accounts.unshift({ id: '17841400000000002', username: 'another_shop' });
  const answer = await as('PUT', '/admin/instagram-account', { token: BUSINESS_KEY });
  // Of several accounts, the one the settings name.
  assert.deepEqual(answer.body, { connected: true, username: 'veraahh', expired: false });
  const [kept] = (await save(tile('PHOTO1'))).body;
  assert.deepEqual(await colour(kept.photo), [1, 0, 0]);
});

test('a key with no Instagram account says so', async (t) => {
  const { as, instagram } = await shop(t);
  instagram.accounts = [];
  const answer = await as('PUT', '/admin/instagram-account', { token: BUSINESS_KEY });
  assert.match(answer.body.fields.token, /no Instagram account/);
});

test('a business key is left alone: Meta gives no way to renew it here', async (t) => {
  const { as, db, instagram } = await shop(t);
  await as('PUT', '/admin/instagram-account', { token: BUSINESS_KEY });
  const calls = instagram.calls.length;
  const later = new Date(Date.now() + 90 * 24 * 3_600_000);
  await refreshInstagram(db, instagram.fetch, later);
  assert.equal(instagram.calls.length, calls);
  assert.equal(instagramAccount(db, later).expired, false);
});

test('the key is renewed weekly, before its 60 days end', async () => {
  const db = openDb(':memory:');
  const instagram = pretendInstagram();
  await refreshInstagram(db, instagram.fetch); // nothing connected: nothing to do
  assert.deepEqual(instagram.calls, []);
  db.prepare('INSERT INTO instagram (id, token, username, refreshed_at) VALUES (1, ?, ?, ?)').run(
    PRETEND_KEY,
    'veraahh',
    '2027-01-01T00:00:00.000Z',
  );
  await refreshInstagram(db, instagram.fetch, new Date('2027-01-03'));
  assert.deepEqual(instagram.calls, []);
  await refreshInstagram(db, instagram.fetch, new Date('2027-01-09'));
  const row = db.prepare('SELECT token, refreshed_at FROM instagram').get()!;
  assert.deepEqual(
    [row.token, row.refreshed_at],
    [`${PRETEND_KEY}-new`, '2027-01-09T00:00:00.000Z'],
  );
  db.close();
});
