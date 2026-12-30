/** What is deleted when it is too old, and that nothing else is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { all, one, run, type Db } from '../src/db.ts';
import { deleteOld } from '../src/retention.ts';
import { checkout, giftCard, oxblood, PUSHER, pusher, start } from './helpers.ts';

const NOW = new Date('2040-03-10T12:00:00.000Z');
const LONG_AGO = '2027-01-01T00:00:00.000Z';
const [JUST_1, OVER_1] = ['2039-03-10T12:00:00.000Z', '2039-03-10T11:59:59.999Z'];

test('messages, requests and sent emails go after 1 year; an accepted request stays', async (t) => {
  const { db } = await start(t);
  for (const [name, at] of Object.entries({ OVER_1, JUST_1, LONG_AGO })) {
    for (const kind of ['contact', 'return']) {
      run(
        db,
        "INSERT INTO messages (id, kind, created_at, data) VALUES (?, ?, ?, '{}')",
        `${kind} ${name}`,
        kind,
        at,
      );
    }
    for (const status of ['new', 'quoted', 'declined', 'accepted']) {
      run(
        db,
        "INSERT INTO custom_requests (id, created_at, status, data) VALUES (?, ?, ?, '{}')",
        `${status} ${name}`,
        at,
        status,
      );
      run(
        db,
        "INSERT INTO custom_messages (request_id, sender, created_at, text) VALUES (?, 'team', ?, '')",
        `${status} ${name}`,
        at,
      );
    }
    run(
      db,
      "INSERT INTO outbox (created_at, recipient, subject, body) VALUES (?, ?, 'x', '')",
      at,
      `${name}@example.com`,
    );
  }
  // Its payment was never confirmed. The money may have been taken, so nothing about it goes.
  run(
    db,
    `INSERT INTO orders (number, email, created_at, payment_method, custom_request, data)
     VALUES (1001, 'a@example.com', ?, 'upi', 'quoted LONG_AGO', '{}')`,
    LONG_AGO,
  );
  const names = (sql: string) => all<{ id: string }>(db, sql).map((row) => row.id);
  assert.deepEqual(deleteOld(db, NOW), {
    messages: 4,
    'custom requests': 5,
    emails: 2,
  });
  assert.deepEqual(names('SELECT id FROM messages ORDER BY id'), [
    'contact JUST_1',
    'return JUST_1',
  ]);
  assert.deepEqual(names('SELECT id FROM custom_requests ORDER BY id'), [
    'accepted JUST_1',
    'accepted LONG_AGO',
    'accepted OVER_1',
    'declined JUST_1',
    'new JUST_1',
    'quoted JUST_1',
    'quoted LONG_AGO',
  ]);
  assert.deepEqual(
    names('SELECT request_id AS id FROM custom_messages ORDER BY id'),
    names('SELECT id FROM custom_requests ORDER BY id'),
    'the messages go with their request',
  );
  assert.deepEqual(names('SELECT recipient AS id FROM outbox'), ['JUST_1@example.com']);
});

test('nothing recent is deleted by itself, and never an order, account or newsletter address', async (t) => {
  const { place, shopper, call, db } = await start(t);
  await place();
  await shopper();
  await call('POST', '/newsletter', { email: 'reader@example.com' });
  const count = () =>
    ['orders', 'outbox', 'users', 'newsletter'].map(
      (table) => one<{ n: number }>(db, `SELECT count(*) AS n FROM ${table}`)!.n,
    );
  const before = count();
  assert.ok(before.every((n) => n > 0));
  deleteOld(db);
  assert.deepEqual(count(), before);
  deleteOld(db, NOW);
  assert.deepEqual(count(), [before[0], 0, ...before.slice(2)]);
});

/** Every row of every table but the sales records, as text. */
const everythingElse = (db: Db) =>
  all<{ name: string }>(
    db,
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('orders', 'custom_requests', 'custom_messages')",
  )
    .map(({ name }) => JSON.stringify(all(db, `SELECT * FROM ${name}`)))
    .join('\n');

const HER = 'Ananya@Example.com';
const FORGET = '/admin/customers/forget';

