import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHOP, start } from './helpers.ts';

const letter = { subject: 'New drops', text: 'Hello' };
const config = {
  shopOrigins: [SHOP],
  trustProxy: false,
  secureCookies: false,
  payments: 'off' as const,
  smtpUrl: 'smtp://127.0.0.1:1', // never called: only startPost sends
};

test('a newsletter is a draft until it is sent, and is sent once', async (t) => {
  const { admin, call } = await start(t, { config });
  const as = await admin();
  assert.deepEqual(
    Object.keys((await as('POST', '/admin/letters', { subject: '', text: ' ' })).body.fields),
    ['subject', 'text'],
  );
  const made = await as('POST', '/admin/letters', letter);
  assert.equal(made.status, 201);
  const path = `/admin/letters/${made.body.id}`;
  assert.equal((await as('PUT', path, { ...letter, text: 'Hello you' })).body.text, 'Hello you');

  const nobody = await as('POST', `${path}/send`);
  assert.equal(nobody.body.error, 'Nobody has signed up yet.');
  assert.equal((await as('GET', '/admin/letters')).body[0].startedAt, null, 'it is still a draft');

  for (const email of ['a@example.com', 'B@example.com', 'b@example.com']) {
    await call('POST', '/newsletter', { email });
  }
  const sent = await as('POST', `${path}/send`);
  assert.deepEqual([sent.status, sent.body.waiting], [200, 2]);
  assert.equal((await as('POST', `${path}/send`)).status, 409);
  assert.equal((await as('PUT', path, letter)).status, 409, 'its text can’t change any more');
  assert.equal((await as('DELETE', path)).status, 409);

  assert.equal(
    (await as('POST', '/admin/newsletter/remove', { email: 'a@example.com' })).status,
    200,
  );
  assert.equal(
    (await as('POST', '/admin/newsletter/remove', { email: 'a@example.com' })).status,
    404,
  );
  assert.equal((await as('GET', '/admin/letters')).body[0].waiting, 1);
  assert.equal((await as('POST', `${path}/stop`)).body.waiting, 0);

  const other = (await as('POST', '/admin/letters', letter)).body.id;
  assert.equal((await as('DELETE', `/admin/letters/${other}`)).status, 200);
  assert.equal((await as('DELETE', `/admin/letters/${other}`)).status, 404);
});

test('without email set up a newsletter is refused, not kept for later', async (t) => {
  const { admin, call } = await start(t);
  const as = await admin();
  await call('POST', '/newsletter', { email: 'a@example.com' });
  const { id } = (await as('POST', '/admin/letters', letter)).body;
  assert.match((await as('POST', `/admin/letters/${id}/send`)).body.error, /not set up/);
});

test('the link stops the newsletter, and tells nobody who is on the list', async (t) => {
  const { admin, call, db } = await start(t);
  const as = await admin();
  await call('POST', '/newsletter', { email: 'a@example.com' });
  const list = await as('GET', '/admin/newsletter');
  assert.deepEqual(Object.keys(list.body[0]), ['email', 'createdAt'], 'the token stays inside');
  const token = String(db.prepare('SELECT token FROM newsletter').get()!.token);
  const cut = await call('POST', '/newsletter/unsubscribe', { token: token.slice(0, 20) });
  assert.equal(cut.status, 400);
  assert.match(cut.body.error, /not complete/);
  const right = await call('POST', '/newsletter/unsubscribe', { token });
  assert.equal(right.status, 200);
  assert.deepEqual((await as('GET', '/admin/newsletter')).body, []);
  const again = await call('POST', '/newsletter/unsubscribe', { token });
  assert.deepEqual([again.status, again.body], [right.status, right.body]);
});
