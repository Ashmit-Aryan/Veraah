/** Emails, sent to a small mail server that runs inside the test. */
import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { openDb, run } from '../src/db.ts';
import { queueEmail, startPost, waitingEmails } from '../src/email.ts';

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