test('a customer who asks is gone from every table but the sales records', async (t) => {
  const { call, place, shopper, admin, db } = await start(t);
  const as = await admin();
  const other = { email: 'other@example.com', phone: '9123456780' };
  const send = async (email: string, name: string) => {
    await call('POST', '/newsletter', { email });
    db.prepare('INSERT INTO stock_alerts (variant_id, email, created_at) VALUES (?, ?, ?)').run(
      PUSHER,
      email.toLowerCase(),
      LONG_AGO,
    );
    await call('POST', '/contact', { name, email, message: `Where is it? ${name}` });
    for (let n = 0; n < 2; n++) {
      await call('POST', '/custom-orders', {
        measurements: '15, 11, 12, 11, 9 mm',
        designNotes: `Gold leaf for ${name}`,
        budget: 2500,
        name,
        email,
        whatsapp: email === HER ? '9876543210' : other.phone,
      });
    }
  };
  const cookie = await shopper(HER);
  await send(HER, 'Ananya Mehta');
  await send(other.email, 'Other Person');
  assert.equal(one<{ n: number }>(db, 'SELECT count(*) AS n FROM custom_requests')!.n, 4);

  const ids: string[] = [];
  for (const patch of [
    { items: [oxblood(), pusher()], notes: 'Ring twice for Mehta', paymentDetail: 'ananya@upi' },
    { paymentMethod: 'card', paymentDetail: '4242' },
    { items: [giftCard({ recipientName: 'Aunt Mehta', note: 'Love, Ananya' })] },
    { email: 'other@example.com' }, // to someone else's address, from her account
  ]) {
    const { body, status } = await place({ email: HER, ...patch }, cookie);
    assert.equal(status, 201);
    ids.push(body.id);
  }
  await place({
    ...other,
    shippingAddress: {
      firstName: 'Other',
      lastName: 'Person',
      street: '2 Lake Road',
      city: 'Pune',
      state: 'Maharashtra',
      pin: '411001',
      phone: other.phone,
    },
  });
  const { reference } = (
    await call('POST', '/returns', {
      orderNumber: ids[0],
      email: HER,
      item: 'Set',
      reason: 'cancel',
    })
  ).body;
  assert.ok(reference);
  await as('PUT', '/admin/customers/note', { email: HER, note: 'Ananya likes pearl.' });

  // One of her two requests became a sale.
  const mine = (await as('GET', '/admin/custom-requests')).body.filter(
    (r: { email: string }) => r.email === HER,
  );
  assert.equal(mine.length, 2);
  const tokenOf = (id: string) =>
    one<{ token: string }>(db, 'SELECT token FROM custom_requests WHERE id = ?', id)!.token;
  for (const { id } of mine) {
    const message = { token: tokenOf(id), text: `From Ananya about ${id}` };
    assert.equal((await call('POST', '/custom-orders/messages', message)).status, 201);
  }
  const answer = { quote: 2500, makingDays: 5, message: 'For Ananya' };
  await as('PATCH', `/admin/custom-requests/${mine[0].id}`, answer);
  const paid = await call('POST', '/custom-orders/pay', {
    ...checkout(),
    token: tokenOf(mine[0].id),
    expectedTotal: 2500,
  });
  assert.equal(paid.status, 201, JSON.stringify(paid.body));

  const sales = () => ({
    orders: all<object>(db, 'SELECT * FROM orders').map((row) => ({ ...row, user_id: null })),
    accepted: all(db, "SELECT * FROM custom_requests WHERE status = 'accepted'"),
    messages: all(db, 'SELECT * FROM custom_messages WHERE request_id = ?', mine[0].id),
  });
  const before = sales();
  assert.equal((await as('POST', FORGET, { email: HER.toLowerCase() })).status, 200);
  assert.deepEqual(sales(), before);

  const left = everythingElse(db);
  for (const word of ['ananya', 'mehta', '9876543210', 'pali hill', '400050', reference]) {
    assert.ok(!left.toLowerCase().includes(word.toLowerCase()), `${word} is still there`);
  }
  assert.equal((await call('GET', '/auth/me', undefined, cookie)).body.user, null, 'signed out');

  for (const [table, count] of Object.entries({
    messages: 1,
    custom_requests: 3, // her sale, and the two of the other person
    custom_messages: 2, // of her sale: hers, and the shop's answer
    newsletter: 1,
    stock_alerts: 1,
    orders: 6,
  })) {
    assert.equal(one<{ n: number }>(db, `SELECT count(*) AS n FROM ${table}`)!.n, count, table);
  }
  // Her order was still open: the shop finishes it, and tells her.
  const mails = () => all(db, 'SELECT 1 FROM outbox WHERE recipient = ?', HER).length;
  assert.equal(mails(), 0);
  const shipped = { status: 'shipped', courier: 'Delhivery', awb: '123456' };
  assert.equal((await as('PATCH', `/admin/orders/${ids[0]}`, shipped)).status, 200);
  assert.equal(mails(), 1);
});

test('only the admin deletes a customer, never an admin, also one who never ordered', async (t) => {
  const { call, shopper, admin } = await start(t);
  const as = await admin();
  const cookie = await shopper(HER);
  assert.equal((await call('POST', FORGET, { email: HER }, cookie)).status, 403);
  assert.equal((await as('POST', FORGET, { email: 'owner@example.com' })).status, 409);
  assert.equal((await as('POST', FORGET, { email: 'ananya' })).status, 400);
  assert.equal((await as('POST', FORGET, { email: HER })).status, 200);
  assert.equal((await call('GET', '/auth/me', undefined, cookie)).body.user, null);

  const again = await as('POST', FORGET, { email: HER });
  assert.equal(again.status, 404);
  assert.match(again.body.error, /Orders are kept/);
});
