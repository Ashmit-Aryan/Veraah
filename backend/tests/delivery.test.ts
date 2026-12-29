/** Delhivery: what it is asked, what its answers mean, and who may have a parcel booked. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { INDIAN_STATES } from '@/lib/india';
import type { Order } from '@/lib/schemas';
import { one, run } from '../src/db.ts';
import { delhivery, nextPickup, type Courier } from '../src/delivery.ts';
import { HttpError } from '../src/http.ts';
import { checkParcels } from '../src/parcels.ts';
import { checkout, giftCard, start } from './helpers.ts';

const order = {
  id: 'VRH-1001',
  total: 1399,
  customer: { name: 'Ananya Mehta' },
  shippingAddress: { ...checkout().shippingAddress, street: '14B; Hill & Sea #2, 50% \\ end' },
  items: [{ qty: 2 }],
} as Order;

/** Delhivery answering one thing, or each thing in turn; gives the client and what it was asked. */
function answering(t: TestContext, body: unknown, status = 200, live = false, then?: unknown) {
  const asked: { url: string; init: RequestInit }[] = [];
  t.mock.restoreAll(); // one on top of another would not all be taken away after the test
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    asked.push({ url, init });
    const answer = asked.length > 1 && then !== undefined ? then : body;
    if (answer instanceof Error) throw answer;
    return Response.json(answer, { status: answer === then ? 200 : status });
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
  await assert.rejects(book({}, 500), /Wait 10 minutes.*look in Delhivery One/);
  await assert.rejects(book(new Error('timeout')), /Wait 10 minutes.*look in Delhivery One/);
});

