/** Delhivery: what it is asked, what its answers mean, and who may have a parcel booked. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { Order } from '@/lib/schemas';
import { run } from '../src/db.ts';
import { delhivery, type Courier } from '../src/delivery.ts';
import { checkout, giftCard, start } from './helpers.ts';

const order = {
  id: 'VRH-1001',
  total: 1399,
  customer: { name: 'Ananya Mehta' },
  shippingAddress: { ...checkout().shippingAddress, street: '14B; Hill & Sea #2, 50% \\ end' },
  items: [{ qty: 2 }],
} as Order;

/** Delhivery answering one thing; gives the client and what it was asked. */
function answering(t: TestContext, body: unknown, status = 200, live = false) {
  const asked: { url: string; init: RequestInit }[] = [];
  t.mock.restoreAll(); // one on top of another would not all be taken away after the test
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    asked.push({ url, init });
    if (body instanceof Error) throw body;
    return Response.json(body, { status });
  });
  t.mock.method(console, 'error', () => {});
  return { client: delhivery({ token: 'KEY', pickup: 'Noida Studio', test: !live }), asked };
}
const place = (patch: object) => ({
  delivery_codes: [{ postal_code: { pin: 400050, pre_paid: 'Y', remarks: '', ...patch } }],
});

test('a PIN code is served when prepaid parcels go there today', async (t) => {
  const { client, asked } = answering(t, place({}), 200, true);
  assert.equal(await client.serves('400050'), true);
  assert.equal(
    asked[0]!.url,
    'https://track.delhivery.com/c/api/pin-codes/json/?filter_codes=400050',
  );
  assert.equal((asked[0]!.init.headers as Record<string, string>).Authorization, 'Token KEY');
  for (const no of [
    { delivery_codes: [] },
    place({ pre_paid: 'N' }),
    place({ remarks: 'Embargo' }),
    place({ pin: 400051 }),
  ]) {
    assert.equal(await answering(t, no).client.serves('400050'), false);
  }
  await assert.rejects(answering(t, { error: 'odd' }).client.serves('400050'));
  await assert.rejects(answering(t, {}, 401).client.serves('400050'), /DELHIVERY_TOKEN/);
});

test('booking sends the parcel, with any character in the address, and gives its number', async (t) => {
  const done = { success: true, packages: [{ status: 'Success', waybill: '84930110001' }] };
  const { client, asked } = answering(t, done);
  assert.equal(await client.book(order, 180), '84930110001');
  assert.equal(asked[0]!.url, 'https://staging-express.delhivery.com/api/cmu/create.json');
  const sent = new URLSearchParams(String(asked[0]!.init.body));
  assert.equal(sent.get('format'), 'json');
  const { shipments, pickup_location } = JSON.parse(sent.get('data')!);
  assert.deepEqual(pickup_location, { name: 'Noida Studio' });
  assert.equal(shipments.length, 1);
  assert.equal(shipments[0].add, order.shippingAddress.street);
  assert.equal(shipments[0].payment_mode, 'Prepaid');
  assert.equal(shipments[0].weight, '180');
  assert.equal(shipments[0].quantity, '2');
  assert.equal('email' in shipments[0], false);
});

test('a refusal with status 200 is not a booking, and an unclear answer says where to look', async (t) => {
  const refused = (remarks: unknown) => ({
    success: false,
    packages: [{ status: 'Fail', remarks }],
  });
  const book = (body: unknown, status?: number) =>
    answering(t, body, status).client.book(order, 180);
  await assert.rejects(book(refused(['Wallet is empty'])), /didn’t book it: Wallet is empty/);
  await assert.rejects(book(refused('Duplicate Order Id')), /already booked/);
  await assert.rejects(book({ success: false, rmk: 'No such warehouse', packages: [] }), /No such/);
  await assert.rejects(book({ packages: [{ status: 'Success', waybill: '' }] }), /didn’t book/);
  await assert.rejects(book({}, 500), /Look for VRH-1001 in Delhivery One/);
  await assert.rejects(book(new Error('timeout')), /Look for VRH-1001 in Delhivery One/);
});

