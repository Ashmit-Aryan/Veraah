/** UPI by hand: the shopper pays the owner's UPI ID, and only the owner's look at the bank makes it "paid". */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { AppOptions } from '../src/app.ts';
import { all, one, run, type Db } from '../src/db.ts';
import { orderById, patchOrder } from '../src/orders.ts';
import { cancelUnpaid } from '../src/upi.ts';
import { checkout, giftCard, pusher, PUSHER, SHOP, start } from './helpers.ts';

const UPI = { id: 'veraah@okaxis', name: 'Veraah' };
const config = {
  shopOrigins: [SHOP],
  trustProxy: false,
  secureCookies: false,
  payments: 'upi' as const,
  upi: UPI,
};
const UTR = '412345678901';
const TEAM = 'care@veraah.in';
const HOUR = 3_600_000;
const later = (hours: number) => new Date(Date.now() + hours * HOUR);
const mails = (db: Db, to: string) =>
  all<{ subject: string; body: string }>(
    db,
    'SELECT subject, body FROM outbox WHERE recipient = ? ORDER BY id',
    to,
  );

async function shopByHand(t: TestContext, options: Partial<AppOptions> = {}) {
  const shop = await start(t, { config, ...options });
  const owner = await shop.admin();
  return {
    ...shop,
    owner,
    openPay: (token: string) => shop.call('POST', '/pay', { token }),
    sendUtr: (token: string, utr: string) => shop.call('POST', '/pay/utr', { token, utr }),
    decide: (id: string, body: object) => owner('POST', `/admin/orders/${id}/payment`, body),
  };
}

test('by WhatsApp, the link opens the page to pay on, and never the bill', async (t) => {
  const { db, call, place, openPay, sendUtr, decide } = await shopByHand(t);
  run(db, "INSERT INTO whatsapp (id, number, linked_at) VALUES (1, '9000000001', 'x')");
  const { body: order } = await place({ items: [pusher()] });
  const { body: other } = await place({ items: [pusher()] });
  await sendUtr(order.billToken, UTR);
  await decide(order.id, { received: false, utr: UTR });
  const news = all<{ body: string; whatsapp: string | null }>(
    db,
    'SELECT body, whatsapp FROM outbox WHERE recipient = ? AND body LIKE ? ORDER BY id',
    checkout().email,
    '%/pay/#%',
  );
  assert.deepEqual(
    news.map(({ whatsapp }) => whatsapp),
    [null, checkout().phone, null, checkout().phone, null, checkout().phone],
  );
  const tokenIn = (body: string) => /\/pay\/#(\S+)/.exec(body)![1]!;
  const texts = news.filter(({ whatsapp }) => whatsapp !== null).map(({ body }) => body);
  for (const body of texts) {
    assert.ok(!body.includes(order.billToken) && !body.includes(other.billToken));
  }
  const [token, otherToken, again] = texts.map(tokenIn) as [string, string, string];
  assert.equal(again, token, 'the same link both times');

  const page = await openPay(token);
  assert.equal(page.status, 200, JSON.stringify(page.body));
  assert.equal(page.body.id, order.id);
  assert.equal(page.body.total, 199);
  assert.deepEqual(page.body.upi, UPI);
  assert.equal(
    page.body.billToken,
    null,
    'a stranger with a mistyped number gets no way to the bill',
  );
  assert.equal((await openPay(order.billToken)).body.billToken, order.billToken);
  assert.equal((await call('POST', '/bill', { token })).status, 404);

  const sent = await sendUtr(token, UTR);
  assert.equal(sent.body.utr, UTR);
  assert.equal(sent.body.billToken, null);

  const secret = token.split('-')[1]!;
  const wrong = [
    otherToken.replace(/^\d+/, '1001'),
    `1001-${'a'.repeat(32)}`,
    `9999-${secret}`,
    secret,
    '1001-',
    '1001',
  ];
  for (const guess of wrong) assert.equal((await openPay(guess)).status, 404, guess);
});

