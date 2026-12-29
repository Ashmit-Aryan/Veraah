/** Custom orders without reloading: waiting for news, who has read what, and sending again. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import type { AppOptions } from '../src/app.ts';
import { all, one, run, tx } from '../src/db.ts';
import { checkout, jpgOf, start } from './helpers.ts';

const REQUEST = {
  measurements: '14, 11, 12, 11, 8 mm',
  designNotes: 'Ivory with fine gold lines',
  budget: 2500,
  name: 'Ananya Mehta',
  email: 'ananya@example.com',
  whatsapp: '9876543210',
};
const ANSWER = { quote: 2800, makingDays: 7, message: 'We can paint this for you.' };

/** A shop with one request that the customer has open. */
async function asked(t: TestContext, options?: Partial<AppOptions>) {
  const shop = await start(t, options);
  const as = await shop.admin();
  const ask = async () => (await shop.call('POST', '/custom-orders', REQUEST)).body;
  const { reference: id, token } = await ask();
  const path = `/admin/custom-requests/${id}`;
  const open = async () => (await shop.call('POST', '/custom-orders/open', { token })).body;
  const post = (route: string, body: object) =>
    shop.call('POST', `/custom-orders/${route}`, { token, ...body });
  /** Starts waiting, and gives a moment for it to reach the server. */
  const waiting = async (answer: ReturnType<typeof shop.call>) => {
    let done = false;
    // Refused only when the test ends while it still waits.
    answer.then(
      () => (done = true),
      () => {},
    );
    await sleep(60);
    return { answer, isDone: () => done };
  };
  return {
    ...shop,
    ...{ as, ask, id, token, path, open, post },
    wait: async (seen?: string) => waiting(post('wait', { seen: seen ?? (await open()).version })),
    teamWait: (body: object) => waiting(as('POST', '/admin/custom-requests/wait', body)),
    say: (text: string, clientId?: string) => as('POST', `${path}/messages`, { text, clientId }),
    unread: () =>
      one<{ team: number; customer: number }>(
        shop.db,
        'SELECT unread_team = 1 AS team, unread_customer = 1 AS customer FROM custom_requests WHERE id = ?',
        id,
      )!,
    emails: () => one<{ n: number }>(shop.db, 'SELECT count(*) AS n FROM outbox')!.n,
  };
}

/** What a wait answers, and that it came at once after `change`. */
async function newsAfter(
  { answer, isDone }: { answer: Promise<{ status: number; body: any }>; isDone: () => boolean }, // eslint-disable-line @typescript-eslint/no-explicit-any
  change: () => Promise<unknown>,
) {
  assert.equal(isDone(), false, 'it waits');
  await change();
  const started = Date.now();
  const { status, body } = await answer;
  assert.equal(status, 200);
  assert.ok(Date.now() - started < 500, 'at once');
  return body.page;
}

test('the customer’s page hears of every change by itself', async (t) => {
  const { as, wait, say, path, post } = await asked(t);

  const message = await newsAfter(await wait(), () => say('Hello Ananya'));
  assert.equal(message.messages.at(-1).text, 'Hello Ananya');

  const quoted = await newsAfter(await wait(), () => as('PATCH', path, ANSWER));
  assert.deepEqual([quoted.status, quoted.total], ['quoted', 2800]);

  const paid = await newsAfter(await wait(), () =>
    post('pay', { ...checkout({ email: undefined, items: undefined }), expectedTotal: 2800 }),
  );
  assert.ok(paid.order);
  const order = `/admin/orders/${paid.order.id}`;

  const ship = { status: 'shipped', courier: 'India Post', awb: 'EM123' };
  const sent = await newsAfter(await wait(), () => as('PATCH', order, ship));
  assert.deepEqual([sent.order.status, sent.order.tracking.awb], ['shipped', 'EM123']);

  // Her own message too: another of her devices may be open.
  const own = await newsAfter(await wait(), () => post('messages', { text: 'Thank you' }));
  assert.equal(own.messages.at(-1).text, 'Thank you');
});

