/** The mobile number on an account, and the code WhatsApp brings to check it. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { run } from '../src/db.ts';
import { sendCode } from '../src/phone.ts';
import type { WhatsApp } from '../src/whatsapp.ts';
import { cookieOf, start } from './helpers.ts';

const PHONE = '9876543210';
const account = {
  name: 'Ananya Mehta',
  email: 'ananya@example.com',
  password: 'correct horse',
  phone: PHONE,
};

/** A shop whose WhatsApp keeps what it was asked to send. */
async function shop(t: TestContext, answer: 'sent' | 'nobody' | 'unavailable' = 'sent') {
  const texts: string[] = [];
  const state = { linked: true };
  const whatsapp = {
    status: () => (state.linked ? { state: 'linked', number: '9000000001' } : { state: 'off' }),
    sendNow: async (_number: string, text: string) => {
      texts.push(text);
      return answer;
    },
    flush: async () => {},
  } as unknown as WhatsApp;
  const app = await start(t, { whatsapp });
  const codeIn = () => /\d{6}/.exec(texts.at(-1) ?? '')![0];
  return { ...app, texts, state, codeIn, whatsapp };
}

test('signing up takes a mobile number, and the account keeps it', async (t) => {
  const { call } = await start(t);
  const { phone, ...without } = account;
  const refused = await call('POST', '/auth/sign-up', without);
  assert.equal(refused.status, 400);
  assert.ok(refused.body.fields.phone);

  const up = await call('POST', '/auth/sign-up', account);
  assert.equal(up.status, 201);
  const me = await call('GET', '/auth/me', undefined, cookieOf(up));
  assert.equal(me.body.user.phone, phone);
});

test('with WhatsApp connected, the number is checked with a code', async (t) => {
  const { call, codeIn, texts } = await shop(t);
  const without = await call('POST', '/auth/sign-up', account);
  assert.equal(without.status, 400);
  assert.ok(without.body.fields.code);

  const asked = await call('POST', '/auth/phone-code', { phone: PHONE });
  assert.deepEqual(asked.body, { sent: true });
  assert.match(texts[0]!, /5 minutes/);
  const wrong = codeIn() === '000000' ? '111111' : '000000';
  assert.equal((await call('POST', '/auth/sign-up', { ...account, code: wrong })).status, 400);
  assert.equal((await call('POST', '/auth/sign-up', { ...account, code: codeIn() })).status, 201);
});

test('a code stops working after 5 minutes, and after 5 wrong tries', async (t) => {
  const { call, codeIn, db } = await shop(t);
  await call('POST', '/auth/phone-code', { phone: PHONE });
  run(db, 'UPDATE phone_codes SET expires_at = ?', new Date(Date.now() - 1000).toISOString());
  assert.equal((await call('POST', '/auth/sign-up', { ...account, code: codeIn() })).status, 400);

  run(db, 'DELETE FROM phone_codes');
  await call('POST', '/auth/phone-code', { phone: PHONE });
  const code = codeIn();
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i += 1) await call('POST', '/auth/sign-up', { ...account, code: wrong });
  assert.equal((await call('POST', '/auth/sign-up', { ...account, code })).status, 400);
});

test('asking again within a minute sends no second message', async (t) => {
  const { call, texts } = await shop(t);
  await call('POST', '/auth/phone-code', { phone: PHONE });
  await call('POST', '/auth/phone-code', { phone: PHONE });
  assert.equal(texts.length, 1);
});

test('nobody is stuck when WhatsApp can’t bring the code', async (t) => {
  const off = await shop(t);
  off.state.linked = false;
  assert.deepEqual((await off.call('POST', '/auth/phone-code', { phone: PHONE })).body, {
    sent: false,
  });
  assert.equal((await off.call('POST', '/auth/sign-up', account)).status, 201);

  const failing = await shop(t, 'unavailable');
  assert.deepEqual((await failing.call('POST', '/auth/phone-code', { phone: PHONE })).body, {
    sent: false,
  });
  assert.equal((await failing.call('POST', '/auth/sign-up', account)).status, 201);
});

test('codes leave room in the day for news about orders', async (t) => {
  const { db, texts, whatsapp } = await shop(t);
  for (let i = 0; i < 31; i += 1) await sendCode(db, whatsapp, { phone: `98765432${10 + i}` });
  assert.equal(texts.length, 30);
});

test('an account adds or changes its number, checked the same way', async (t) => {
  const { call, codeIn, state } = await shop(t);
  state.linked = false;
  const cookie = cookieOf(await call('POST', '/auth/sign-up', account));
  state.linked = true;
  const change = (body: object) => call('POST', '/account/phone', body, cookie);
  assert.equal((await change({ phone: '9811122233' })).status, 400);
  await call('POST', '/auth/phone-code', { phone: '9811122233' });
  assert.equal((await change({ phone: '9811122233', code: codeIn() })).status, 200);
  const me = await call('GET', '/auth/me', undefined, cookie);
  assert.equal(me.body.user.phone, '9811122233');
});

test('an older account gets its number from its next order', async (t) => {
  const { call, place, db } = await start(t);
  const cookie = cookieOf(await call('POST', '/auth/sign-up', account));
  run(db, 'UPDATE users SET phone = NULL');
  await place({}, cookie);
  const me = await call('GET', '/auth/me', undefined, cookie);
  assert.equal(me.body.user.phone, '9876543210');
});
