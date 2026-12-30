/** Accounts: who gets in, who stays in, and what each may see. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountOrderSchema } from '@/lib/schemas';
import { setAdmin, signIn, userFor } from '../src/auth.ts';
import { run, type Db } from '../src/db.ts';
import { visitorOf } from '../src/http.ts';
import { cookieOf, giftCard, oxblood, SHOP, start } from './helpers.ts';

const PASSWORD = 'correct horse';
const signInAs = (email: string, password = PASSWORD) => ({ email, password });
/** The token in the newest reset email. */
const resetToken = (db: Db) =>
  (db.prepare('SELECT body FROM outbox ORDER BY id DESC').get() as { body: string }).body.match(
    /#(\S+)/,
  )![1]!;

test('a shopper signs up, stays signed in, and signs out', async (t) => {
  const { call, db } = await start(t);
  const input = {
    name: ' Ananya Mehta ',
    email: 'Ananya@Example.com',
    password: PASSWORD,
    phone: '9876543210',
  };
  const up = await call('POST', '/auth/sign-up', input);
  assert.equal(up.status, 201);
  assert.deepEqual(up.body, {
    name: 'Ananya Mehta',
    email: 'ananya@example.com',
    role: 'shopper',
    phone: '9876543210',
  });
  const cookie = cookieOf(up);
  assert.deepEqual((await call('GET', '/auth/me', undefined, cookie)).body.user, up.body);
  assert.equal((await call('GET', '/auth/me')).body.user, null);

  const again = await call('POST', '/auth/sign-up', { ...input, password: 'another one' });
  assert.equal(again.status, 409);
  assert.ok(again.body.fields.email);

  const out = await call('POST', '/auth/sign-out', {}, cookie);
  assert.match(out.headers.getSetCookie()[0]!, /^veraah=; .*Max-Age=0/);
  assert.equal((await call('GET', '/account/orders', undefined, cookie)).status, 401);
  assert.equal((await call('POST', '/auth/sign-in', signInAs('ananya@example.com'))).status, 200);

  const stored = JSON.stringify([
    db.prepare('SELECT * FROM users').all(),
    db.prepare('SELECT * FROM sessions').all(),
  ]);
  assert.doesNotMatch(stored, /correct horse/);
  assert.doesNotMatch(stored, new RegExp(cookie.Cookie.split('=')[1]!));
});

test('the cookie can’t be read by scripts, sent by other sites or, live, sent without HTTPS', async (t) => {
  const { call, db } = await start(t);
  const local = await call('POST', '/auth/sign-up', {
    name: 'Rhea',
    phone: '9876543210',
    ...signInAs('r@example.com'),
  });
  const cookie = local.headers.getSetCookie()[0]!;
  assert.match(cookie, /^veraah=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=2592000$/);
  const live = await signIn(db, signInAs('r@example.com'), true);
  assert.match(live.cookie, /^__Host-veraah=[\w-]{43}; .*HttpOnly; SameSite=Strict; .*; Secure$/);
  assert.equal(userFor(db, live.cookie.split(';')[0]!, true)?.email, 'r@example.com');
  assert.equal(userFor(db, live.cookie.split(';')[0]!.replace('__Host-', ''), true), null);
});

test('a wrong password and an unknown email get the same answer', async (t) => {
  const { call, shopper } = await start(t);
  await shopper();
  const wrong = await call('POST', '/auth/sign-in', signInAs('ananya@example.com', 'wrong pass'));
  const unknown = await call('POST', '/auth/sign-in', signInAs('nobody@example.com'));
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
  assert.deepEqual(wrong.headers.getSetCookie(), []);
});

test('guessing is stopped after a while, however the address is written', async (t) => {
  const { call } = await start(t);
  const paths = ['/auth/sign-in', '/auth/sign-in/', '/auth/sign%2Din', '/auth//sign-in'];
  const statuses = [];
  for (let i = 0; i < 24; i += 1) {
    statuses.push((await call('POST', paths[i % 4]!, { email: 'x' })).status);
  }
  assert.deepEqual(statuses, [...Array(20).fill(400), ...Array(4).fill(429)]);
  assert.equal((await call('GET', '/products')).status, 200);
});

