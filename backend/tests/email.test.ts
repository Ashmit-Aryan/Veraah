/** Emails, sent to a small mail server that runs inside the test. */
import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { openDb, run, type Db } from '../src/db.ts';
import { NEWSLETTER_DAY_LIMIT, queueEmail, startPost, waitingEmails } from '../src/email.ts';
import {
  allLetters,
  createLetter,
  removeSubscriber,
  sendLetter,
  subscribe,
  unsubscribe,
} from '../src/newsletter.ts';

const LATER = '451 try later';
const NEVER = '550 not allowed';

/** Speaks just enough SMTP. `refuse` is its answer when it turns every message away. */
async function mailServer(t: TestContext) {
  const state = { refuse: '', received: [] as string[] };
  const server = createServer((socket) => {
    let message: string | null = null;
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString();
      if (message !== null) {
        message += text;
        if (!message.endsWith('\r\n.\r\n')) return;
        state.received.push(message);
        message = null;
        socket.write('250 ok\r\n');
      } else if (text.startsWith('DATA')) {
        message = '';
        socket.write('354 go on\r\n');
      } else if (text.startsWith('MAIL') && state.refuse) {
        socket.write(`${state.refuse}\r\n`);
      } else {
        socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { state, smtpUrl: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test('a waiting email is sent once, with links to the shop, and its text is not kept', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  t.mock.method(console, 'error', () => {});
  const db = openDb(':memory:');
  const post = startPost(db, { smtpUrl, from: 'care@veraah.test', shop: 'https://veraah.test' });
  t.after(() => post.stop());
  queueEmail(db, 'a@example.com', 'Hello\r\nBcc: spy@example.com', ['Hi', { link: '/reset/#abc' }]);

  state.refuse = LATER;
  await post.flush();
  assert.equal(state.received.length, 0);
  assert.equal(waitingEmails(db).length, 1, 'it waits for the next try');

  state.refuse = '';
  await Promise.all([post.flush(), post.flush()]);
  await post.flush();
  assert.equal(state.received.length, 1);
  const [message] = state.received;
  assert.match(message!, /https:\/\/veraah\.test\/reset\/#abc/);
  assert.match(message!, /^To: a@example\.com\r$/m);
  assert.doesNotMatch(message!, /^Bcc:/m);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM outbox').all()), /abc/);
});

test('emails survive a mail server that is down for a while', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  const errors = t.mock.method(console, 'error', () => {});
  const db = openDb(':memory:');
  const settings = { from: 'care@veraah.test', shop: 'https://veraah.test' };
  const down = startPost(db, { ...settings, smtpUrl: 'smtp://127.0.0.1:1' });
  for (const to of ['a@example.com', 'b@example.com']) queueEmail(db, to, 'Your order', ['Hi']);
  for (let i = 0; i < 10; i += 1) await down.flush();
  down.stop();
  assert.equal(errors.mock.callCount(), 10, 'one line per try, not one per email');
  const up = startPost(db, { ...settings, smtpUrl });
  t.after(() => up.stop());
  await up.flush();
  assert.equal(state.received.length, 2);
});

test('one that is turned away is left for the timer, then given up', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  t.mock.method(console, 'error', () => {});
  const db = openDb(':memory:');
  const post = startPost(db, { smtpUrl, from: 'care@veraah.test', shop: 'https://veraah.test' });
  t.after(() => post.stop());
  queueEmail(db, 'a@example.com', 'Your order', ['Hi']);
  state.refuse = NEVER;
  const attempts = () => db.prepare('SELECT attempts FROM outbox').get()!.attempts;
  for (let i = 0; i < 5; i += 1) await post.flush({ onlyNew: true });
  assert.equal(attempts(), 1, 'requests don’t use up its tries');
  const round = post.flush();
  await post.flush({ onlyNew: true });
  await round;
  assert.equal(attempts(), 2, 'also not when they come during a round of the timer');
  for (let i = 0; i < 20; i += 1) await post.flush();
  assert.equal(attempts(), 8);
  assert.equal(waitingEmails(db).length, 0);
});

test('one that is told “later” is kept until it goes out', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  t.mock.method(console, 'error', () => {});
  const db = openDb(':memory:');
  const post = startPost(db, { smtpUrl, from: 'care@veraah.test', shop: 'https://veraah.test' });
  t.after(() => post.stop());
  queueEmail(db, 'a@example.com', 'Your order', ['Hi']);
  state.refuse = LATER; // e.g. the day's limit is reached
  for (let i = 0; i < 20; i += 1) await post.flush();
  await post.flush({ onlyNew: true });
  assert.equal(waitingEmails(db).length, 1);
  state.refuse = '';
  await post.flush();
  assert.equal(state.received.length, 1);
});

test('a wrong sender address loses no emails: they get new tries after a restart', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  t.mock.method(console, 'error', () => {});
  const db = openDb(':memory:');
  const settings = { smtpUrl, shop: 'https://veraah.test' };
  const wrong = startPost(db, { ...settings, from: 'wrong@veraah.test' });
  queueEmail(db, 'a@example.com', 'Your order', ['Hi']);
  state.refuse = NEVER;
  for (let i = 0; i < 20; i += 1) await wrong.flush();
  wrong.stop();
  state.refuse = '';
  const right = startPost(db, { ...settings, from: 'care@veraah.test' });
  t.after(() => right.stop());
  await right.flush();
  assert.equal(state.received.length, 1);
});

test('the text of an email too old to send is not kept', () => {
  const db = openDb(':memory:');
  const texts = () =>
    db
      .prepare('SELECT body FROM outbox ORDER BY id')
      .all()
      .map((row) => row.body);
  queueEmail(db, 'a@example.com', 'Your order', ['A home address']);
  queueEmail(db, 'b@example.com', 'Your order', ['Still waiting']);
  run(db, "UPDATE outbox SET created_at = '2026-01-01T00:00:00.000Z' WHERE id = 1");
  queueEmail(db, 'c@example.com', 'Your order', ['New']);
  const [old, waiting, fresh] = texts();
  assert.equal(old, '');
  assert.match(String(waiting), /Still waiting/);
  assert.match(String(fresh), /New/);
});

test('old emails are not sent when email is set up later', () => {
  const db = openDb(':memory:');
  queueEmail(db, 'a@example.com', 'Your order', ['Hi']);
  assert.equal(waitingEmails(db).length, 1);
  run(db, "UPDATE outbox SET created_at = '2026-01-01T00:00:00.000Z'");
  assert.equal(waitingEmails(db).length, 0);
});

/** A newsletter on its way to this many people: p1@example.com and so on. */
function letterFor(people: number) {
  const db = openDb(':memory:');
  for (let i = 1; i <= people; i += 1) subscribe(db, { email: `p${i}@example.com` });
  const { id } = createLetter(db, { subject: 'New drops', text: 'Hello from Noida' });
  sendLetter(db, String(id), true);
  return db;
}
const numbers = (db: Db) => {
  const { sent, waiting, failed } = allLetters(db)[0]!;
  return { sent, waiting, failed };
};

test('a newsletter goes to each person once, with their own link to stop it', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  const db = letterFor(3);
  removeSubscriber(db, { email: 'p2@example.com' }); // left while it was waiting
  const post = startPost(db, { smtpUrl, from: 'care@veraah.test', shop: 'https://veraah.test' });
  t.after(() => post.stop());
  await Promise.all([post.flush(), post.flush()]);
  await post.flush();
  assert.equal(state.received.length, 2);
  assert.deepEqual(numbers(db), { sent: 2, waiting: 0, failed: 0 });
  const tokens = state.received.map((raw) => {
    const message = raw.replaceAll('=\r\n', '').replaceAll('\r\n ', ' ');
    assert.match(message, /Hello from Noida/);
    const link = /^List-Unsubscribe: <https:\/\/veraah\.test\/unsubscribe\/#([0-9a-f]{32})>\r$/m;
    const token = link.exec(message)![1]!;
    assert.ok(message.includes(`To stop it: https://veraah.test/unsubscribe/#${token}`));
    return token;
  });
  assert.notEqual(tokens[0], tokens[1]);
  unsubscribe(db, { token: tokens[0] });
  assert.deepEqual(
    db
      .prepare('SELECT email FROM newsletter')
      .all()
      .map((row) => row.email),
    ['p3@example.com'],
  );
});