const fake = (patch: Partial<Courier> = {}): Courier => ({
  name: 'Delhivery',
  test: true,
  serves: async () => true,
  book: async () => 'AWB1',
  pickup: async () => 'Pickup asked for tomorrow.',
  label: async (awb) => `https://labels.example.com/${awb}.pdf`,
  track: async () => [],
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

test('a PIN code gives its city and state, named as in the address form', async (t) => {
  t.mock.method(console, 'error', () => {});
  const down = fake({ serves: () => Promise.reject(new Error('down')) });
  const { call } = await start(t, { courier: down }); // India Post's directory doesn't need it
  const placeAt = async (pin: string) => (await call('GET', `/delivery/${pin}`)).body.place;
  assert.deepEqual(await placeAt('400050'), { city: 'Mumbai', state: 'Maharashtra' });
  assert.deepEqual(await placeAt('201301'), { city: 'Noida', state: 'Uttar Pradesh' });
  assert.equal(await placeAt('110050'), undefined, 'not in the directory');
  assert.equal(await placeAt('4000'), undefined);

  const directory = JSON.parse(readFileSync(new URL('../src/pins.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(directory).sort(), [...INDIAN_STATES].sort());
});

test('when the courier doesn’t answer, the shop still sells', async (t) => {
  t.mock.method(console, 'error', () => {});
  const down = fake({ serves: () => Promise.reject(new Error('down')) });
  const { call, place } = await start(t, { courier: down });
  assert.equal((await call('GET', '/delivery/400050')).body.serviceable, true);
  assert.equal((await place()).status, 201);
});

const shipment = (
  AWB: string,
  Status: string,
  StatusType = 'UD',
  ReferenceNo = 'VRH-1001',
  StatusCode = 'X-UCI',
) => ({ Shipment: { AWB, ReferenceNo, Status: { Status, StatusType, StatusCode } } });

test('an order that was booked before gets the parcel it has, never a second one', async (t) => {
  const unclear = new Error('timeout');
  const twice = { packages: [{ status: 'Fail', remarks: ['Duplicate Order Id'] }] };
  for (const first of [unclear, twice]) {
    const book = (found: unknown) => {
      const { client, asked } = answering(t, first, 200, false, found);
      return { answer: client.book(order, 300), asked };
    };
    const { answer, asked } = book({ ShipmentData: [shipment('84930110001', 'Manifested')] });
    assert.equal(await answer, '84930110001');
    assert.match(asked[1]!.url, /\/api\/v1\/packages\/json\/\?waybill=&ref_ids=VRH-1001$/);
    assert.equal(asked.length, 2);
    for (const found of [
      { ShipmentData: [] },
      { Error: 'No such waybill or Order Id found' },
      { ShipmentData: [shipment('1', 'Manifested', 'UD', 'VRH-10011')] },
      { ShipmentData: [shipment('1', 'Not Picked', 'UD', 'VRH-1001', 'DTUP-210')] }, // cancelled
      { ShipmentData: [shipment('1', 'Manifested'), shipment('2', 'Manifested')] },
    ]) {
      await assert.rejects(book(found).answer, /Delhivery One/);
    }
  }
});

test('a pickup is asked for once a day, in the morning for today, never on a Sunday', async (t) => {
  assert.equal(nextPickup(new Date('2026-12-26T06:29:00Z')), '2026-12-26'); // Saturday, 11:59
  assert.equal(nextPickup(new Date('2026-12-26T06:30:00Z')), '2026-12-28'); // noon: Monday
  assert.equal(nextPickup(new Date('2026-12-26T20:00:00Z')), '2026-12-28'); // Sunday in India
  assert.equal(nextPickup(new Date('2026-12-31T10:00:00Z')), '2027-01-01');

  const { client, asked } = answering(t, { pickup_id: 12345 }, 201);
  assert.match(await client.pickup(3), /^Pickup asked for /);
  assert.equal(asked[0]!.url, 'https://staging-express.delhivery.com/fm/request/new/');
  const sent = JSON.parse(String(asked[0]!.init.body));
  assert.equal(sent.pickup_location, 'Noida Studio');
  assert.equal(sent.expected_package_count, 3);
  const pickup = (body: unknown, status = 400) => answering(t, body, status).client.pickup(1);
  assert.match(
    await pickup({ error: 'A Pickup Request 9 for this Pickup Location Already Exist.' }),
    /already has a pickup/,
  );
  assert.match(await pickup({ error: 'Client is on auto pickup and please raise…' }), /by itself/);
  await assert.rejects(pickup({ error: 'Wrong/Inactive center' }), /Inactive center/);
  await assert.rejects(pickup({ message: 'odd' }, 200), /odd/);
  for (const pickup_id of [null, '', 0]) {
    await assert.rejects(pickup({ pickup_id, message: 'no slot' }, 200), /no slot/);
  }
  await assert.rejects(pickup(new Error('timeout')), /didn’t answer/);
});

test('the label is a safe address, or an error', async (t) => {
  const label = (body: unknown) => answering(t, body).client.label('84930110001');
  const url = 'https://files.example.com/label.pdf?signed=1';
  assert.equal(await label({ packages: [{ pdf_download_link: url }], packages_found: 1 }), url);
  for (const no of [
    { packages: [], packages_found: 0 },
    { packages: [{ pdf_download_link: 'javascript:alert(1)' }] },
    new Error('timeout'),
  ]) {
    await assert.rejects(label(no), /print it in Delhivery One/);
  }
});

test('a parcel has left only once Delhivery has fetched it', async (t) => {
  const state = async (status: string, type: string) => {
    const { client } = answering(t, { ShipmentData: [shipment('1', status, type)] });
    return (await client.track(['1']))[0]?.state;
  };
  for (const status of ['Manifested', 'Not Picked', 'Something new']) {
    assert.equal(await state(status, 'UD'), undefined, status);
  }
  for (const status of ['In Transit', 'Pending', 'Dispatched']) {
    assert.equal(await state(status, 'UD'), 'left', status);
    assert.equal(await state(status, 'RT'), 'back', status);
    assert.equal(await state(status, 'PU'), undefined, status);
  }
  assert.equal(await state('Delivered', 'DL'), 'left');
  assert.equal(await state('RTO', 'DL'), 'back');
  await assert.rejects(answering(t, { odd: true }).client.track(['1']));
  await assert.rejects(answering(t, { Error: 'odd' }, 400).client.track(['1']));
  const unknown = { Success: false, Error: 'Data does not exists for provided Waybill(s)' };
  await assert.rejects(answering(t, unknown, 400).client.track(['1']));
});

/** A shop with one paid order, and the admin's calls for it. */
async function packing(t: TestContext, patch: Partial<Courier> = {}) {
  const courier = fake(patch);
  const shop = await start(t, { courier });
  await shop.place();
  const owner = await shop.admin();
  const at = (id: string) => `/admin/orders/${id}`;
  return {
    ...shop,
    courier,
    owner,
    pack: (body: object = {}, id = 'VRH-1001') =>
      owner('PATCH', at(id), { status: 'packed', ...body }),
    retry: (id = 'VRH-1001') => owner('POST', `${at(id)}/parcel`, {}),
    read: async (id = 'VRH-1001') => (await owner('GET', at(id))).body,
  };
}

test('packing an order books its parcel and pickup, once', async (t) => {
  const booked: number[] = [];
  const { call, place, owner, pack, retry, read, db } = await packing(t, {
    book: async (_, grams) => {
      booked.push(grams);
      await new Promise((resolve) => setTimeout(resolve, 20));
      return `AWB${booked.length}`;
    },
  });
  assert.equal((await call('GET', '/settings')).body.booksParcels, true);
  assert.equal((await call('POST', '/admin/orders/VRH-1001/parcel', {})).status, 401);
  assert.match((await retry()).body.error, /packed first/);
  assert.ok((await pack({ grams: 0 })).body.fields.grams);
  assert.equal((await read()).status, 'new', 'a wrong weight changes nothing');

  await Promise.all([pack(), pack(), retry()]);
  assert.deepEqual(booked, [300]);
  const saved = await read();
  assert.equal(saved.status, 'packed');
  assert.deepEqual(saved.tracking, { courier: 'Delhivery', awb: 'AWB1' });
  assert.deepEqual(saved.parcel, {
    booked: true,
    pickup: 'Pickup asked for tomorrow.',
    problem: null,
  });
  assert.match((await retry()).body.error, /already has a tracking number/);
  assert.equal(
    (await owner('GET', '/admin/orders/VRH-1001/label')).body.url,
    'https://labels.example.com/AWB1.pdf',
  );
  const follow = { orderId: 'VRH-1001', email: checkout().email };
  assert.equal('parcel' in (await call('POST', '/orders/track', follow)).body, false);

  // Packed too, but not by booking a parcel.
  await place({ items: [giftCard()] });
  assert.equal((await pack({}, 'VRH-1002')).body.status, 'packed');
  assert.match((await retry('VRH-1002')).body.error, /by email/);
  await place();
  const typed = await pack({ courier: 'BlueDart', awb: 'BD1' }, 'VRH-1003');
  assert.deepEqual(typed.body.tracking, { courier: 'BlueDart', awb: 'BD1' });
  assert.equal(typed.body.parcel.booked, false);
  assert.equal((await owner('GET', '/admin/orders/VRH-1003/label')).status, 409);
  assert.equal((await owner('POST', '/admin/orders/VRH-1003/pickup')).status, 409);
  await place();
  run(
    db,
    `UPDATE orders SET data = json_set(data, '$.paymentStatus', 'pending') WHERE number = 1004`,
  );
  assert.ok((await pack({}, 'VRH-1004')).body.fields.status);
  assert.deepEqual(booked, [300]);
});

test('a refused booking leaves the order packed, says why, and can be tried again', async (t) => {
  let tries = 0;
  const { pack, retry, read, owner } = await packing(t, {
    book: async () => {
      if (++tries < 3) throw new HttpError(409, 'Delhivery didn’t book it: Wallet is empty');
      return 'AWB3';
    },
  });
  const first = await pack();
  assert.equal(first.status, 200);
  assert.equal(first.body.status, 'packed');
  assert.match((await read()).parcel.problem, /Wallet is empty/);
  assert.equal((await read()).tracking, undefined);
  assert.match((await retry()).body.parcel.problem, /Wallet is empty/);
  const { tracking, parcel } = (await retry()).body;
  assert.deepEqual([tracking.awb, parcel.problem], ['AWB3', null]);

  await owner('PATCH', '/admin/orders/VRH-1001', { status: 'refunded' });
  assert.match((await retry()).body.error, /already refunded/);
});

test('a failed pickup keeps the booking, and is asked for again', async (t) => {
  let down = true;
  const { pack, owner } = await packing(t, {
    pickup: async () => {
      if (down) throw new HttpError(502, 'Delhivery didn’t answer.');
      return 'Pickup asked for tomorrow.';
    },
  });
  const packed = (await pack()).body;
  assert.equal(packed.tracking.awb, 'AWB1');
  assert.equal(packed.parcel.pickup, null);
  assert.match(packed.parcel.problem, /booked, but not the pickup/);
  down = false;
  const { parcel } = (await owner('POST', '/admin/orders/VRH-1001/pickup')).body;
  assert.deepEqual(parcel, { booked: true, pickup: 'Pickup asked for tomorrow.', problem: null });
});

test('an order refunded while its parcel is being booked keeps the number, without a pickup', async (t) => {
  const shop = await packing(t, {
    book: async () => {
      await shop.owner('PATCH', '/admin/orders/VRH-1001', { status: 'refunded' });
      return 'AWB1';
    },
    pickup: async () => assert.fail('nothing to fetch'),
  });
  const { status, tracking, parcel } = (await shop.pack()).body;
  assert.deepEqual([status, tracking.awb], ['refunded', 'AWB1']);
  assert.match(parcel.problem, /refunded while/);
});

const inAnHour = () => new Date(Date.now() + 3_600_000);

test('an order is shipped, with one email, once its parcel has been fetched', async (t) => {
  const states: Awaited<ReturnType<Courier['track']>> = [];
  const asked: string[][] = [];
  const awbs = ['AWB1', 'AWB2', 'AWB3'];
  const { place, pack, read, owner, courier, db } = await packing(t, {
    book: async ({ id }) => awbs[Number(id.slice(-1)) - 1]!,
    track: async (numbers) => {
      asked.push(numbers);
      if (states.length > 1) await owner('PATCH', '/admin/orders/VRH-1003', { status: 'refunded' });
      return states;
    },
  });
  await place();
  await place();
  for (const id of ['VRH-1001', 'VRH-1002', 'VRH-1003']) await pack({}, id);
  await checkParcels(db, courier, inAnHour());
  assert.deepEqual(asked[0]!.sort(), awbs);
  assert.equal((await read()).status, 'packed');

  states.push({ awb: 'AWB1', state: 'left' }, { awb: 'AWB2', state: 'back' });
  states.push({ awb: 'AWB3', state: 'left' });
  await checkParcels(db, courier, inAnHour());
  await checkParcels(db, courier, inAnHour());
  assert.equal((await read()).status, 'shipped');
  assert.match((await read('VRH-1002')).parcel.problem, /sending this parcel back/);
  assert.equal((await read('VRH-1002')).status, 'packed');
  assert.equal((await read('VRH-1003')).status, 'refunded');
  assert.deepEqual(asked.at(-1), ['AWB2']);
  const { count } = one<{ count: number }>(
    db,
    "SELECT count(*) AS count FROM outbox WHERE subject LIKE '%is on its way'",
  )!;
  assert.equal(count, 1);
});

test('the team is told while the shop can’t see where the parcels are', async (t) => {
  t.mock.method(console, 'error', () => {});
  let down = true;
  const { pack, read, courier, db } = await packing(t, {
    track: async () => (down ? Promise.reject(new Error('odd answer')) : []),
  });
  await pack();
  await checkParcels(db, courier); // Delhivery doesn't know a new parcel yet
  assert.equal((await read()).parcel.problem, null);
  await checkParcels(db, courier, inAnHour());
  assert.match((await read()).parcel.problem, /can’t see where this parcel is/);
  assert.equal((await read()).status, 'packed');
  down = false;
  await checkParcels(db, courier, inAnHour());
  assert.equal((await read()).parcel.problem, null);
});

test('pretend money never books a real parcel, and without a courier packing still works', async (t) => {
  const live = await packing(t, {
    test: false,
    book: async () => assert.fail('nothing is booked'),
  });
  const { status, parcel } = (await live.pack()).body;
  assert.equal(status, 'packed');
  assert.match(parcel.problem, /pretend money/);
  assert.match((await live.retry()).body.error, /pretend money/);
  run(live.db, 'UPDATE orders SET payment_id = NULL'); // as in the made-up orders
  assert.match((await live.retry()).body.error, /pretend money/);

  const none = await start(t);
  await none.place();
  const owner = await none.admin();
  const packed = await owner('PATCH', '/admin/orders/VRH-1001', { status: 'packed' });
  assert.equal(packed.body.status, 'packed');
  assert.equal((await owner('POST', '/admin/orders/VRH-1001/parcel', {})).status, 503);
});