test('a session ends on its date', async (t) => {
  const { call, db, shopper } = await start(t);
  const cookie = await shopper();
  run(db, "UPDATE sessions SET expires_at = '2026-01-01T00:00:00.000Z'");
  assert.equal((await call('GET', '/account/orders', undefined, cookie)).status, 401);
});

test('a forgotten password: one link, once, for an hour, and everyone is signed out', async (t) => {
  const { call, db, shopper } = await start(t);
  const cookie = await shopper();
  const known = await call('POST', '/auth/forgot-password', { email: 'Ananya@example.com' });
  const unknown = await call('POST', '/auth/forgot-password', { email: 'nobody@example.com' });
  assert.equal(known.status, 200);
  assert.equal(
    known.body.message.replace('Ananya', ''),
    unknown.body.message.replace('nobody', ''),
  );
  assert.equal(db.prepare('SELECT * FROM outbox').all().length, 1);
  const token = resetToken(db);
  assert.doesNotMatch(
    JSON.stringify(db.prepare('SELECT * FROM password_resets').all()),
    new RegExp(token),
  );

  const reset = (body: object) => call('POST', '/auth/reset-password', body);
  assert.equal((await reset({ token: 'guess', password: 'a new password' })).status, 400);
  assert.equal((await reset({ token, password: 'short' })).status, 400);
  assert.equal((await reset({ token, password: 'a new password' })).status, 200);
  assert.equal((await reset({ token, password: 'a third password' })).status, 400);
  assert.equal((await call('GET', '/account/orders', undefined, cookie)).status, 401);
  const email = 'ananya@example.com';
  assert.equal((await call('POST', '/auth/sign-in', signInAs(email))).status, 401);
  assert.equal(
    (await call('POST', '/auth/sign-in', signInAs(email, 'a new password'))).status,
    200,
  );

  await call('POST', '/auth/forgot-password', { email });
  run(db, "UPDATE password_resets SET expires_at = '2026-01-01T00:00:00.000Z'");
  assert.equal((await reset({ token: resetToken(db), password: 'too late now' })).status, 400);
  await call('POST', '/auth/forgot-password', { email: 'ananya@example.com' });
  const kept = db.prepare('SELECT expires_at FROM password_resets').all();
  assert.equal(kept.length, 1, 'expired links are cleared away');
});

test('signing up with the admin’s email first does not make anyone an admin', async (t) => {
  const { call, db, shopper } = await start(t);
  const squatter = await shopper('owner@example.com');
  await setAdmin(db, 'Owner@example.com', 'the real owner’s password');
  assert.equal((await call('GET', '/admin/x', undefined, squatter)).status, 401);
  assert.equal((await call('POST', '/auth/sign-in', signInAs('owner@example.com'))).status, 401);
  const owner = await call(
    'POST',
    '/auth/sign-in',
    signInAs('owner@example.com', 'the real owner’s password'),
  );
  assert.equal(owner.body.role, 'admin');
  assert.match(owner.headers.getSetCookie()[0]!, /Max-Age=43200/);
  assert.equal((await call('GET', '/admin/x', undefined, cookieOf(owner))).status, 404);
});

test('an account shows every order with its email, and whose it is only when placed signed in', async (t) => {
  const { call, place, shopper } = await start(t);
  const ordersIn = async (cookie: Record<string, string>) =>
    (await call('GET', '/account/orders', undefined, cookie)).body;
  const guest = {
    email: 'Ananya@Example.com',
    items: [oxblood(), giftCard({ note: 'Love, Asha' })],
  };
  const { body: earlier } = await place(guest); // before there was an account

  const cookie = await shopper();
  const [linked, ...none] = await ordersIn(cookie);
  assert.equal(none.length, 0);
  assert.equal(accountOrderSchema.safeParse(linked).error, undefined);
  assert.equal(linked.id, earlier.id);
  assert.equal(linked.total, earlier.total);
  assert.equal(linked.items[0].name, 'Velvet Oxblood');
  // A stranger may have signed up with this address.
  const shown = JSON.stringify(linked);
  const { shippingAddress: a, billToken } = earlier;
  for (const secret of [a.lastName, a.street, a.city, a.pin, a.phone, billToken, 'GPay']) {
    assert.ok(!shown.includes(secret), `it shows ${secret}`);
  }
  assert.doesNotMatch(shown, /ananya|rhea|asha/i);

  // Placed while signed in: everything, whichever address was typed in it.
  const { body: own } = await place({ email: 'other@example.com' }, cookie);
  assert.deepEqual((await ordersIn(cookie))[0], own);
  // The typed address has it too, without whose it is.
  const [theirs] = await ordersIn(await shopper('other@example.com'));
  assert.equal(theirs.id, own.id);
  assert.equal(theirs.shippingAddress, undefined);
  assert.deepEqual(await ordersIn(await shopper('stranger@example.com')), []);
});