const fake = (patch: Partial<Courier> = {}): Courier => ({
  name: 'Delhivery',
  test: true,
  serves: async () => true,
  book: async () => 'AWB1',
  ...patch,
});

test('the courier decides which PIN codes can be ordered to', async (t) => {
  const { call, place } = await start(t, { courier: fake({ serves: async () => false }) });
  assert.equal((await call('GET', '/delivery/400050')).body.serviceable, false);
  assert.equal((await call('GET', '/delivery/4000')).body.ok, false);
  const { status, body } = await place();
  assert.equal(status, 409);
  assert.match(body.fields['shippingAddress.pin'], /don’t deliver/);
  assert.equal((await place({ items: [giftCard()] })).status, 201, 'gift cards go by email');
});

test('when the courier doesn’t answer, the shop still sells', async (t) => {
  t.mock.method(console, 'error', () => {});
  const down = fake({ serves: () => Promise.reject(new Error('down')) });
  const { call, place } = await start(t, { courier: down });
  assert.equal((await call('GET', '/delivery/400050')).body.serviceable, true);
  assert.equal((await place()).status, 201);
});

test('the admin books a parcel once, and the order is not shipped yet', async (t) => {
  let booked = 0;
  const courier = fake({
    book: async (_, grams) => {
      booked += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return `AWB${grams}`;
    },
  });
  const { call, place, admin, db } = await start(t, { courier });
  await place();
  const owner = await admin();
  const book = (body: object, id = 'VRH-1001') => owner('POST', `/admin/orders/${id}/parcel`, body);
  assert.equal((await call('GET', '/settings')).body.booksParcels, true);
  assert.equal((await call('POST', '/admin/orders/VRH-1001/parcel', { grams: 1 })).status, 401);
  assert.ok((await book({ grams: 0 })).body.fields.grams);

  const answers = await Promise.all([book({ grams: 180 }), book({ grams: 180 })]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409]);
  assert.equal(booked, 1);
  const saved = (await owner('GET', '/admin/orders/VRH-1001')).body;
  assert.deepEqual(saved.tracking, { courier: 'Delhivery', awb: 'AWB180' });
  assert.equal(saved.status, 'new');
  assert.match((await book({ grams: 180 })).body.error, /already has a tracking number/);

  await place({ items: [giftCard()] });
  assert.match((await book({ grams: 1 }, 'VRH-1002')).body.error, /by email/);
  await place();
  run(
    db,
    `UPDATE orders SET data = json_set(data, '$.paymentStatus', 'pending') WHERE number = 1003`,
  );
  assert.match((await book({ grams: 1 }, 'VRH-1003')).body.error, /isn’t paid/);
  await place();
  await owner('PATCH', '/admin/orders/VRH-1004', { status: 'refunded' });
  assert.match((await book({ grams: 1 }, 'VRH-1004')).body.error, /already refunded/);
  assert.equal(booked, 1);
});

test('pretend money never books a real parcel, and a failed booking can be tried again', async (t) => {
  const real = fake({ test: false, book: async () => assert.fail('nothing is booked') });
  const live = await start(t, { courier: real });
  await live.place();
  const answer = await (await live.admin())('POST', '/admin/orders/VRH-1001/parcel', { grams: 9 });
  assert.match(answer.body.error, /pretend money/);
  run(live.db, 'UPDATE orders SET payment_id = NULL'); // as in the made-up orders
  const madeUp = await (await live.admin())('POST', '/admin/orders/VRH-1001/parcel', { grams: 9 });
  assert.match(madeUp.body.error, /pretend money/);

  t.mock.method(console, 'error', () => {});
  let tries = 0;
  const flaky = fake({ book: async () => (++tries === 1 ? Promise.reject(new Error()) : 'AWB2') });
  const other = await start(t, { courier: flaky });
  await other.place();
  const owner = await other.admin();
  const book = () => owner('POST', '/admin/orders/VRH-1001/parcel', { grams: 9 });
  assert.equal((await book()).status, 500);
  assert.equal((await book()).body.tracking.awb, 'AWB2');
  const none = await start(t);
  await none.place();
  const said = await (await none.admin())('POST', '/admin/orders/VRH-1001/parcel', { grams: 9 });
  assert.equal(said.status, 503);
});
