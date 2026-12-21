/** Money and stock: the server decides both, whatever the browser says. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderSchema, type Order } from '@/lib/schemas';
import { run } from '../src/db.ts';
import type { Payments } from '../src/payments.ts';
import { orderById, patchOrder, placeOrder, quote } from '../src/orders.ts';
import { saveSettings, getSettings } from '../src/settings.ts';
import { checkout, eveningDuo, oxblood, OXBLOOD, start } from './helpers.ts';

const orderCount = (db: Parameters<typeof run>[0]) =>
  (db.prepare('SELECT count(*) AS n FROM orders').get() as { n: number }).n;
const emails = (db: Parameters<typeof run>[0]) =>
  db.prepare('SELECT recipient, subject, body FROM outbox ORDER BY id').all() as {
    recipient: string;
    subject: string;
    body: string;
  }[];

test('an order is priced, paid, saved and taken from stock', async (t) => {
  const { place, stockOf, db } = await start(t);
  const { status, body } = await place({
    promoCode: 'veraah10',
    expectedTotal: 1248,
    notes: 'Ring the bell',
  });
  assert.equal(status, 201);
  const order = orderSchema.parse(body);
  assert.equal(order.id, 'VRH-2049');
  assert.equal(order.subtotal, 1299);
  assert.equal(order.discount, 130);
  assert.equal(order.shipping, 79);
  assert.equal(order.total, 1248);
  assert.equal(order.promoCode, 'VERAAH10');
  assert.equal(order.paymentStatus, 'paid');
  assert.equal(order.paymentLabel, 'UPI (GPay)');
  assert.equal(order.items[0]!.optionsLabel, 'Almond · Medium · Size S');
  assert.equal('notes' in body, false, 'the team’s notes stay with the team');
  assert.equal(stockOf(OXBLOOD), 11);
  assert.equal(emails(db).length, 1);
  assert.match(emails(db)[0]!.body, /1 × Velvet Oxblood · Almond · Medium · Size S: ₹1,299/);
  assert.equal((await place()).body.id, 'VRH-2050');
});

test('two shoppers want the last one: one gets it, the other is told', async (t) => {
  const { place, stockOf, setStock, db } = await start(t);
  setStock(OXBLOOD, 1);
  const answers = await Promise.all(
    ['a@example.com', 'b@example.com'].map((email) => place({ email })),
  );
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409]);
  const refused = answers.find((a) => a.status === 409)!.body;
  assert.equal(refused.code, 'sold-out');
  assert.match(refused.error, /Velvet Oxblood · Almond · Medium · Size S is sold out/);
  assert.equal(stockOf(OXBLOOD), 0);
  assert.equal(orderCount(db), 1);
});

test('stock is counted across lines and bundles, and a refusal takes nothing', async (t) => {
  const { place, stockOf, setStock, db } = await start(t);
  const full = 'set-velvet-oxblood:almond:medium:24-Nail Full Set'; // the one inside the duo
  setStock(full, 2);
  const single = oxblood({ key: full, variantId: full, qty: 2 });
  const { status, body } = await place({ items: [single, eveningDuo()] });
  assert.equal(status, 409);
  assert.match(body.error, /Evening Duo is sold out/);
  assert.equal(stockOf(full), 2);
  assert.equal(orderCount(db), 0);

  const duo = await place({ items: [eveningDuo({ qty: 2 })] });
  assert.equal(duo.status, 201);
  assert.equal(stockOf(full), 0);
  const some = await place({ items: [oxblood({ qty: 10 })] });
  assert.equal(some.status, 201);
  const few = await place({ items: [oxblood({ qty: 3 })] });
  assert.match(few.body.error, /Only 2 left of Velvet Oxblood/);
});

test('a changed price in the browser is never charged', async (t) => {
  const { place, db } = await start(t);
  const { status, body } = await place({ items: [oxblood({ unitPrice: 1, name: '<b>Free</b>' })] });
  assert.equal(status, 409);
  assert.equal(body.code, 'price-changed');
  assert.deepEqual(body.changes, [
    { label: 'Velvet Oxblood · Almond · Medium · Size S', from: 1, to: 1299 },
  ]);
  assert.equal(body.items[0].unitPrice, 1299);
  assert.equal(orderCount(db), 0);

  // Even an accepted order takes its words from the catalogue, not the browser.
  const renamed = await place({ items: [oxblood({ name: '<b>Free</b>' })] });
  assert.equal(renamed.body.items[0].name, 'Velvet Oxblood');
});

test('a fee that changed since the page was opened stops the order and shows the new total', async (t) => {
  const { place, db } = await start(t);
  const cod = { paymentMethod: 'cod', paymentDetail: undefined, expectedTotal: 1428 };
  const settings = getSettings(db);
  saveSettings(db, { ...settings, shipping: { ...settings.shipping, codFee: 200 } });
  const { status, body } = await place(cod);
  assert.equal(status, 409);
  assert.equal(body.code, 'total-changed');
  assert.equal(body.totals.total, 1578);
  assert.equal(orderCount(db), 0);
  assert.equal((await place({ ...cod, expectedTotal: 1578 })).status, 201);
});

test('codes that don’t work are refused, not dropped', async (t) => {
  const { place, db } = await start(t);
  const refused = async (promoCode: string, error: RegExp) => {
    const { status, body } = await place({ promoCode });
    assert.equal(status, 409);
    assert.equal(body.code, 'promo');
    assert.match(body.error, error);
  };
  await refused('BRIDAL20', /isn’t active right now/);
  await refused('NOPE', /isn’t a valid code/);
  await refused('VELVET250', /Add ₹700 more/);
  assert.equal(orderCount(db), 0);
});

test('a quote gives today’s prices and says what changed', async (t) => {
  const { call } = await start(t);
  const { status, body } = await call('POST', '/quote', {
    items: [oxblood({ unitPrice: 999 }), eveningDuo()],
    promoCode: 'VERAAH10',
    shippingMethod: 'express',
    paymentMethod: 'cod',
  });
  assert.equal(status, 200);
  assert.equal(body.changes.length, 1);
  assert.equal(body.totals.subtotal, 1299 + 2149);
  assert.equal(body.totals.total, 3448 - 345 + 149 + 50);
  const paused = await call('POST', '/quote', { items: [oxblood()], promoCode: 'BRIDAL20' });
  assert.match(paused.body.totals.promoError, /isn’t active/);
  const gone = await call('POST', '/quote', { items: [oxblood({ variantId: 'nope' })] });
  assert.equal(gone.status, 409);
  assert.equal(gone.body.code, 'unavailable');
});

test('a declined card leaves no order, no missing stock and no email', async (t) => {
  const { place, stockOf, db } = await start(t);
  const { status, body } = await place({ paymentMethod: 'card', paymentDetail: '0002' });
  assert.equal(status, 402);
  assert.equal(body.code, 'payment-failed');
  assert.equal(stockOf(OXBLOOD), 12);
  assert.equal(orderCount(db), 0);
  assert.equal(emails(db).length, 0);
  assert.equal((await place({ paymentMethod: 'card', paymentDetail: '4242' })).status, 201);
});

test('when it isn’t known whether the shopper paid, the order is kept to be checked', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const { place, stockOf, db } = await start(t, {
    payments: {
      charge: () => Promise.reject(new Error('timeout: secret-host')),
      refund: async () => {},
    },
  });
  const headers = { 'Idempotency-Key': 'a1b2c3d4-e5f6-7890' };
  const { status, body } = await place({}, headers);
  assert.equal(status, 502);
  assert.equal(body.code, 'payment-unconfirmed');
  assert.match(body.error, /VRH-2049\. Please don’t pay again/);
  assert.doesNotMatch(body.error, /secret/);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(stockOf(OXBLOOD), 11);
  assert.equal(orderById(db, 'VRH-2049').paymentStatus, 'pending');
  assert.equal((await place({}, headers)).status, 409, 'trying again does not charge again');
  assert.equal(orderCount(db), 1);

  const patch = (status: string) =>
    patchOrder(db, null, 'VRH-2049', { status, awb: '1', courier: 'x' });
  await assert.rejects(patch('shipped'), /hasn’t been paid for/);
  await patch('cancelled');
  assert.equal(stockOf(OXBLOOD), 12);
});

test('cancelling an order while it is being paid returns the stock once', async (t) => {
  const payments: Payments = {
    charge: async ({ orderId }) => {
      await patchOrder(server.db, payments, orderId, { status: 'cancelled' });
      return 'pay_1';
    },
    refund: async () => {},
  };
  const server = await start(t, { payments });
  const { body } = await server.place();
  assert.equal(body.status, 'cancelled');
  assert.equal(body.paymentStatus, 'paid', 'so the team can see it has to be refunded');
  assert.equal(server.stockOf(OXBLOOD), 12);
});

test('the shopper pays only after the stock is set aside', async (t) => {
  let seen: { stock: number; status: string } | undefined;
  const server = await start(t, {
    payments: {
      charge: async ({ orderId, amount }) => {
        const row = server.db.prepare('SELECT data FROM orders').get() as { data: string };
        const order = JSON.parse(row.data) as Order;
        assert.equal(order.id, orderId);
        assert.equal(amount, 1378);
        seen = { stock: server.stockOf(OXBLOOD), status: order.paymentStatus };
        return 'pay_1';
      },
      refund: async () => {},
    },
  });
  await server.place();
  assert.deepEqual(seen, { stock: 11, status: 'pending' });
});

test('with online payment off, only cash on delivery works', async (t) => {
  const { place } = await start(t, {
    config: { shopOrigins: [], trustProxy: false, secureCookies: false, payments: 'off' },
  });
  const upi = await place();
  assert.equal(upi.status, 503);
  assert.equal(upi.body.code, 'payment-unavailable');
  const cod = await place({ paymentMethod: 'cod' });
  assert.equal(cod.status, 201);
  assert.equal(cod.body.paymentStatus, 'pending');
  assert.equal(cod.body.codFee, 50);
});

test('a double click buys once', async (t) => {
  const { place, stockOf, db } = await start(t);
  const headers = { 'Idempotency-Key': 'a1b2c3d4-e5f6-7890' };
  const first = await place({}, headers);
  const second = await place({}, headers);
  assert.deepEqual(second.body, first.body);
  assert.equal(orderCount(db), 1);
  assert.equal(stockOf(OXBLOOD), 11);
  const stranger = await place({ email: 'x@example.com' }, headers);
  assert.equal(stranger.status, 409);
  assert.doesNotMatch(JSON.stringify(stranger.body), /Ananya/);
  assert.equal((await place({}, { 'Idempotency-Key': 'short' })).status, 400);

  const both = { 'Idempotency-Key': 'at-the-very-same-time' };
  const pair = await Promise.all([1, 2].map(() => place({}, both)));
  assert.ok(pair.some((a) => a.status === 201));
  assert.equal(orderCount(db), 2);
});

test('what checkout refuses', async (t) => {
  const { place } = await start(t);
  const refused = async (patch: object, field: string, status = 400) => {
    const answer = await place(patch);
    assert.equal(answer.status, status, JSON.stringify(answer.body));
    assert.ok(field in answer.body.fields, JSON.stringify(answer.body));
  };
  const address = checkout().shippingAddress;
  await refused({ paymentMethod: 'card', paymentDetail: '4111111111111111' }, 'paymentDetail');
  await refused({ email: 'nope' }, 'email');
  await refused({ expectedTotal: undefined }, 'expectedTotal');
  await refused({ items: [oxblood({ qty: 11 })] }, 'items.0.qty');
  await refused({ shippingAddress: { ...address, pin: '12' } }, 'shippingAddress.pin');
  await refused({ shippingAddress: { ...address, pin: '900001' } }, 'shippingAddress.pin', 409);
});

test('gift cards: their own price, never cash on delivery, never dated in the past', async (t) => {
  const { db } = await start(t);
  const now = new Date('2026-12-22T06:00:00Z');
  const card = (deliveryDate: string) => ({
    key: 'giftcard:1',
    kind: 'gift-card' as const,
    name: 'x',
    image: 'x',
    unitPrice: 1,
    qty: 1,
    giftCard: {
      amount: 2000,
      recipientName: 'Rhea',
      recipientEmail: 'rhea@example.com',
      deliveryDate,
    },
  });
  assert.throws(() => quote(db, { items: [card('2026-12-21')] }, now), /has passed/);
  assert.equal(quote(db, { items: [card('2026-12-22')] }, now).totals.total, 2000);
  const place = (patch: object) =>
    placeOrder(
      db,
      { charge: async () => 'pay_1', refund: async () => {} },
      {
        ...checkout({ items: [{ ...card('2026-12-24'), unitPrice: 2000 }], ...patch }),
        expectedTotal: 2000,
      },
      { user: null, idempotencyKey: undefined },
      now,
    );
  for (const amount of [1, 499, 10001, 2000.5]) {
    const { giftCard, ...line } = card('2026-12-22');
    assert.throws(() =>
      quote(db, { items: [{ ...line, giftCard: { ...giftCard, amount } }] }, now),
    );
  }
  await assert.rejects(place({ paymentMethod: 'cod' }), /cannot be paid cash on delivery/);
  const order = await place({});
  assert.equal(order.etaLabel, 'by email on 24 Dec 2026');
  assert.equal(order.shipping, 0);
});

test('tracking needs the number and the email it was placed with', async (t) => {
  const { call, place } = await start(t);
  await place();
  const track = (orderNumber: string, email: string) =>
    call('POST', '/orders/track', { orderNumber, email });
  const found = await track('#vrh-2049', 'Ananya@Example.com');
  assert.equal(found.status, 200);
  assert.equal(orderSchema.parse(found.body).id, 'VRH-2049');
  const wrongEmail = await track('VRH-2049', 'other@example.com');
  const wrongNumber = await track('VRH-2050', 'ananya@example.com');
  assert.equal(wrongEmail.status, 404);
  assert.deepEqual(wrongEmail.body, wrongNumber.body);
});