test('the payment the owner finds in the bank shows by itself', async (t) => {
  const { as, wait, path, post } = await asked(t, {
    payments: { upi: { id: 'veraah@okaxis', name: 'Veraah' } },
  });
  await as('PATCH', path, ANSWER);
  const paying = checkout({ email: undefined, items: undefined });
  const { order } = (await post('pay', { ...paying, expectedTotal: 2800 })).body;
  const answer = { received: true, utr: '412345678901' };
  const paid = await newsAfter(await wait(), () =>
    as('POST', `/admin/orders/${order.id}/payment`, answer),
  );
  assert.equal(paid.order.paymentStatus, 'paid');
});

test('the team hears of messages, in the open request and in the list', async (t) => {
  const { as, ask, id, path, post, teamWait } = await asked(t);
  const { version } = (await as('GET', path)).body;
  const first = (await (await teamWait({ seen: '' })).answer).body.page;
  assert.deepEqual(
    first.requests.map((r: { unread: boolean }) => r.unread),
    [false],
  );

  const detail = await teamWait({ seen: version, id });
  const list = await teamWait({ seen: first.version });
  const request = await newsAfter(detail, () => post('messages', { text: 'Can you add gold?' }));
  assert.equal(request.messages.at(-1).text, 'Can you add gold?');
  assert.equal((await list.answer).body.page.requests[0].unread, true);

  // The one with the newest message is first.
  const { version: before } = (await (await teamWait({ seen: '' })).answer).body.page;
  const asking = await newsAfter(await teamWait({ seen: before }), ask);
  assert.equal(asking.requests.length, 2);
  assert.notEqual(asking.requests[0].id, id);
  const moved = await newsAfter(await teamWait({ seen: asking.version }), () =>
    post('messages', { text: 'Hello?' }),
  );
  assert.equal(moved.requests[0].id, id);

  assert.equal((await (await teamWait({ seen: '', id: 'CUS-NONE' })).answer).status, 404);
});

test('only an admin waits for the team’s news', async (t) => {
  const { call, shopper } = await start(t);
  const body = { seen: '' };
  assert.equal((await call('POST', '/admin/custom-requests/wait', body)).status, 401);
  const cookie = await shopper();
  assert.equal((await call('POST', '/admin/custom-requests/wait', body, cookie)).status, 403);
});

test('without news it says so after a while, and other requests don’t wake it', async (t) => {
  const { db, ask, call, open, wait } = await asked(t, { waiting: { holdMs: 300 } });
  const waits = await wait();
  const other = await ask();
  await call('POST', '/custom-orders/messages', { token: other.token, text: 'Hello' });
  // Neither does a write that is undone.
  assert.throws(() =>
    tx(db, () => {
      run(db, "UPDATE custom_requests SET status = 'declined'");
      throw new Error('undone');
    }),
  );
  await sleep(30);
  assert.equal(waits.isDone(), false);
  assert.deepEqual((await waits.answer).body, { page: null });

  const { answer } = await wait('something old');
  assert.equal((await answer).body.page.version, (await open()).version);
});

test('waiting reads nothing; the open page says up to which message it was seen', async (t) => {
  const { as, open, path, post, say, unread, wait } = await asked(t);
  await open();
  const page = await newsAfter(await wait(), () => say('One'));
  assert.equal(unread().customer, 1);
  const last = page.messages.at(-1).id;
  await say('Two');
  await post('read', { last });
  assert.equal(unread().customer, 1, 'the second one was not seen yet');
  await post('read', { last: last + 1 });
  assert.equal(unread().customer, 0);

  await as('GET', path);
  const sent = (await post('messages', { text: 'Three' })).body.messages.at(-1).id;
  await as('POST', `${path}/read`, { last: 0 });
  assert.equal(unread().team, 1);
  await as('POST', `${path}/read`, { last: sent });
  assert.equal(unread().team, 0);
  assert.equal((await as('GET', '/admin/custom-requests')).body[0].unread, false);
  assert.equal((await post('read', { last: 'x' })).status, 400);
});