test('an order waits unpaid until the owner has seen the money', async (t) => {
  const { db, call, place, owner, openPay, sendUtr, decide, stockOf } = await shopByHand(t);
  assert.deepEqual((await call('GET', '/settings')).body.payments, {
    methods: ['upi'],
    demo: false,
    byHand: true,
    giftCards: false,
  });

  const { status, body: order } = await place({ items: [pusher()] });
  assert.equal(status, 201);
  assert.equal(order.paymentStatus, 'pending');
  assert.equal(order.paymentLabel, 'UPI', 'nobody knows yet which app');
  assert.equal(stockOf(PUSHER), 11);
  const [asks] = mails(db, checkout().email);
  assert.match(asks!.subject, /^Pay for your Veraah order VRH-1001$/);
  assert.ok(asks!.body.includes(`/pay/#${order.billToken}`));
  assert.match(asks!.body, /₹199/);

  const token = order.billToken;
  const page = (await openPay(token)).body;
  assert.deepEqual(page.upi, UPI);
  assert.equal(page.total, 199);
  assert.equal('shippingAddress' in page, false);
  assert.ok((await owner('PATCH', '/admin/orders/VRH-1001', { status: 'packed' })).body.fields);

  assert.ok((await sendUtr(token, '12345')).body.fields.utr);
  assert.equal((await sendUtr(token, '4123 4567 8901')).body.utr, UTR);
  const team = mails(db, TEAM);
  assert.equal(team.length, 1);
  assert.match(team[0]!.body, /₹199.*412345678901/s);
  assert.ok(team[0]!.body.includes('/admin/orders/?order=VRH-1001'));
  assert.equal(orderById(db, 'VRH-1001').paymentStatus, 'pending', 'a number is no proof');

  assert.equal((await call('POST', '/admin/orders/VRH-1001/payment', {})).status, 401);
  const paid = await decide('VRH-1001', { received: true, utr: UTR });
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  assert.equal(paid.body.paymentStatus, 'paid');
  assert.equal(paid.body.utr, UTR);
  assert.match(mails(db, checkout().email).at(-1)!.subject, /^Your Veraah order VRH-1001$/);
  assert.equal((await decide('VRH-1001', { received: true, utr: UTR })).status, 409, 'only once');
  assert.equal(mails(db, checkout().email).length, 2);
});

test('a UTR pays for one order only', async (t) => {
  const { place, sendUtr, decide } = await shopByHand(t);
  const first = (await place()).body;
  const second = (await place({ email: 'b@example.com' })).body;
  await sendUtr(first.billToken, UTR);
  const refused = await sendUtr(second.billToken, UTR);
  assert.match(refused.body.fields.utr, /another order/);
  assert.doesNotMatch(JSON.stringify(refused.body), /VRH-1001/);
  const byOwner = await decide(second.id, { received: true, utr: UTR });
  assert.match(byOwner.body.fields.utr, /VRH-1001/);
});

test('the shopper can correct the number, which emails the owner once', async (t) => {
  const { db, place, sendUtr, decide } = await shopByHand(t);
  const { billToken, id } = (await place()).body;
  await sendUtr(billToken, UTR);
  assert.equal((await sendUtr(billToken, '512345678901')).body.utr, '512345678901');
  assert.equal(mails(db, TEAM).length, 1);
  // The owner looked for the old number.
  assert.equal((await decide(id, { received: false, utr: UTR })).status, 409);
});

test('when the owner can’t find the payment, the shopper is asked for the number again', async (t) => {
  const { db, place, openPay, sendUtr, decide } = await shopByHand(t);
  const { billToken, id } = (await place()).body;
  assert.equal(
    (await decide(id, { received: false, utr: UTR })).status,
    409,
    'nothing to look for',
  );
  await sendUtr(billToken, UTR);
  run(db, "UPDATE orders SET created_at = '2026-01-01T00:00:00.000Z'"); // days went by meanwhile
  const refused = await decide(id, { received: false, utr: UTR });
  assert.equal(refused.status, 200, JSON.stringify(refused.body));
  assert.equal(refused.body.utr, undefined);
  const mail = mails(db, checkout().email).at(-1)!;
  assert.match(mail.body, /412345678901/);
  assert.match(mail.body, /don’t pay again/);
  assert.ok(mail.body.includes(`/pay/#${billToken}`));
  assert.equal((await openPay(billToken)).body.refusedUtr, UTR);
  await cancelUnpaid(db, later(1));
  assert.equal(orderById(db, id).status, 'new', 'there is time to answer');
  assert.equal((await sendUtr(billToken, UTR)).body.utr, UTR, 'the bank may just have been slow');
});

test('the owner can type the number of someone who paid and forgot it', async (t) => {
  const { place, decide } = await shopByHand(t);
  const { id } = (await place()).body;
  assert.ok((await decide(id, { received: true, utr: '' })).body.fields.utr);
  assert.equal((await decide(id, { received: true, utr: UTR })).body.paymentStatus, 'paid');
});

test('an order nobody paid for is cancelled after a day, and only such an order', async (t) => {
  const { db, place, sendUtr, stockOf } = await shopByHand(t);
  const unpaid = (await place({ items: [pusher()] })).body;
  const told = (await place({ items: [pusher()], email: 'b@example.com' })).body;
  await sendUtr(told.billToken, UTR);
  // Pending for another reason: money may have been taken, so the owner looks at it.
  const unclear = (await place({ items: [pusher()], email: 'c@example.com' })).body;
  run(db, 'UPDATE orders SET pay_by = NULL WHERE number = 1003');

  await cancelUnpaid(db, later(23));
  assert.equal(orderById(db, unpaid.id).status, 'new');
  await cancelUnpaid(db, later(25));
  assert.equal(orderById(db, unpaid.id).status, 'cancelled');
  assert.equal(orderById(db, told.id).status, 'new');
  assert.equal(orderById(db, unclear.id).status, 'new');
  assert.equal(stockOf(PUSHER), 10);
  assert.match(mails(db, checkout().email).at(-1)!.body, /didn’t reach us.*reply/s);
});

