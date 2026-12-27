/** The settings that must never be wrong on a live shop. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.ts';

const LIVE = { SHOP_ORIGINS: 'https://veraah.in, https://www.veraah.in/' };

test('with nothing set, it runs on this computer only and takes no online payments', () => {
  const config = loadConfig({ ADMIN_EMAIL: '', ADMIN_PASSWORD: '' });
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.payments, 'off');
  assert.equal(config.secureCookies, false);
  assert.equal(config.adminPassword, undefined);
});

test('a live shop gets secure cookies and refuses pretend payments', () => {
  const config = loadConfig(LIVE);
  assert.deepEqual(config.shopOrigins, ['https://veraah.in', 'https://www.veraah.in']);
  assert.equal(config.secureCookies, true);
  assert.throws(() => loadConfig({ ...LIVE, PAYMENTS: 'demo' }), /mark unpaid orders as paid/);
  const mixed = `http://localhost:4321,${LIVE.SHOP_ORIGINS}`;
  assert.throws(() => loadConfig({ SHOP_ORIGINS: mixed, PAYMENTS: 'demo' }), /unpaid orders/);
});

test('Delhivery needs its key and its pickup place, and is off without them', () => {
  assert.equal(loadConfig({ DELHIVERY_TOKEN: '' }).delhivery, undefined);
  assert.deepEqual(loadConfig({ DELHIVERY_TOKEN: 'key', DELHIVERY_PICKUP: 'Noida' }).delhivery, {
    token: 'key',
    pickup: 'Noida',
    test: false,
  });
  assert.throws(() => loadConfig({ DELHIVERY_TOKEN: 'key' }), /need each other/);
});

test('UPI by hand needs a real UPI ID and a name, also on a live shop', () => {
  const upi = { ...LIVE, PAYMENTS: 'upi', UPI_ID: 'veraah.shop@okaxis', UPI_NAME: 'Veraah' };
  assert.deepEqual(loadConfig(upi).upi, { id: 'veraah.shop@okaxis', name: 'Veraah' });
  assert.throws(() => loadConfig({ ...upi, UPI_NAME: '' }), /UPI_ID and UPI_NAME/);
  assert.throws(() => loadConfig({ ...upi, UPI_ID: 'someone@gmail.com' }), /UPI_ID/);
  assert.equal(loadConfig({ ...upi, PAYMENTS: 'off' }).upi, undefined);
});

test('a bad value stops it from starting, and says which one without repeating it', () => {
  assert.throws(
    () => loadConfig({ ADMIN_PASSWORD: 'hunter2' }),
    (error: Error) => {
      assert.match(error.message, /at least 12 characters/);
      assert.doesNotMatch(error.message, /hunter2/);
      return true;
    },
  );
  // The sign-in form takes 200 at most, so a longer one would lock the admin out.
  assert.throws(() => loadConfig({ ADMIN_PASSWORD: 'x'.repeat(201) }), /at most 200 characters/);
  assert.throws(() => loadConfig({ SHOP_ORIGINS: 'veraah' }), /SHOP_ORIGINS/);
});
