/** What is deleted when it is too old, and that nothing else is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { all, one, run } from '../src/db.ts';
import { deleteOld } from '../src/retention.ts';
import { PUSHER, pusher, start } from './helpers.ts';

const NOW = new Date('2040-03-10T12:00:00.000Z');
const [JUST_8, OVER_8] = ['2032-03-10T12:00:00.000Z', '2032-03-10T11:59:59.999Z'];
const [JUST_1, OVER_1] = ['2039-03-10T12:00:00.000Z', '2039-03-10T11:59:59.999Z'];

test('orders go after 8 years, and a note with the customer’s last order', async (t) => {
  const { place, admin, db } = await start(t);
  await place({ email: 'gone@example.com', items: [pusher()] }); // VRH-1001
  await place({ email: 'stays@example.com' });
  await place({ email: 'stays@example.com' });
  const owner = await admin();
  for (const email of ['gone@example.com', 'stays@example.com']) {
    await owner('PUT', '/admin/customers/note', { email, note: 'Likes pearl.' });
  }
  const dates: [number, string][] = [
    [1001, OVER_8],
    [1002, OVER_8],
    [1003, JUST_8],
  ];
  for (const [n, at] of dates) run(db, 'UPDATE orders SET created_at = ? WHERE number = ?', at, n);
  const stock = () => one(db, 'SELECT stock FROM variants WHERE id = ?', PUSHER);
  const before = stock();

  assert.equal(deleteOld(db, NOW).orders, 2);
  assert.deepEqual(
    all<{ number: number }>(db, 'SELECT number FROM orders').map((o) => o.number),
    [1003],
  );
  assert.deepEqual(
    all<{ email: string }>(db, 'SELECT email FROM customer_notes').map((n) => n.email),
    ['stays@example.com'],
  );
  assert.deepEqual(stock(), before, 'what was sold stays sold');
  assert.equal((await place()).body.id, 'VRH-1004', 'no number is used twice');
});

test('messages, requests and sent emails go after 1 year; an accepted request is kept for 8', async (t) => {
  const { db } = await start(t);
  for (const [name, at] of Object.entries({ OVER_1, JUST_1, OVER_8 })) {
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
    orders: 0,
    messages: 4,
    'custom requests': 7,
    emails: 2,
  });
  assert.deepEqual(names('SELECT id FROM messages ORDER BY id'), [
    'contact JUST_1',
    'return JUST_1',
  ]);
  assert.deepEqual(names('SELECT id FROM custom_requests ORDER BY id'), [
    'accepted JUST_1',
    'accepted OVER_1',
    'declined JUST_1',
    'new JUST_1',
    'quoted JUST_1',
  ]);
  assert.deepEqual(names('SELECT recipient AS id FROM outbox'), ['JUST_1@example.com']);
});

test('nothing recent, and no account or newsletter address, is deleted', async (t) => {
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
  assert.deepEqual(count().slice(2), before.slice(2));
});
