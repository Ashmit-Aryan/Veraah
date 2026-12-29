/** Custom orders: the private page, the conversation, and paying once and the right amount. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { customOrderPageSchema, customOrderSchema, type Order } from '@/lib/schemas';
import { all, one, type Db } from '../src/db.ts';
import type { AppOptions } from '../src/app.ts';
import { demoPayments, type Payments } from '../src/payments.ts';
import { checkout, giftCard, jpgOf, start } from './helpers.ts';

const EMAIL = 'ananya@example.com';
const REQUEST = {
  measurements: '14, 11, 12, 11, 8 mm',
  designNotes: 'Ivory with fine gold lines',
  budget: 3500,
  name: 'Ananya Mehta',
  email: EMAIL,
  whatsapp: '9876543210',
};
const ANSWER = { quote: 2800, makingDays: 7, message: 'We can paint this for you.' };
const JPEG = await jpgOf();

const mails = (db: Db) =>
  all<{ recipient: string; subject: string; body: string }>(
    db,
    'SELECT recipient, subject, body FROM outbox ORDER BY id',
  );

/** A shop with one request, and shortcuts for both sides of it. */
async function asked(t: TestContext, options?: Partial<AppOptions>) {
  const shop = await start(t, options);
  const as = await shop.admin();
  const { body, status } = await shop.call('POST', '/custom-orders', REQUEST);
  assert.equal(status, 201);
  const token: string = body.token;
  const path = `/admin/custom-requests/${body.reference}`;
  return {
    ...shop,
    as,
    token,
    path,
    id: body.reference as string,
    open: async () => (await shop.call('POST', '/custom-orders/open', { token })).body,
    write: (message: object) => shop.call('POST', '/custom-orders/messages', { token, ...message }),
    accept: (patch: object = {}) => as('PATCH', path, { ...ANSWER, ...patch }),
    pay: (patch: object = {}) =>
      shop.call('POST', '/custom-orders/pay', {
        ...checkout({ email: undefined, items: undefined }),
        token,
        expectedTotal: 2800,
        ...patch,
      }),
  };
}

test('from the idea to the parcel, all on one private page', async (t) => {
  const { db, as, call, id, token, path, open, write, accept, pay } = await asked(t);
  const page = `/my-custom-order/#${token}`;

  assert.equal((await write({ text: 'Like this', jpeg: JPEG })).status, 201);
  assert.equal((await as('GET', '/admin/summary')).body.newCustomRequests, 1);
  const read = (await as('GET', path)).body;
  assert.equal(read.messages[0].hasPhoto, true);
  assert.match(
    (await as('GET', `${path}/photos/${read.messages[0].id}`)).body.photo,
    /^data:image\/webp;base64,UklGR/,
  );

  assert.equal((await accept()).status, 200);
  const accepted = await open();
  assert.equal(accepted.status, 'quoted');
  assert.deepEqual([accepted.shipping, accepted.total, accepted.makingDays], [0, 2800, 7]);
  assert.equal(accepted.messages.at(-1).text, ANSWER.message);

  const paid = await pay();
  assert.equal(paid.status, 201, JSON.stringify(paid.body));
  assert.equal(paid.body.status, 'accepted');
  const { order } = paid.body;
  assert.equal(order.paymentStatus, 'paid');

  const saved = (await as('GET', `/admin/orders/${order.id}`)).body;
  assert.equal(saved.customer.email, EMAIL);
  assert.equal(saved.items[0].name, 'Custom nail set');
  assert.equal(saved.total, 2800);
  const bill = await call('POST', '/bill', { token: order.billToken });
  assert.equal(bill.body.order.id, order.id);

  const ship = { status: 'shipped', courier: 'India Post', awb: 'EM123' };
  assert.equal((await as('PATCH', `/admin/orders/${order.id}`, ship)).status, 200);
  assert.deepEqual((await open()).order.tracking, { courier: 'India Post', awb: 'EM123' });

  const hers = mails(db).filter((mail) => mail.recipient === EMAIL);
  assert.deepEqual(
    hers.map(({ subject }) => subject),
    [
      `We have your custom order request ${id}`,
      `Your custom order ${id} is accepted`,
      `Your Veraah order ${order.id}`,
      `Your Veraah order ${order.id} is on its way`,
    ],
  );
  assert.ok(hers.every(({ body }) => body.includes(page)));
  assert.match(hers.at(-1)!.body, /EM123/);
  const team = mails(db).filter((mail) => mail.recipient !== EMAIL);
  assert.ok(team.every(({ subject }) => subject.includes(id)));
  assert.match(team.at(-1)!.body, /It is paid/);
  // Only the shop's own words are emailed, and the team's emails don't hold the customer's link.
  assert.doesNotMatch(JSON.stringify(mails(db)), /Mehta|Ivory|Like this|paint this/);
  assert.ok(!JSON.stringify(team).includes(token));
});