test('newsletters leave room for orders: a limit a day, and orders go first', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  const db = letterFor(NEWSLETTER_DAY_LIMIT + 5);
  queueEmail(db, 'first@example.com', 'Your order', ['Hi']);
  const post = startPost(db, { smtpUrl, from: 'care@veraah.test', shop: 'https://veraah.test' });
  t.after(() => post.stop());
  const round = post.flush();
  while (state.received.length < 5) await new Promise((resolve) => setTimeout(resolve, 1));
  queueEmail(db, 'second@example.com', 'Your order', ['Hi']);
  await post.flush({ onlyNew: true });
  await round;
  const to = state.received.map((message) => /^To: (.*)\r$/m.exec(message)![1]);
  assert.equal(to[0], 'first@example.com');
  assert.ok(to.indexOf('second@example.com') < 20, 'it doesn’t wait for the whole newsletter');
  assert.equal(state.received.length, NEWSLETTER_DAY_LIMIT, 'order emails count too');

  queueEmail(db, 'third@example.com', 'Your order', ['Hi']);
  await post.flush();
  assert.equal(state.received.length, NEWSLETTER_DAY_LIMIT + 1, 'orders still go out');
  // The next day the rest goes.
  run(db, "UPDATE letter_sends SET sent_at = '2026-01-01T00:00:00.000Z' WHERE sent_at IS NOT NULL");
  await post.flush();
  assert.deepEqual(numbers(db), { sent: NEWSLETTER_DAY_LIMIT + 5, waiting: 0, failed: 0 });
});

test('a newsletter stops at “later”, and gives up on an address that is refused', async (t) => {
  const { state, smtpUrl } = await mailServer(t);
  const errors = t.mock.method(console, 'error', () => {});
  const db = letterFor(3);
  const post = startPost(db, { smtpUrl, from: 'care@veraah.test', shop: 'https://veraah.test' });
  t.after(() => post.stop());
  state.refuse = LATER;
  await post.flush();
  for (let i = 0; i < 5; i += 1) await post.flush({ onlyNew: true });
  assert.equal(errors.mock.callCount(), 1, 'it asks again when the timer runs, not before');
  for (let i = 0; i < 20; i += 1) await post.flush();
  assert.deepEqual(numbers(db), { sent: 0, waiting: 3, failed: 0 });
  state.refuse = NEVER;
  for (let i = 0; i < 8; i += 1) await post.flush();
  assert.deepEqual(numbers(db), { sent: 0, waiting: 0, failed: 3 });
});