test('a number sent after the order was cancelled still reaches the owner, who can refund it', async (t) => {
  const { db, place, sendUtr, decide, owner, stockOf } = await shopByHand(t);
  const { billToken, id } = (await place({ items: [pusher()] })).body;
  await cancelUnpaid(db, later(25));
  assert.equal((await sendUtr(billToken, UTR)).body.utr, UTR);
  assert.match(mails(db, TEAM)[0]!.body, /cancelled/);
  const paid = await decide(id, { received: true, utr: UTR });
  assert.deepEqual([paid.body.status, paid.body.paymentStatus], ['cancelled', 'paid']);
  const refunded = await owner('PATCH', `/admin/orders/${id}`, { status: 'refunded' });
  assert.equal(refunded.body.paymentStatus, 'refunded');
  assert.equal(stockOf(PUSHER), 12);
});

test('a refund by hand asks no provider, also after the shop has moved to one', async (t) => {
  const { db, place, decide } = await shopByHand(t);
  const { id } = (await place()).body;
  await decide(id, { received: true, utr: UTR });
  const provider = { charge: async () => 'pay_1', refund: () => assert.fail('nothing to ask') };
  const refunded = await patchOrder(db, provider, id, { status: 'refunded' });
  assert.equal(refunded.paymentStatus, 'refunded');
});

test('trying again after a lost connection leads to the same unpaid order', async (t) => {
  const { db, place } = await shopByHand(t);
  const headers = { 'Idempotency-Key': 'a1b2c3d4-e5f6-7890' };
  const first = await place({}, headers);
  const again = await place({}, headers);
  assert.equal(again.status, 201);
  assert.equal(again.body.id, first.body.id);
  assert.equal(one<{ n: number }>(db, 'SELECT count(*) AS n FROM orders')!.n, 1);
});

test('only UPI is taken, and no gift cards', async (t) => {
  const { place } = await shopByHand(t);
  assert.ok(
    (await place({ paymentMethod: 'card', paymentDetail: '4242' })).body.fields.paymentMethod,
  );
  assert.equal((await place({ items: [giftCard()] })).status, 409);
});

test('a custom set is only made once the owner has seen the money', async (t) => {
  const { db, call, owner, sendUtr, decide } = await shopByHand(t);
  const { token, reference } = (
    await call('POST', '/custom-orders', {
      measurements: '14, 11, 12, 11, 8 mm',
      designNotes: 'Ivory with fine gold lines',
      budget: 3500,
      name: 'Ananya Mehta',
      email: checkout().email,
      whatsapp: '9876543210',
    })
  ).body;
  const path = `/admin/custom-requests/${reference}`;
  await owner('PATCH', path, { quote: 2800, makingDays: 7, message: 'We can paint this for you.' });
  const pay = () =>
    call('POST', '/custom-orders/pay', {
      ...checkout({ email: undefined, items: undefined }),
      token,
      expectedTotal: 2800,
    });
  const { order, status } = (await pay()).body;
  assert.deepEqual([status, order.paymentStatus], ['quoted', 'pending']);
  assert.doesNotMatch(JSON.stringify(mails(db, TEAM)), /It is paid/);
  assert.equal((await pay()).body.order.id, order.id, 'paying twice makes one order');

  // Not paid in time: the same page takes it again, as a new order.
  await cancelUnpaid(db, later(25));
  assert.match(
    mails(db, checkout().email).at(-1)!.body,
    /If you did pay, write to us on your private page/,
  );
  const again = (await pay()).body.order;
  assert.notEqual(again.id, order.id);
  assert.equal(again.paymentStatus, 'pending');

  await sendUtr(again.billToken, UTR);
  await decide(again.id, { received: true, utr: UTR });
  const page = (await call('POST', '/custom-orders/open', { token })).body;
  assert.deepEqual([page.status, page.order.paymentStatus], ['accepted', 'paid']);
});

test('only the owner’s word that the money came books a real parcel', async (t) => {
  let booked = 0;
  const { place, decide, owner } = await shopByHand(t, {
    courier: {
      name: 'Delhivery',
      test: false,
      serves: async () => true,
      book: async () => `AWB${++booked}`,
      reweigh: async () => {},
      cancel: async () => {},
      pickup: async () => 'Pickup asked for tomorrow.',
      label: async () => 'https://labels.example.com/1.pdf',
      track: async () => [],
    },
  });
  const { id } = (await place()).body;
  const at = `/admin/orders/${id}`;
  assert.ok((await owner('PATCH', at, { status: 'packed' })).body.fields.status);
  assert.equal(booked, 0);
  const paid = (await decide(id, { received: true, utr: UTR })).body;
  assert.deepEqual([paid.status, paid.tracking.awb], ['new', 'AWB1']);
  const packed = (await owner('PATCH', at, { status: 'packed' })).body;
  assert.equal(packed.parcel.pickup, 'Pickup asked for tomorrow.');
  assert.equal(booked, 1);
});
