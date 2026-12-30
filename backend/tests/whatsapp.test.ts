/** News by WhatsApp as well as by email: what goes there, and that nobody is left without news. */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { bridgeIn } from '../src/bridge.ts';
import { all, one, openDb, run, type Db } from '../src/db.ts';
import { waitingEmails } from '../src/email.ts';
import { seedCatalogue } from '../src/seed.ts';
import { createWhatsApp, type BridgeNews } from '../src/whatsapp.ts';
import { checkout, start } from './helpers.ts';

const SHOP = 'https://shop.example';
const OWNER = '9000000001';
const REQUEST = {
  measurements: '14, 11, 12, 11, 8 mm',
  designNotes: 'Ivory with fine gold lines',
  budget: 3500,
  name: 'Ananya Mehta',
  email: checkout().email,
  whatsapp: '9811122233',
};
const until = async (ready: () => boolean) => {
  for (let i = 0; i < 200 && !ready(); i += 1) await sleep(10);
  assert.ok(ready(), 'it took too long');
};
const emails = (db: Db) =>
  waitingEmails(db)
    .filter(({ recipient }) => recipient === REQUEST.email)
    .map(({ subject }) => subject);

const waitingOnWhatsApp = (db: Db) =>
  all(db, 'SELECT 1 FROM outbox WHERE whatsapp IS NOT NULL AND sent_at IS NULL').length;

/** A shop with a pretend WhatsApp. `news` is what WhatsApp tells the shop. */
async function withWhatsApp(t: TestContext) {
  t.mock.method(console, 'error', () => {});
  const db = openDb(':memory:');
  const sent: { number: string; text: string }[] = [];
  const bridge = {
    starts: 0,
    answer: async (): Promise<'sent' | 'nobody'> => 'sent',
    news: (() => {}) as (news: BridgeNews) => void,
    unlinked: false,
  };
  let emailed = 0;
  const whatsapp = createWhatsApp(db, {
    shop: SHOP,
    pause: () => 0,
    onEmail: () => (emailed += 1),
    start: (tell) => {
      bridge.starts += 1;
      bridge.news = tell;
      return {
        send: async (number, text) => {
          const result = await bridge.answer();
          if (result === 'sent') sent.push({ number, text });
          return result;
        },
        unlink: async () => void (bridge.unlinked = true),
        stop: () => {},
      };
    },
  });
  t.after(() => whatsapp.stop());
  const shop = await start(t, { db, whatsapp });
  const owner = await shop.admin();
  return {
    ...shop,
    owner,
    whatsapp,
    bridge,
    sent,
    emailed: () => emailed,
    ask: () => shop.call('POST', '/custom-orders', REQUEST),
    link: async () => {
      await owner('POST', '/admin/whatsapp');
      bridge.news({ state: 'open', number: OWNER });
    },
  };
}

test('the owner links a number by scanning a code, and can end it', async (t) => {
  const { call, owner, bridge, whatsapp } = await withWhatsApp(t);
  assert.equal((await call('POST', '/admin/whatsapp')).status, 401);
  const status = async () => (await owner('GET', '/admin/whatsapp')).body;
  assert.deepEqual(await status(), { state: 'off' });
  assert.deepEqual((await owner('POST', '/admin/whatsapp')).body, { state: 'starting' });
  await owner('POST', '/admin/whatsapp');
  assert.equal(bridge.starts, 1, 'a second press starts nothing');
  bridge.news({ state: 'scan', qr: 'code 1' });
  assert.deepEqual(await status(), { state: 'scan', qr: 'code 1' });
  assert.equal((await call('GET', '/settings')).body.whatsapp, false);

  const first = bridge.news;
  first({ state: 'open', number: OWNER });
  assert.deepEqual(await status(), { state: 'linked', number: OWNER });
  assert.equal((await call('GET', '/settings')).body.whatsapp, true);
  first({ state: 'closed' });
  assert.deepEqual(await status(), { state: 'reconnecting', number: OWNER });

  assert.deepEqual((await owner('DELETE', '/admin/whatsapp')).body, { state: 'off' });
  assert.equal(bridge.unlinked, true);
  first({ state: 'open', number: OWNER }); // late news from the one that ended
  assert.deepEqual(whatsapp.status(), { state: 'off' });

  const none = await start(t);
  const other = await none.admin();
  assert.equal((await other('GET', '/admin/whatsapp')).status, 503);
});

