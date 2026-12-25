/** What is deleted when it is too old, and that nothing else is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderSchema } from '@/lib/schemas';
import { all, one, run, type Db } from '../src/db.ts';
import { deleteOld } from '../src/retention.ts';
import { giftCard, OXBLOOD, oxblood, PUSHER, pusher, start } from './helpers.ts';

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
    }
    run(
      db,
      "INSERT INTO outbox (created_at, recipient, subject, body) VALUES (?, ?, 'x', '')",
      at,
      `${name}@example.com`,
    );
  }
  const names = (sql: string) => all<{ id: string }>(db, sql).map((row) => row.id);
  assert.deepEqual(deleteOld(db, NOW), {
    messages: 4,
    'custom requests': 6,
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
  ]);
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

/** Every row of every table, as text. */
const everything = (db: Db) =>
  all<{ name: string }>(db, "SELECT name FROM sqlite_master WHERE type = 'table'")
    .map(({ name }) => JSON.stringify(all(db, `SELECT * FROM ${name}`)))
    .join('\n');

const HER = 'Ananya@Example.com';
const FORGET = '/admin/customers/forget';

test('a customer who asks is gone from every table, and the sale stays', async (t) => {
  const { call, place, shopper, admin, db } = await start(t);
  const as = await admin();
  const other = { email: 'other@example.com', phone: '9123456780' };
  const send = async (email: string, name: string) => {
    await call('POST', '/newsletter', { email });
    db.prepare('INSERT INTO stock_alerts VALUES (?, ?, ?)').run(
      PUSHER,
      email.toLowerCase(),
      LONG_AGO,
    );
    await call('POST', '/contact', { name, email, message: `Where is it? ${name}` });
    for (let n = 0; n < 2; n++) {
      await call('POST', '/custom-orders', {
        measurements: '15, 11, 12, 11, 9 mm',
        designNotes: `Gold leaf for ${name}`,
        budget: '₹1,800–₹2,500',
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

  // An order that isn't finished stops it, and nothing at all is changed.
  const before = everything(db);
  const refused = await as('POST', FORGET, { email: HER });
  assert.equal(refused.status, 409);
  assert.match(refused.body.error, /VRH-100\d isn’t finished/);
  assert.equal(everything(db), before);

  for (const id of ids) {
    const patch = { status: 'delivered', courier: 'Delhivery', awb: `AWB-${id}` };
    assert.equal((await as('PATCH', `/admin/orders/${id}`, patch)).status, 200);
  }
  // One of her two requests became a sale.
  const mine = (await as('GET', '/admin/custom-requests')).body.filter(
    (r: { email: string }) => r.email === HER,
  );
  assert.equal(mine.length, 2);
  await as('PATCH', `/admin/custom-requests/${mine[0].id}`, { quote: 2500, message: 'For Ananya' });
  await as('PATCH', `/admin/custom-requests/${mine[0].id}`, { status: 'accepted' });

  const orders = () =>
    all<{ number: number; payment_id: string; data: string }>(db, 'SELECT * FROM orders');
  const [was] = orders();
  assert.equal((await as('POST', FORGET, { email: HER.toLowerCase() })).status, 200);

  const left = everything(db);
  for (const word of [
    'ananya',
    'mehta',
    '9876543210',
    'pali hill',
    '400050',
    '4242',
    'awb-',
    reference,
  ]) {
    assert.ok(!left.toLowerCase().includes(word.toLowerCase()), `${word} is still there`);
  }
  assert.equal((await call('GET', '/auth/me', undefined, cookie)).body.user, null, 'signed out');

  const [now] = orders();
  const [sale, then] = [now, was].map((row) => orderSchema.parse(JSON.parse(row!.data)));
  for (const key of ['id', 'createdAt', 'items', 'total', 'status', 'paymentStatus'] as const) {
    assert.deepEqual(sale![key], then![key], key);
  }
  assert.equal(now!.payment_id, was!.payment_id);
  assert.equal(sale!.items[0]!.variantId, OXBLOOD);
  assert.equal(sale!.shippingAddress.state, 'Maharashtra');

  // The admin's pages still work, and the other person is still there.
  for (const page of ['orders', 'custom-requests', 'messages']) {
    assert.equal((await as('GET', `/admin/${page}`)).status, 200);
  }
  assert.deepEqual(
    (await as('GET', '/admin/customers')).body.map((c: { email: string }) => c.email),
    [other.email],
  );
  for (const [table, count] of Object.entries({
    messages: 1,
    custom_requests: 3,
    newsletter: 1,
    stock_alerts: 1,
    orders: 5,
  })) {
    assert.equal(one<{ n: number }>(db, `SELECT count(*) AS n FROM ${table}`)!.n, count, table);
  }
  // A later refund writes to nobody.
  const mails = () => one<{ n: number }>(db, 'SELECT count(*) AS n FROM outbox')!.n;
  const sent = mails();
  assert.equal((await as('PATCH', `/admin/orders/${ids[0]}`, { status: 'refunded' })).status, 200);
  assert.equal(mails(), sent);
  assert.equal((await as('POST', FORGET, { email: HER })).status, 404, 'nothing is left');
});

test('deleting the newest customer does not free their order number', async (t) => {
  const { place, admin } = await start(t);
  const as = await admin();
  const { body } = await place();
  await as('PATCH', `/admin/orders/${body.id}`, { status: 'delivered' });
  assert.equal((await as('POST', FORGET, { email: HER })).status, 200);
  assert.equal((await place()).body.id, 'VRH-1002');
});

test('only the admin deletes a customer, never an admin, also one who never ordered', async (t) => {
  const { call, shopper, admin, place, db } = await start(t);
  const as = await admin();
  const cookie = await shopper(HER);
  assert.equal((await call('POST', FORGET, { email: HER }, cookie)).status, 403);
  assert.equal((await as('POST', FORGET, { email: 'owner@example.com' })).status, 409);
  assert.equal((await as('POST', FORGET, { email: 'ananya' })).status, 400);
  assert.equal((await as('POST', FORGET, { email: HER })).status, 200);
  assert.equal((await call('GET', '/auth/me', undefined, cookie)).body.user, null);

  // Cancelled, but the money hasn't gone back.
  const { body } = await place();
  run(
    db,
    "UPDATE orders SET data = json_set(data, '$.status', 'cancelled', '$.paymentStatus', 'paid')",
  );
  const refused = await as('POST', FORGET, { email: HER });
  assert.equal(refused.status, 409);
  assert.ok(refused.body.error.includes(body.id));
});
