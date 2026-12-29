/** Delhivery: what it is asked, what its answers mean, and who may have a parcel booked. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { INDIAN_STATES } from '@/lib/india';
import type { Order } from '@/lib/schemas';
import { one, run } from '../src/db.ts';
import { delhivery, nextPickup, type Courier } from '../src/delivery.ts';
import { HttpError } from '../src/http.ts';
import { bookPaid, checkParcels, tryAgain } from '../src/parcels.ts';
import { checkout, giftCard, OXBLOOD, oxblood, pusher, start } from './helpers.ts';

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
  assert.equal(await client.book(order, 180, 'VRH-VO-AMS × 2'), '84930110001');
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
  assert.match(shipments[0].products_desc, /^Press-on nails.*: VRH-VO-AMS × 2$/);
  assert.equal('email' in shipments[0], false);
});

test('a refusal with status 200 is not a booking, and an unclear answer says where to look', async (t) => {
  const refused = (remarks: unknown) => ({
    success: false,
    packages: [{ status: 'Fail', remarks }],
  });
  const book = (body: unknown, status?: number) =>
    answering(t, body, status).client.book(order, 180, 'VRH-VO-AMS × 2');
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
  reweigh: async () => {},
  cancel: async () => {},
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
      return { answer: client.book(order, 300, ''), asked };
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

test('a booked parcel can be weighed again and cancelled, also when an answer got lost', async (t) => {
  const done = answering(t, { status: true, waybill: '8', remark: 'Shipment has been cancelled' });
  await done.client.cancel('8');
  await done.client.reweigh('8', 180);
  assert.equal(done.asked[0]!.url, 'https://staging-express.delhivery.com/api/p/edit');
  assert.deepEqual(
    done.asked.map(({ init }) => JSON.parse(String(init.body))),
    [
      { waybill: '8', cancellation: 'true' },
      { waybill: '8', gm: 180 },
    ],
  );
  const refused = { status: false, error: 'Shipment is already dispatched' };
  await assert.rejects(answering(t, refused).client.cancel('8'), /didn’t cancel it.*dispatched/);
  await assert.rejects(answering(t, refused).client.reweigh('8', 180), /kept the old weight/);
  await assert.rejects(answering(t, {}, 500).client.cancel('8'), /didn’t answer/);
  const gone = { ShipmentData: [shipment('8', 'Manifested', 'UD', '', 'DTUP-210')] };
  await answering(t, refused, 200, false, gone).client.cancel('8');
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
    end: (id = 'VRH-1001') => owner('PATCH', at(id), { status: 'refunded' }),
    read: async (id = 'VRH-1001') => (await owner('GET', at(id))).body,
  };
}

test('a paid order books its own parcel once, and packing it asks for the pickup', async (t) => {
  const booked: [string, number, string][] = [];
  const pickups: number[] = [];
  const weights: number[] = [];
  const { call, place, owner, pack, retry, read, db, courier } = await packing(t, {
    book: async ({ id }, grams, contents) => {
      booked.push([id, grams, contents]);
      return `AWB${id.slice(-1)}`;
    },
    pickup: async (parcels) => `Pickup ${pickups.push(parcels)} asked for.`,
    reweigh: async (_, grams) => void weights.push(grams),
  });
  assert.equal((await call('GET', '/settings')).body.booksParcels, true);
  assert.equal((await call('POST', '/admin/orders/VRH-1001/parcel', {})).status, 401);
  const paid = await read();
  assert.equal(paid.status, 'new');
  assert.deepEqual(paid.tracking, { courier: 'Delhivery', awb: 'AWB1' });
  assert.deepEqual(paid.parcel, { booked: true, pickup: null, problem: null });
  assert.equal(
    (await owner('GET', '/admin/orders/VRH-1001/label')).body.url,
    'https://labels.example.com/AWB1.pdf',
  );
  const follow = { orderNumber: 'VRH-1001', email: checkout().email };
  const seen = (await call('POST', '/orders/track', follow)).body;
  assert.deepEqual([seen.status, seen.tracking], ['new', undefined], 'it hasn’t left yet');
  assert.equal('parcel' in seen, false);

  assert.ok((await pack({ grams: 0 })).body.fields.grams);
  assert.equal((await read()).status, 'new', 'a wrong weight changes nothing');
  await Promise.all([pack({ grams: 180 }), pack({ grams: 180 }), retry()]);
  assert.deepEqual([pickups, weights], [[1], [180]]);
  assert.deepEqual((await read()).parcel, {
    booked: true,
    pickup: 'Pickup 1 asked for.',
    problem: null,
  });
  assert.match((await retry()).body.error, /already has a tracking number/);

  // The box of a bundle holds the SKUs of its parts, and gift cards go by email.
  await place({ items: [giftCard()] });
  assert.equal((await pack({}, 'VRH-1002')).body.status, 'packed');
  assert.match((await retry('VRH-1002')).body.error, /by email/);
  await place({ items: [oxblood({ qty: 2 }), pusher()] });
  await bookPaid(db, courier);
  const { sku } = one<{ sku: string }>(db, 'SELECT sku FROM variants WHERE id = ?', OXBLOOD)!;
  assert.deepEqual(booked, [
    ['VRH-1001', 300, sku],
    ['VRH-1003', 300, booked[1]![2]],
  ]);
  assert.match(booked[1]![2], new RegExp(`^${sku} × 2, VRH-`));
});

test('a refused booking says why and waits for the owner', async (t) => {
  let tries = 0;
  const { pack, retry, read, db, courier } = await packing(t, {
    book: async () => {
      if (++tries < 4) throw new HttpError(409, 'Delhivery didn’t book it: Wallet is empty');
      return 'AWB4';
    },
  });
  assert.match((await read()).parcel.problem, /Wallet is empty$/);
  await tryAgain(db, courier);
  assert.equal(tries, 1, 'trying the same again would be refused again');
  assert.match((await retry()).body.parcel.problem, /Wallet is empty/);
  const packed = (await pack()).body; // it books too, when there is no parcel yet
  assert.deepEqual([packed.status, packed.tracking], ['packed', undefined]);
  const { tracking, parcel } = (await retry()).body;
  assert.deepEqual([tracking.awb, parcel.problem], ['AWB4', null]);
  assert.equal(parcel.pickup, 'Pickup asked for tomorrow.');
});

test('what the courier didn’t answer is tried again by itself', async (t) => {
  let down = true;
  const cancelled: string[] = [];
  const answer = <T>(value: T) => {
    if (down) throw new HttpError(502, 'Delhivery didn’t answer.');
    return value;
  };
  const { place, pack, end, read, db, courier } = await packing(t, {
    book: async ({ id }) => answer(`AWB${id.slice(-1)}`),
    pickup: async () => answer('Pickup asked for tomorrow.'),
    cancel: async (awb) => answer(void cancelled.push(awb)),
  });
  assert.match((await read()).parcel.problem, /didn’t answer.*tries again by itself/);
  down = false;
  await tryAgain(db, courier);
  await place();
  down = true;
  const packed = (await pack()).body;
  assert.equal(packed.tracking.awb, 'AWB1');
  assert.match(packed.parcel.problem, /booked, but not the pickup/);
  assert.match((await end('VRH-1002')).body.parcel.problem, /AWB2 isn’t cancelled/);
  down = false;
  await tryAgain(db, courier);
  const { parcel } = await read();
  assert.deepEqual(parcel, { booked: true, pickup: 'Pickup asked for tomorrow.', problem: null });
  assert.equal((await read('VRH-1002')).parcel.problem, null);
  assert.ok(cancelled.includes('AWB2'));
});

test('an order that ends has its parcel cancelled, unless it has left', async (t) => {
  const cancelled: string[] = [];
  const { place, owner, pack, end, read } = await packing(t, {
    book: async ({ id }) => `AWB${id.slice(-1)}`,
    cancel: async (awb) => void cancelled.push(awb),
  });
  for (let i = 0; i < 3; i += 1) await place();
  const ended = (await end()).body;
  assert.deepEqual(
    [ended.status, ended.tracking, ended.parcel.booked],
    ['refunded', undefined, false],
  );
  await pack({}, 'VRH-1002');
  await end('VRH-1002');
  assert.deepEqual(cancelled, ['AWB1', 'AWB2']);
  await owner('PATCH', '/admin/orders/VRH-1003', { status: 'shipped' });
  await end('VRH-1003');
  assert.deepEqual(cancelled, ['AWB1', 'AWB2'], 'the courier has it');

  // Sent another way after all.
  const typed = { courier: 'BlueDart', awb: 'BD1' };
  await owner('PATCH', '/admin/orders/VRH-1004', { status: 'packed', ...typed });
  assert.deepEqual(cancelled, ['AWB1', 'AWB2', 'AWB4']);
  const { tracking, parcel } = await read('VRH-1004');
  assert.deepEqual([tracking, parcel.booked, parcel.pickup], [typed, false, null]);
  assert.equal((await owner('GET', '/admin/orders/VRH-1004/label')).status, 409);
  assert.equal((await owner('POST', '/admin/orders/VRH-1004/pickup')).status, 409);
});

test('an order that ends while its parcel is being booked has it cancelled too', async (t) => {
  const cancelled: string[] = [];
  let ending = async () => {};
  const shop = await packing(t, {
    book: async () => {
      await ending();
      return 'AWB9';
    },
    cancel: async (awb) => void cancelled.push(awb),
    pickup: async () => assert.fail('nothing to fetch'),
  });
  ending = async () => void (await shop.end('VRH-1002'));
  await shop.place();
  await bookPaid(shop.db, shop.courier);
  const { status, tracking, parcel } = await shop.read('VRH-1002');
  assert.deepEqual([status, tracking, parcel.booked], ['refunded', undefined, false]);
  assert.deepEqual(cancelled, ['AWB9']);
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