test('news about a custom order goes by WhatsApp and by email', async (t) => {
  const { db, call, owner, link, ask, sent, whatsapp } = await withWhatsApp(t);
  await link();
  const { reference, token, message } = (await ask()).body;
  assert.match(message, /an email to .* and a WhatsApp message to 9811122233/);
  await owner('PATCH', `/admin/custom-requests/${reference}`, {
    quote: 2800,
    makingDays: 7,
    message: 'We can paint this for you.',
  });
  const paying = checkout({ email: undefined, items: undefined });
  const paid = await call('POST', '/custom-orders/pay', { ...paying, token, expectedTotal: 2800 });
  const { id } = paid.body.order;
  await call('POST', '/custom-orders/open', { token }); // read so far, so the next one is news
  await owner('POST', `/admin/custom-requests/${reference}/messages`, { text: 'It is drying.' });
  await owner('PATCH', `/admin/orders/${id}`, {
    status: 'shipped',
    courier: 'BlueDart',
    awb: 'BD1',
  });
  await whatsapp.flush();
  await until(() => sent.length === 5);
  const page = `${SHOP}/my-custom-order/#${token}`;
  const says = [
    /We have your custom order request/,
    /is accepted/,
    /Your Veraah order/,
    /A message about/,
  ];
  for (const [i, words] of [...says, /is on its way.*BlueDart.*BD1/s].entries()) {
    assert.equal(sent[i]!.number, REQUEST.whatsapp);
    assert.match(sent[i]!.text, words);
    assert.ok(sent[i]!.text.includes(page));
    assert.match(sent[i]!.text, /don’t answer here/);
  }
  assert.doesNotMatch(sent.map(({ text }) => text).join(), /drying|Ivory/, 'nothing private');
  assert.equal(emails(db).length, 5, 'the same news by email, once each');
  assert.equal(new Set(emails(db)).size, 5);
  assert.deepEqual(
    all(db, "SELECT 1 FROM outbox WHERE whatsapp IS NOT NULL AND (sent_at IS NULL OR body != '')"),
    [],
    'the text isn’t kept once sent',
  );
});

