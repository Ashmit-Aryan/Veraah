/** Every promo code works once per customer, and who counts as the same customer. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { run } from '../src/db.ts';
import { patchOrder } from '../src/orders.ts';
import { demoPayments } from '../src/payments.ts';
import { checkout, oxblood, start } from './helpers.ts';

const USED = 'You have already used HALFPRICE. Each code works once per customer.';
const promoCode = 'HALFPRICE';
const { shippingAddress: HOME } = checkout();

/** Someone who shares nothing with the shopper in `checkout`. */
const other = {
  email: 'rhea@example.com',
  phone: '9000000001',
  shippingAddress: { ...HOME, street: '2 Lake Road', city: 'Pune', pin: '411001' },
};
const nth = (n: number) => ({
  email: `other${n}@example.com`,
  phone: `900000010${n}`,
  shippingAddress: { ...other.shippingAddress, street: `${n} Lake Road` },
});

/** The shop with HALFPRICE: half off for everyone, not only for a first order. */
async function shop(t: TestContext, options?: Parameters<typeof start>[1]) {
  const server = await start(t, options);
  const as = await server.admin();
  const code = { code: promoCode, type: 'percent', value: 50, minOrder: 0, appliesTo: 'all' };
  assert.equal((await as('POST', '/admin/discounts', code)).status, 201);
  const refused = async (patch: object, headers?: Record<string, string>) => {
    const { status, body } = await server.place({ promoCode, ...patch }, headers);
    assert.deepEqual([status, body.code, body.error], [409, 'promo', USED], JSON.stringify(patch));
    return body;
  };
  const bought = async (patch: object, headers?: Record<string, string>) => {
    const { status, body } = await server.place({ promoCode, ...patch }, headers);
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.discount, 650);
    return body;
  };
  return { ...server, as, refused, bought };
}

test('a code works once per customer, also for someone who has ordered before', async (t) => {
  const { place, bought, refused } = await shop(t);
  await place(); // an order without a code doesn't use it up
  await bought({});
  const { totals } = await refused({});
  assert.deepEqual([totals.discount, totals.total], [0, 1399], 'the total without the code');
  assert.equal((await place()).status, 201, 'without the code they can order again');
  await bought(other);
});

test('the same email, phone or address is the same customer, however it is typed', async (t) => {
  const { bought, refused } = await shop(t);
  await bought({ email: 'Ananya.Mehta@gmail.com' });
  await refused({ ...other, email: 'ananyamehta+2@googlemail.com' });
  await refused({ ...other, phone: '9876543210' });
  const street = '14-B, Pali Hill, RESIDENCES';
  await refused({ ...other, shippingAddress: { ...HOME, street } });

  // None of these is the same.
  await bought({ ...nth(1), email: 'ananya.mehta@example.com' });
  await bought({ ...nth(2), shippingAddress: { ...HOME, street: '15 Pali Hill Residences' } });
  await bought({ ...nth(3), shippingAddress: { ...HOME, pin: '400051' } });
});

test('a very short address never makes two customers one', async (t) => {
  const { bought } = await shop(t);
  const shippingAddress = { ...HOME, street: 'Flat 12' };
  await bought({ shippingAddress });
  await bought({ ...other, shippingAddress });
});

test('the same account is the same customer, and so is its email address', async (t) => {
  const { bought, refused, shopper } = await shop(t);
  const cookie = await shopper('kiara@example.com');
  await bought({}, cookie);
  await refused(other, cookie);
  await bought(other);

  await bought({ ...nth(1), email: 'nisha@example.com' }); // as a guest, before she had an account
  await refused(nth(2), await shopper('nisha@example.com'));
});

test('a cancelled or refunded order gives the code back', async (t) => {
  const { bought, refused, db } = await shop(t);
  const { id } = await bought({});
  await refused({});
  await patchOrder(db, demoPayments, id, { status: 'refunded' });
  const again = await bought({});
  run(
    db,
    "UPDATE orders SET data = json_set(data, '$.status', 'cancelled') WHERE number = ?",
    Number(again.id.slice(4)),
  );
  await bought({});
});

test('an unpaid order holds the code until it is cancelled', async (t) => {
  const { bought, refused, db } = await shop(t, {
    payments: { upi: { id: 'veraah@upi', name: 'Veraah' } },
  });
  const order = await bought({});
  assert.equal(order.paymentStatus, 'pending');
  await refused({});
  await patchOrder(db, null, order.id, { status: 'cancelled' });
  await bought({});
});

test('two tabs at once can’t both use it, and a declined card doesn’t use it up', async (t) => {
  const { place, bought } = await shop(t);
  const declined = { promoCode, paymentMethod: 'card', paymentDetail: '0002' };
  assert.equal((await place(declined)).body.code, 'payment-failed');
  const tabs = await Promise.all([1, 2].map(() => place({ promoCode })));
  assert.deepEqual(tabs.map(({ status }) => status).sort(), [201, 409]);
  await bought(other);
});

test('sending the same order twice still answers with the first one', async (t) => {
  const { place, bought, refused } = await shop(t);
  const headers = { 'Idempotency-Key': 'a1b2c3d4-e5f6-7890' };
  const first = await bought({}, headers);
  const again = await place({ promoCode, expectedTotal: first.total }, headers);
  assert.deepEqual([again.status, again.body], [201, first]);
  await refused({}, { 'Idempotency-Key': 'another-checkout-1' });
});

test('signed in, the bag already says so; a guest’s bag can’t be used to ask about others', async (t) => {
  const { call, bought, shopper } = await shop(t);
  const cookie = await shopper('kiara@example.com');
  const ask = async (code: string, headers?: Record<string, string>, extra?: object) =>
    (await call('POST', '/quote', { items: [oxblood()], promoCode: code, ...extra }, headers)).body
      .totals;
  assert.equal((await ask(promoCode, cookie)).discount, 650);
  await bought({}, cookie);
  const totals = await ask(promoCode, cookie);
  assert.deepEqual([totals.promoError, totals.discount, totals.total], [USED, 0, 1399]);
  assert.match((await ask('VERAAH10', cookie)).promoError, /only for your first order/);

  // Ordered as a guest, and signed up afterwards.
  await bought(other);
  assert.equal((await ask(promoCode, await shopper(other.email))).promoError, USED);

  const { email, phone, shippingAddress } = checkout();
  const probe = await ask(promoCode, undefined, { email, phone, shippingAddress });
  assert.equal(probe.promoError, null);
  assert.equal(probe.discount, 650);
});

test('the admin sees how many orders used each code', async (t) => {
  const { as, bought, place, db } = await shop(t);
  const uses = async () =>
    Object.fromEntries(
      (await as('GET', '/admin/discounts')).body.map((d: { code: string; uses: number }) => [
        d.code,
        d.uses,
      ]),
    );
  await place();
  await bought({});
  const { id } = await bought(other);
  assert.deepEqual([(await uses()).HALFPRICE, (await uses()).VERAAH10], [2, 0]);
  await patchOrder(db, demoPayments, id, { status: 'refunded' });
  assert.equal((await uses()).HALFPRICE, 1);
});