test('reading along doesn’t make each message an email', async (t) => {
  const { as, emails, open, path, post, say } = await asked(t);
  await open();
  await as('GET', path);
  const start = emails();
  const seen = async () => {
    const { messages } = (await post('wait', { seen: '' })).body.page;
    const last = messages.at(-1).id;
    await post('read', { last });
    await as('POST', `${path}/read`, { last });
  };
  for (const text of ['One', 'Two', 'Three']) {
    await say(text);
    await seen();
  }
  assert.equal(emails(), start + 1, 'the customer, once');
  for (const text of ['Four', 'Five']) {
    await post('messages', { text });
    await seen();
  }
  assert.equal(emails(), start + 2, 'the team, once');
  await say('Six');
  assert.equal(emails(), start + 3, 'a new turn');
});

test('a message that is sent again is kept once', async (t) => {
  const { db, id, post, say, open } = await asked(t);
  const clientId = 'a'.repeat(32);
  const jpeg = await jpgOf();
  const [first, again] = await Promise.all([
    post('messages', { text: 'Hello', jpeg, clientId }),
    post('messages', { text: 'Hello', jpeg, clientId }),
  ]);
  assert.deepEqual([first.status, again.status], [201, 201]);
  assert.equal((await say('Hi', clientId)).status, 201); // the other side has names of its own
  await say('Hi', clientId);
  await post('messages', { text: 'Without a name' });
  await post('messages', { text: 'Without a name' });
  const { messages } = await open();
  assert.deepEqual(
    messages.map((m: { text: string; clientId?: string }) => [m.text, m.clientId]),
    [
      ['Hello', clientId],
      ['Hi', clientId],
      ['Without a name', undefined],
      ['Without a name', undefined],
    ],
  );
  assert.equal((await post('messages', { text: 'x', clientId: 'no spaces' })).status, 400);
  assert.equal(all(db, 'SELECT 1 FROM custom_messages WHERE request_id = ?', id).length, 4);
});

test('places are limited, and free again when the visitor is gone', async (t) => {
  const { base, token, open, wait, teamWait } = await asked(t, { waiting: { perVisitor: 1 } });
  const { version } = await open();
  const browser = new AbortController();
  const left = fetch(`${base}/custom-orders/wait`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, seen: version }),
    signal: browser.signal,
  });
  await sleep(60);
  assert.equal((await (await wait(version)).answer).status, 429);
  // What is new already needs no place, so such a page still gets its news, only later.
  assert.equal((await (await wait('old')).answer).status, 200);
  const { version: list } = (await (await teamWait({ seen: '' })).answer).body.page;
  assert.equal((await teamWait({ seen: list })).isDone(), false, 'the team has its own places');

  browser.abort();
  await assert.rejects(left);
  await sleep(60);
  assert.equal((await wait(version)).isDone(), false);
});

test('there is a limit for all visitors together', async (t) => {
  const { wait } = await asked(t, { waiting: { total: 1 } });
  assert.equal((await wait()).isDone(), false);
  assert.equal((await (await wait()).answer).status, 429);
});

test('a request that is deleted ends the wait', async (t) => {
  const { db, id, wait } = await asked(t);
  const { answer } = await wait();
  run(db, 'DELETE FROM custom_requests WHERE id = ?', id);
  assert.equal((await answer).status, 404);
});

test('stopping the server doesn’t wait for the pages that wait', async (t) => {
  const stopping = new AbortController();
  const { server, wait } = await asked(t, { stopping: stopping.signal });
  const { answer, isDone } = await wait();
  assert.equal(isDone(), false);

  const started = Date.now();
  stopping.abort();
  server.close();
  await once(server, 'close');
  assert.ok(Date.now() - started < 1000);
  assert.deepEqual((await answer).body, { page: null });
});