test('news about any order goes to the number typed at checkout too, without its private links', async (t) => {
  const { db, place, owner, link, sent, whatsapp } = await withWhatsApp(t);
  await link();
  const { id, customer, billToken } = (await place()).body;
  await owner('PATCH', `/admin/orders/${id}`, {
    status: 'shipped',
    courier: 'BlueDart',
    awb: 'B1',
  });
  await owner('PATCH', `/admin/orders/${id}`, { status: 'delivered' });
  await owner('PATCH', `/admin/orders/${id}`, { status: 'refunded' });
  await whatsapp.flush();
  await until(() => sent.length === 3);
  assert.deepEqual(
    sent.map(({ number }) => number),
    Array(3).fill(customer.phone),
  );
  const texts = sent.map(({ text }) => text).join();
  assert.match(texts, /is on its way.*BlueDart.*refund/s);
  assert.doesNotMatch(texts, /\/bill\/|this email/);
  assert.ok(!texts.includes(billToken));
  assert.match(sent[0]!.text, /don’t answer here/);
  assert.equal(emails(db).length, 3);
  assert.match(waitingEmails(db)[0]!.body, /\/bill\/#/);
  assert.doesNotMatch(waitingEmails(db)[0]!.body, /don’t answer here/);
});

test('the owner gets their news on their own number, which the shop never shows', async (t) => {
  const { db, call, owner, link, ask, sent, whatsapp } = await withWhatsApp(t);
  await link();
  const mine = '/admin/whatsapp/owner';
  assert.equal((await call('GET', mine)).status, 401);
  assert.deepEqual((await owner('GET', mine)).body, { phone: '' });
  assert.ok((await owner('PUT', mine, { phone: '12' })).body.fields.phone);
  assert.deepEqual((await owner('PUT', mine, { phone: '+91 98200 11122' })).body, {
    phone: '9820011122',
  });
  await ask();
  await whatsapp.flush();
  await until(() => sent.length === 2);
  const told = sent.filter(({ number }) => number === '9820011122');
  assert.equal(told.length, 1);
  assert.match(told[0]!.text, /Someone asks for a custom set.*\/admin\/custom-orders\//s);
  assert.equal(waitingEmails(db).length, 2, 'both by email too');
  assert.doesNotMatch(JSON.stringify((await call('GET', '/settings')).body), /98200/);

  await owner('PUT', mine, { phone: '' });
  await ask();
  await whatsapp.flush();
  await until(() => sent.length === 3);
  assert.equal(sent[2]!.number, REQUEST.whatsapp);
});

test('back in stock: to the phone too, for those who typed one', async (t) => {
  const { db, call, owner, link, sent, whatsapp } = await withWhatsApp(t);
  await link();
  const tool = one<{ id: string; slug: string }>(
    db,
    `SELECT v.id, p.slug FROM variants v JOIN products p ON p.id = v.product_id
     WHERE p.slug = 'cuticle-pusher'`,
  )!;
  const stock = (n: number) => owner('POST', `/admin/stock/${tool.id}`, { stock: n });
  await stock(0);
  const alert = { productSlug: tool.slug, variantId: tool.id };
  await call('POST', '/notify-me', { ...alert, email: 'one@example.com' });
  const two = { ...alert, email: 'two@example.com' };
  assert.match((await call('POST', '/notify-me', two)).body.message, /email two@example.com/);
  // Asked again, now with a number.
  const { message } = (await call('POST', '/notify-me', { ...two, phone: '98200 11122' })).body;
  assert.match(message, /two@example.com and message 9820011122/);
  await stock(4);
  await whatsapp.flush();
  await until(() => sent.length === 1);
  assert.equal(sent[0]!.number, '9820011122');
  assert.match(sent[0]!.text, /is back in stock/);
  assert.deepEqual(
    waitingEmails(db).map(({ recipient }) => recipient),
    ['one@example.com', 'two@example.com'],
  );
});

test('a new password and the newsletter stay out of WhatsApp', async (t) => {
  const { db, call, link, sent, whatsapp } = await withWhatsApp(t);
  const { email, phone } = checkout();
  const me = { name: 'Ananya', email, phone, password: 'correct horse battery' };
  assert.equal((await call('POST', '/auth/sign-up', me)).status, 201);
  await link();
  await call('POST', '/auth/forgot-password', { email });
  await whatsapp.flush();
  assert.match(emails(db).join(), /new Veraah password/);
  assert.equal(waitingOnWhatsApp(db), 0);
  assert.equal(sent.length, 0);
});

test('what can’t be sent by WhatsApp still arrives by email, and only once', async (t) => {
  const { db, link, ask, bridge, sent, whatsapp } = await withWhatsApp(t);
  await ask();
  assert.equal(emails(db).length, 1, 'no number is linked yet');
  await link();
  bridge.answer = async () => 'nobody';
  await ask();
  await whatsapp.flush();
  await until(() => emails(db).length === 2);
  bridge.answer = () => Promise.reject(new Error('odd'));
  await ask();
  await whatsapp.flush();
  await until(() => emails(db).length === 3);
  assert.equal(waitingOnWhatsApp(db), 0, 'and it isn’t tried again');

  // A lost connection may come back in a moment, so it waits for a while, but not for long.
  bridge.answer = async () => 'sent';
  bridge.news({ state: 'closed' });
  await ask();
  await whatsapp.flush();
  assert.equal(emails(db).length, 4);
  assert.equal(waitingOnWhatsApp(db), 1);
  run(
    db,
    'UPDATE outbox SET created_at = ? WHERE whatsapp IS NOT NULL AND sent_at IS NULL',
    new Date(Date.now() - 11 * 60_000).toISOString(),
  );
  await whatsapp.flush();
  assert.equal(waitingOnWhatsApp(db), 0);
  assert.equal(emails(db).length, 4);
  await ask();
  bridge.news({ state: 'open', number: OWNER });
  await until(() => sent.length === 1);
  assert.equal(emails(db).length, 5);
});

test('a flood goes by email only, so WhatsApp doesn’t take the number for spam', async (t) => {
  const { db, link, ask, sent, whatsapp } = await withWhatsApp(t);
  await link();
  await ask();
  await whatsapp.flush();
  assert.equal(sent.length, 1);
  run(
    db,
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 59)
     INSERT INTO outbox (created_at, recipient, subject, body, whatsapp, sent_at)
     SELECT ?1, 'x@example.com', 'x', '', '9811122233', ?1 FROM n`,
    new Date().toISOString(),
  );
  await ask();
  await whatsapp.flush();
  await until(() => waitingOnWhatsApp(db) === 0);
  assert.equal(emails(db).length, 2);
  assert.equal(sent.length, 1);
});

test('when WhatsApp ends the link, nothing waits for it and the owner is told', async (t) => {
  const { db, link, ask, bridge, whatsapp, call } = await withWhatsApp(t);
  await link();
  bridge.news({ state: 'closed' });
  await ask();
  assert.equal(waitingOnWhatsApp(db), 1);
  bridge.news({ state: 'unlinked' });
  assert.equal(waitingOnWhatsApp(db), 0);
  assert.equal(emails(db).length, 1);
  assert.deepEqual(whatsapp.status(), { state: 'off' });
  assert.equal((await call('GET', '/settings')).body.whatsapp, false);
  const told = waitingEmails(db).filter(({ subject }) => /no longer connected/.test(subject));
  assert.equal(told.length, 1);
  assert.match(told[0]!.body, new RegExp(OWNER));

  // A code nobody scanned is no news.
  whatsapp.connect();
  bridge.news({ state: 'scan', qr: 'x' });
  bridge.news({ state: 'unlinked' });
  assert.deepEqual(whatsapp.status(), { state: 'off' });
  assert.equal(waitingEmails(db).filter(({ subject }) => /no longer/.test(subject)).length, 1);
});

test('a server without the keys of the linked number uses email', async (t) => {
  const db = openDb(':memory:');
  seedCatalogue(db);
  run(db, "INSERT INTO whatsapp (id, number, linked_at) VALUES (1, ?, 'x')", OWNER);
  const whatsapp = createWhatsApp(db, {
    shop: SHOP,
    hasKeys: () => false,
    start: () => assert.fail('nothing to start with'),
  });
  t.after(() => whatsapp.stop());
  assert.deepEqual(whatsapp.status(), { state: 'off' });
  assert.match(waitingEmails(db)[0]!.subject, /no longer connected/);
});

test('the bridge runs on its own: it is started again after a crash, and gets no keys', async (t) => {
  t.mock.method(console, 'error', () => {});
  process.env.SECRET_FOR_TEST = 'not for the bridge';
  t.after(() => delete process.env.SECRET_FOR_TEST);
  const folder = mkdtempSync(join(tmpdir(), 'veraah-bridge-'));
  writeFileSync(join(folder, 'keys'), 'x');
  const news: BridgeNews[] = [];
  const script = fileURLToPath(new URL('./pretend-bridge.ts', import.meta.url));
  const bridge = bridgeIn(folder, { script, firstWait: 20 })((told) => news.push(told));
  t.after(() => bridge.stop());
  await until(() => news.length === 1);
  assert.deepEqual(news, [{ state: 'open', number: 'no secret' }]);
  assert.equal(await bridge.send('9811122233', 'Hello'), 'sent');
  assert.equal(await bridge.send('9811122233', 'nobody'), 'nobody');
  await assert.rejects(bridge.send('9811122233', 'crash'));
  await until(() => news.length === 3);
  assert.deepEqual(news.slice(1), [{ state: 'closed' }, news[0]]);
  assert.equal(await bridge.send('9811122233', 'Hello again'), 'sent');
  await bridge.unlink();
  assert.equal(existsSync(folder), false, 'its keys are gone');
  await sleep(60);
  assert.equal(news.length, 3, 'and it stays off');
});
