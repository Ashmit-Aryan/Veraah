/**
 * The proof that delivery works: orders go from the shopper to "shipped" through the real server and the
 * real Delhivery client. Only Delhivery itself is pretend. It keeps its own parcels, and answers the way
 * the real one does, also when it refuses or doesn't answer.
 */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { AdminOrder } from '../src/orders.ts';
import { all, one, type Db } from '../src/db.ts';
import { delhivery } from '../src/delivery.ts';
import { checkParcels, tryAgain } from '../src/parcels.ts';
import { checkout, OXBLOOD, oxblood, PUSHER, pusher, start } from './helpers.ts';

interface Shipment {
  order: string;
  name: string;
  add: string;
  city: string;
  state: string;
  pin: string;
  phone: string;
  payment_mode: string;
  products_desc: string;
  quantity: string;
  weight: string;
}

/** Everything that goes to delhivery.com is answered here; the test's own calls go on to the shop. */
function pretendDelhivery(t: TestContext) {
  const desk = {
    parcels: new Map<string, Shipment & { waybill: string; status: string; code: string }>(),
    pickups: [] as { pickup_date: string; expected_package_count: number }[],
    /** Its next bookings are refused, with these words. */
    refuses: '',
    /** Every call fails, before (`true`) or after (`'late'`) it did what was asked. */
    down: false as boolean | 'late',
    calls: 0,
    /** The rider has been: all that waited is on its way. */
    fetchAll() {
      for (const parcel of desk.parcels.values()) {
        if (parcel.status === 'Manifested') parcel.status = 'In Transit';
      }
    },
  };
  const answer = (url: URL, body: string): unknown => {
    if (url.pathname === '/c/api/pin-codes/json/') {
      const pin = url.searchParams.get('filter_codes');
      const served = pin !== '190001';
      return {
        delivery_codes: served ? [{ postal_code: { pin, pre_paid: 'Y', remarks: '' } }] : [],
      };
    }
    if (url.pathname === '/api/cmu/create.json') {
      const { shipments } = JSON.parse(new URLSearchParams(body).get('data')!) as {
        shipments: [Shipment];
      };
      const [shipment] = shipments;
      const fail = (remarks: string) => ({ packages: [{ status: 'Fail', remarks: [remarks] }] });
      if (desk.refuses) return fail(desk.refuses);
      if ([...desk.parcels.values()].some(({ order }) => order === shipment.order)) {
        return fail('Duplicate Order Id');
      }
      const waybill = `8493${1000 + desk.parcels.size}`;
      desk.parcels.set(waybill, { ...shipment, waybill, status: 'Manifested', code: 'X-UCI' });
      return { packages: [{ status: 'Success', waybill }] };
    }
    if (url.pathname === '/api/p/edit') {
      const { waybill, cancellation, gm } = JSON.parse(body) as Record<string, string | number>;
      const parcel = desk.parcels.get(String(waybill))!;
      if (parcel.status !== 'Manifested') return { status: false, error: 'Already dispatched' };
      if (cancellation) parcel.code = 'DTUP-210';
      if (gm) parcel.weight = String(gm);
      return { status: true, waybill };
    }
    if (url.pathname === '/fm/request/new/') {
      desk.pickups.push(JSON.parse(body) as (typeof desk.pickups)[number]);
      return { pickup_id: desk.pickups.length };
    }
    if (url.pathname === '/api/p/packing_slip') {
      const pdf_download_link = `https://labels.example.com/${url.searchParams.get('wbns')}.pdf`;
      return { packages: [{ pdf_download_link }] };
    }
    if (url.pathname === '/api/v1/packages/json/') {
      const awbs = url.searchParams.get('waybill')!.split(',');
      const found = [...desk.parcels.values()].filter(
        (p) => awbs.includes(p.waybill) || p.order === url.searchParams.get('ref_ids'),
      );
      return {
        ShipmentData: found.map(({ waybill, order, status, code }) => ({
          Shipment: {
            AWB: waybill,
            ReferenceNo: order,
            Status: { Status: status, StatusType: 'UD', StatusCode: code },
          },
        })),
      };
    }
    return assert.fail(`Delhivery was asked something new: ${url.pathname}`);
  };

  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    if (!url.hostname.endsWith('.delhivery.com')) return real(input, init);
    assert.equal(url.hostname, 'staging-express.delhivery.com', 'never the real one');
    desk.calls += 1;
    if (desk.down === true) throw new Error('timeout');
    const body = answer(url, String(init.body ?? ''));
    if (desk.down === 'late') throw new Error('timeout');
    return Response.json(body);
  });
  t.mock.method(console, 'error', () => {});
  return desk;
}