test('an account shows its custom sets, and opens those sent while signed in', async (t) => {
  const { call, shopper } = await start(t);
  const request = {
    measurements: '14, 11, 12, 11, 8 mm',
    designNotes: 'Ivory with fine gold lines',
    budget: 3500,
    name: 'Ananya Mehta',
    email: 'Ananya@example.com',
    whatsapp: '9876543210',
  };
  const { body: before } = await call('POST', '/custom-orders', request);
  const cookie = await shopper();
  const { body: after } = await call('POST', '/custom-orders', request, cookie);
  const { body: list } = await call('GET', '/account/custom-orders', undefined, cookie);
  assert.deepEqual(
    list.map(({ createdAt, ...rest }: { createdAt: string }) => (assert.ok(createdAt), rest)),
    [
      { id: after.reference, status: 'new', token: after.token },
      { id: before.reference, status: 'new' },
    ],
  );
  const stranger = await shopper('stranger@example.com');
  assert.deepEqual((await call('GET', '/account/custom-orders', undefined, stranger)).body, []);
  assert.equal((await call('GET', '/account/custom-orders')).status, 401);
});

test('the saved profile belongs to its account', async (t) => {
  const { call, shopper } = await start(t);
  const cookie = await shopper();
  const hand = { thumb: 1, index: 5, middle: 4, ring: 5, pinky: 8 };
  const profile = { leftHand: hand, rightHand: hand, addresses: [] };
  const read = async (who: { Cookie: string }) =>
    (await call('GET', '/account/profile', undefined, who)).body;
  assert.equal(await read(cookie), null);
  assert.equal((await call('PUT', '/account/profile', profile, cookie)).status, 200);
  assert.deepEqual(await read(cookie), profile);
  assert.equal(await read(await shopper('stranger@example.com')), null);
  const bad = { ...profile, leftHand: { ...hand, thumb: 12 } };
  assert.equal((await call('PUT', '/account/profile', bad, cookie)).status, 400);
});

test('one IPv6 home counts as one visitor, and IPv4 visitors stay apart', () => {
  const same = visitorOf('2001:db8:1:2:aaaa::1');
  assert.equal(visitorOf('2001:db8:1:2:bbbb:cccc:dddd:eeee'), same);
  assert.equal(visitorOf('2001:DB8:1:2::9'), same);
  assert.notEqual(visitorOf('2001:db8:1:3::1'), same);
  assert.equal(visitorOf('2001:db8::1'), visitorOf('2001:db8:0:0:5::1'));
  assert.equal(visitorOf('fe80::1%eth0'), visitorOf('fe80::2%eth0'));
  assert.equal(visitorOf('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(visitorOf('203.0.113.8'), '203.0.113.8');
});

test('guessing from many addresses of one IPv6 home is stopped too', async (t) => {
  const { call } = await start(t, {
    config: { shopOrigins: [SHOP], trustProxy: true, secureCookies: false, payments: 'off' },
  });
  const guess = (from: string) =>
    call('POST', '/auth/sign-in', signInAs('x@example.com'), { 'X-Forwarded-For': from });
  for (let i = 1; i <= 20; i += 1) {
    assert.equal((await guess(`2001:db8:1:2::${i.toString(16)}`)).status, 401);
  }
  assert.equal((await guess('2001:db8:1:2::ffff')).status, 429);
  assert.equal((await guess('2001:db8:1:3::1')).status, 401);
});