test('the budget is whole rupees from ₹500 to ₹50,000', async (t) => {
  const { as, call, path, open } = await asked(t);
  assert.equal((await open()).budget, 3500);
  assert.equal((await as('GET', path)).body.budget, 3500);
  const send = (budget: unknown) => call('POST', '/custom-orders', { ...REQUEST, budget });
  for (const budget of [500, 50_000]) assert.equal((await send(budget)).status, 201);
  for (const budget of [499, 50_001, 2500.5, '2500', '₹2,500–₹3,500', undefined]) {
    const { status, body } = await send(budget);
    assert.equal(status, 400, String(budget));
    assert.ok(body.fields.budget, String(budget));
  }
});

test('a request from before the price slider keeps its budget in words', async (t) => {
  const { db, as, path, open, accept, pay } = await asked(t);
  const words = '₹1,800–₹2,500';
  db.prepare("UPDATE custom_requests SET data = json_set(data, '$.budget', ?)").run(words);
  const page = customOrderPageSchema.parse(await open());
  assert.equal(page.budget, words);
  assert.equal(customOrderSchema.parse((await as('GET', path)).body).budget, words);
  const list = (await as('GET', '/admin/custom-requests')).body;
  assert.equal(list[0].budget, words);
  assert.equal((await accept()).status, 200);
  assert.equal((await pay()).status, 201);
});

test('nothing opens without the whole link', async (t) => {
  const { as, call, id, token, write, open, accept, pay } = await asked(t);
  await write({ jpeg: JPEG });
  const photo = (await open()).messages[0].id;
  for (const wrong of ['', id, token.slice(1), '%']) {
    for (const [path, body] of Object.entries({
      open: {},
      photo: { id: photo },
      messages: { text: 'Hello' },
      wait: { seen: '' },
      read: { last: photo },
      pay: { ...checkout(), expectedTotal: 2800 },
    })) {
      const { status } = await call('POST', `/custom-orders/${path}`, { ...body, token: wrong });
      assert.equal(status, 404, path);
    }
  }
  const other = (await call('POST', '/custom-orders', REQUEST)).body;
  const foreign = { token: other.token, id: photo };
  assert.equal((await call('POST', '/custom-orders/photo', foreign)).status, 404);
  assert.equal(
    (await as('GET', `/admin/custom-requests/${other.reference}/photos/${photo}`)).status,
    404,
  );

  await accept();
  const { order } = (await pay()).body;
  const tracked = await call('POST', '/orders/track', { orderNumber: order.id, email: EMAIL });
  assert.equal(tracked.status, 200);
  for (const answer of [tracked, await as('GET', '/admin/custom-requests')]) {
    assert.ok(!JSON.stringify(answer.body).includes(token));
  }
});

test('one email per turn, however much is written', async (t) => {
  const { db, as, path, write, open } = await asked(t);
  const count = () => mails(db).length;
  const start = count();
  await write({ text: 'One' });
  await write({ text: 'Two' });
  assert.equal(count(), start, 'the team already has news it did not open');
  await as('GET', path);
  await write({ text: 'Three' });
  await write({ text: 'Four' });
  assert.equal(count(), start + 1);
  await open();
  await as('POST', `${path}/messages`, { text: 'Hello Ananya' });
  await as('POST', `${path}/messages`, { text: 'And one more' });
  assert.equal(count(), start + 2);
  assert.equal((await open()).messages.length, 6);
});

test('what a message may hold', async (t) => {
  const { db, id, write } = await asked(t);
  assert.equal((await write({ text: '  ' })).status, 400);
  assert.equal((await write({ text: 'x'.repeat(1201) })).status, 400);
  assert.equal((await write({ jpeg: Buffer.from('<svg>').toString('base64') })).status, 400);
  for (let n = 0; n < 10; n++) assert.equal((await write({ jpeg: JPEG })).status, 201);
  assert.equal((await write({ jpeg: JPEG })).status, 409);
  assert.equal((await write({ text: 'Words still work' })).status, 201);
  const { n } = one<{ n: number }>(
    db,
    'SELECT count(jpeg) AS n FROM custom_messages WHERE request_id = ?',
    id,
  )!;
  assert.equal(n, 10);
});

test('it is paid once, at the price of the team', async (t) => {
  let charged = 0;
  const payments: Payments = {
    ...demoPayments,
    charge: async (payment) => {
      charged += payment.amount;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return 'pay_1';
    },
  };
  const { as, path, accept, pay, open } = await asked(t, { payments });
  assert.equal((await pay()).status, 409, 'not before it is accepted');
  await accept({ quote: 900 }); // under the limit for free delivery
  assert.equal((await open()).total, 1000);
  assert.equal((await pay({ expectedTotal: 900 })).body.code, 'total-changed');
  await accept();
  assert.equal((await pay({ expectedTotal: 1000 })).body.code, 'total-changed');
  assert.equal(charged, 0);
  assert.ok((await pay({ shippingAddress: undefined })).body.fields.shippingAddress);

  const answers = await Promise.all([pay(), pay()]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 409]);
  assert.equal(charged, 2800);
  assert.equal((await pay()).status, 201, 'trying again shows the paid order');
  assert.equal(charged, 2800);
  assert.equal((await as('GET', '/admin/orders')).body.length, 1);

  assert.equal((await accept({ quote: 5000 })).status, 409, 'the price is fixed now');
  const decline = { status: 'declined', message: 'Sorry, not possible.' };
  assert.equal((await as('PATCH', path, decline)).status, 409);
  assert.equal((await open()).order.total, 2800);
});