const UTR = '412345678901';
const config = {
  shopOrigins: [],
  trustProxy: false,
  secureCookies: false,
  payments: 'upi' as const,
  upi: { id: 'owner@bank', name: 'Test Owner' },
};

/** The shop as it runs for real: paid by hand, and Delhivery connected. */
async function shopWithDelhivery(t: TestContext) {
  const desk = pretendDelhivery(t);
  const courier = delhivery({ token: 'KEY', pickup: 'Noida Studio', test: true });
  const shop = await start(t, { courier, config });
  const owner = await shop.admin();
  const at = (id: string) => `/admin/orders/${id}`;
  let payments = 0;
  return {
    ...shop,
    desk,
    owner,
    read: async (id: string) => (await owner('GET', at(id))).body as AdminOrder,
    /** The owner has found the money in the bank. */
    confirm: async (id: string) =>
      (
        await owner('POST', `${at(id)}/payment`, {
          received: true,
          utr: String(Number(UTR) + payments++),
        })
      ).body as AdminOrder,
    pack: async (id: string) =>
      (await owner('PATCH', at(id), { status: 'packed' })).body as AdminOrder,
    /** Half an hour later. */
    later: async () => {
      await tryAgain(shop.db, courier);
      await checkParcels(shop.db, courier, new Date(Date.now() + 3_600_000));
    },
  };
}
const subjects = (db: Db, recipient: string) =>
  all<{ subject: string }>(
    db,
    'SELECT subject FROM outbox WHERE recipient = ? ORDER BY id',
    recipient,
  ).map(({ subject }) => subject);

test('an order goes from the shopper to “shipped”, with one tap of the owner', async (t) => {
  const { desk, db, call, place, owner, read, confirm, pack, later } = await shopWithDelhivery(t);
  assert.deepEqual((await call('GET', '/delivery/400050')).body.place, {
    city: 'Mumbai',
    state: 'Maharashtra',
  });
  const placed = await place({ items: [oxblood({ qty: 2 }), pusher()] });
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const { id } = placed.body;
  await later();
  assert.equal(desk.parcels.size, 0, 'nothing before the money is there');

  // Paid: the parcel is booked with everything it needs, and its label can be printed.
  const paid = await confirm(id);
  const awb = paid.tracking!.awb;
  const sku = (variant: string) =>
    one<{ sku: string }>(db, 'SELECT sku FROM variants WHERE id = ?', variant)!.sku;
  const { shippingAddress: to } = checkout();
  const parcel = desk.parcels.get(awb)!;
  assert.deepEqual(
    [parcel.order, parcel.name, parcel.add, parcel.city, parcel.state, parcel.pin, parcel.phone],
    [id, paid.customer.name, to.street, to.city, to.state, to.pin, to.phone],
  );
  assert.deepEqual([parcel.quantity, parcel.weight, parcel.payment_mode], ['3', '300', 'Prepaid']);
  assert.ok(parcel.products_desc.endsWith(`${sku(OXBLOOD)} × 2, ${sku(PUSHER)}`));
  assert.equal(
    (await owner('GET', `/admin/orders/${id}/label`)).body.url,
    `https://labels.example.com/${awb}.pdf`,
  );
  assert.equal(desk.pickups.length, 0, 'the set isn’t made yet');
  await later();
  assert.equal((await read(id)).status, 'new');

  // Packed, twice by accident: one pickup.
  await Promise.all([pack(id), pack(id)]);
  assert.deepEqual(
    desk.pickups.map((p) => p.expected_package_count),
    [1],
  );
  assert.match((await read(id)).parcel.pickup!, /^Pickup asked for/);
  await later();
  assert.equal((await read(id)).status, 'packed', 'the rider hasn’t been yet');

  // Fetched: the shop finds out by itself and tells the customer, once.
  desk.fetchAll();
  await later();
  await later();
  assert.equal((await read(id)).status, 'shipped');
  const { email } = checkout();
  assert.equal(
    subjects(db, email).filter((s) => s === `Your Veraah order ${id} is on its way`).length,
    1,
  );
  const seen = (await call('POST', '/orders/track', { orderNumber: id, email })).body;
  assert.deepEqual([seen.status, seen.tracking], ['shipped', { courier: 'Delhivery', awb }]);
  assert.equal(desk.parcels.size, 1);
});

test('a PIN code that Delhivery doesn’t serve can’t be ordered to', async (t) => {
  const { desk, db, call, place } = await shopWithDelhivery(t);
  assert.equal((await call('GET', '/delivery/190001')).body.serviceable, false);
  const { shippingAddress } = checkout();
  const refused = await place({ shippingAddress: { ...shippingAddress, pin: '190001' } });
  assert.equal(refused.status, 409);
  assert.match(refused.body.fields['shippingAddress.pin'], /don’t deliver/);
  const wrong = await place({ shippingAddress: { ...shippingAddress, pin: '40005' } });
  assert.equal(wrong.status, 400);
  assert.equal(one<{ n: number }>(db, 'SELECT count(*) AS n FROM orders')!.n, 0);
  assert.equal(desk.parcels.size, 0);
});

test('a double click buys, pays and books once', async (t) => {
  const { desk, db, place, confirm, read } = await shopWithDelhivery(t);
  const key = { 'Idempotency-Key': 'one-checkout-pressed-twice' };
  const [a, b] = await Promise.all([place({}, key), place({}, key)]);
  assert.equal(a.body.id, b.body.id);
  assert.equal(one<{ n: number }>(db, 'SELECT count(*) AS n FROM orders')!.n, 1);
  await Promise.all([confirm(a.body.id), confirm(a.body.id)]);
  assert.equal(desk.parcels.size, 1);
  assert.equal((await read(a.body.id)).parcel.problem, null);
});

test('a refused booking waits for the owner, who sees why, and then goes on', async (t) => {
  const { desk, place, owner, confirm, pack, later, read } = await shopWithDelhivery(t);
  desk.refuses = 'Insufficient wallet balance';
  const { id } = (await place()).body;
  const paid = await confirm(id);
  assert.equal(paid.paymentStatus, 'paid', 'the money is there whatever Delhivery says');
  assert.match(paid.parcel.problem!, /Insufficient wallet balance/);
  const { calls } = desk;
  await later();
  assert.equal(desk.calls, calls, 'it isn’t asked again and again');

  desk.refuses = '';
  const booked = (await owner('POST', `/admin/orders/${id}/parcel`, {})).body as AdminOrder;
  assert.deepEqual([booked.parcel.booked, booked.parcel.problem], [true, null]);
  await pack(id);
  desk.fetchAll();
  await later();
  assert.equal((await read(id)).status, 'shipped');
});

test('while Delhivery doesn’t answer the shop sells, and catches up without a second parcel', async (t) => {
  const { desk, place, confirm, pack, later, read } = await shopWithDelhivery(t);
  desk.down = true;
  const { id } = (await place()).body;
  assert.match((await confirm(id)).parcel.problem!, /tries again by itself/);
  assert.equal((await pack(id)).status, 'packed');
  assert.equal(desk.parcels.size, 0);

  // The worst time to go silent: the parcel is booked, and the answer never arrives.
  desk.down = 'late';
  await later();
  assert.equal(desk.parcels.size, 1);
  assert.equal((await read(id)).tracking, undefined);

  desk.down = false;
  await later();
  const { tracking, parcel } = await read(id);
  assert.equal(desk.parcels.size, 1, 'the one it has, not another');
  assert.equal(tracking!.awb, [...desk.parcels.keys()][0]);
  assert.deepEqual([parcel.booked, parcel.problem], [true, null]);
  desk.fetchAll();
  await later();
  assert.equal((await read(id)).status, 'shipped');
});

test('a refunded order’s parcel is cancelled at Delhivery, also when it answers late', async (t) => {
  const { desk, place, owner, confirm, later, read } = await shopWithDelhivery(t);
  const { id } = (await place()).body;
  const awb = (await confirm(id)).tracking!.awb;
  desk.down = 'late';
  const refund = await owner('PATCH', `/admin/orders/${id}`, { status: 'refunded' });
  assert.equal(refund.body.status, 'refunded');
  assert.match(refund.body.parcel.problem, /isn’t cancelled.*tries again by itself/);
  desk.down = false;
  await later();
  assert.equal(desk.parcels.get(awb)!.code, 'DTUP-210', 'cancelled by the seller');
  const { tracking, parcel } = await read(id);
  assert.deepEqual([tracking, parcel.booked, parcel.problem], [undefined, false, null]);
  await later();
  assert.equal(desk.parcels.size, 1, 'and never booked again');
});