test('after a declined card it can be paid again, but not while the payment is unclear', async (t) => {
  t.mock.method(console, 'error', () => {});
  let result: () => Promise<string | null> = async () => null;
  const payments: Payments = { charge: () => result(), refund: async () => {} };
  const { db, as, accept, pay, open } = await asked(t, { payments });
  await accept();
  assert.equal((await pay()).body.code, 'payment-failed');
  assert.equal((await open()).order, undefined);

  result = () => Promise.reject(new Error('timeout'));
  assert.equal((await pay()).body.code, 'payment-unconfirmed');
  const { order } = await open();
  assert.equal(order.paymentStatus, 'pending');
  result = async () => 'pay_2';
  assert.equal((await pay()).body.code, 'in-progress');
  assert.equal((await accept()).status, 409);

  await as('PATCH', `/admin/orders/${order.id}`, { status: 'cancelled' }); // no money had arrived
  assert.match(mails(db).at(-1)!.body, /pay again.*\n\n.*\/my-custom-order\/#/);
  const paid = await pay();
  assert.equal(paid.status, 201, JSON.stringify(paid.body));
  assert.notEqual(paid.body.order.id, order.id);
});

test('a set that was cancelled while it was being paid is not made', async (t) => {
  const payments: Payments = {
    charge: async ({ orderId }) => {
      await shop.as('PATCH', `/admin/orders/${orderId}`, { status: 'cancelled' });
      return 'pay_1';
    },
    refund: async () => {},
  };
  const shop = await asked(t, { payments });
  await shop.accept();
  const { order } = (await shop.pay()).body;
  assert.deepEqual([order.status, order.paymentStatus], ['cancelled', 'paid']);
  assert.match(mails(shop.db).at(-1)!.body, /refund it/);
  assert.equal((await shop.pay()).body.order.id, order.id, 'and it is not charged again');
});

test('a declined request says why, can be accepted after all, and is never paid before that', async (t) => {
  const { db, as, path, accept, pay, open } = await asked(t);
  const decline = (message: string) => as('PATCH', path, { status: 'declined', message });
  assert.ok((await decline('No')).body.fields.message);
  assert.equal((await decline('We don’t paint faces, sorry.')).status, 200);
  assert.match(mails(db).at(-1)!.body, /can’t make this set/);
  assert.equal((await pay()).status, 409);
  await accept();
  assert.equal((await open()).status, 'quoted');
  assert.equal((await pay()).status, 201);
});

test('the bag can’t buy a custom set, and once paid its parcel is booked like any other', async (t) => {
  const booked: [number, string][] = [];
  const courier = {
    name: 'Delhivery',
    test: true,
    serves: async () => true,
    book: async (_: Order, grams: number, contents: string) => {
      booked.push([grams, contents]);
      return 'AWB1';
    },
    reweigh: async () => {},
    cancel: async () => {},
    pickup: async () => 'Pickup asked for tomorrow.',
    label: async () => '',
    track: async () => [],
  };
  const { as, call, place, id, token, accept, pay } = await asked(t, { courier });
  const item = { ...giftCard(), kind: 'custom', key: `custom:${id}`, unitPrice: 1 };
  assert.equal((await call('POST', '/quote', { items: [item] })).status, 409);
  assert.equal((await place({ items: [item] })).status, 409);

  await accept();
  const { order } = (await pay()).body;
  assert.deepEqual(booked, [[300, id]]);
  const { body } = await call('POST', '/custom-orders/open', { token });
  assert.equal(body.order.tracking, undefined, 'the customer isn’t told before it leaves');
  const packed = await as('PATCH', `/admin/orders/${order.id}`, { status: 'packed' });
  assert.equal(packed.body.tracking.awb, 'AWB1');
  assert.equal(packed.body.parcel.pickup, 'Pickup asked for tomorrow.');
});

test('while online payment is off, nothing is ordered', async (t) => {
  const config = {
    shopOrigins: [],
    trustProxy: false,
    secureCookies: false,
    payments: 'off' as const,
  };
  const { as, accept, pay } = await asked(t, { config });
  await accept();
  assert.equal((await pay()).body.code, 'payment-unavailable');
  assert.deepEqual((await as('GET', '/admin/orders')).body, []);
});
