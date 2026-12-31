/** A real server on a free port with its own database in memory, for one test. */
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import sharp from 'sharp';
import type { CartItem, Order } from '@/lib/schemas';
import { createApp, type AppOptions } from '../src/app.ts';
import { setAdmin } from '../src/auth.ts';
import { openDb, run, type Db } from '../src/db.ts';
import { seedCatalogue } from '../src/seed.ts';

export const SHOP = 'http://localhost:4321';

/** What takes back each version of the database after the ninth, in the order of MIGRATIONS (db.ts). */
const TAKE_BACK = [
  'ALTER TABLE products DROP COLUMN published_at; ALTER TABLE bundles DROP COLUMN published_at',
  "DELETE FROM options WHERE kind = 'shape'",
  'DROP INDEX custom_messages_client; ALTER TABLE custom_messages DROP COLUMN client_id',
  'DROP INDEX custom_requests_user; ALTER TABLE custom_requests DROP COLUMN user_id',
  'ALTER TABLE orders DROP COLUMN parcel_cancel',
  'DROP TABLE whatsapp; ALTER TABLE outbox DROP COLUMN whatsapp',
  'DROP TABLE phone_codes; ALTER TABLE users DROP COLUMN phone; ALTER TABLE users DROP COLUMN phone_checked',
  'DROP TABLE owner_phone; ALTER TABLE stock_alerts DROP COLUMN phone',
  'DROP TABLE instagram',
  'ALTER TABLE instagram DROP COLUMN account_id',
];

/** Leaves the database as an older version did, for tests of what the newer ones do with it. */
export function backTo(db: Db, version: number) {
  for (const sql of TAKE_BACK.slice(version - 9).reverse()) db.exec(sql);
  db.exec(`PRAGMA user_version = ${version}`);
}

/** A real photo, as the browser sends it: a JPG in base64. */
export const jpgOf = async (width = 20, height = width) =>
  (
    await sharp({ create: { width, height, channels: 3, background: '#6b1020' } })
      .jpeg()
      .toBuffer()
  ).toString('base64');

export interface Answer {
  status: number;
  // The tests check the shape themselves.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  headers: Headers;
}

/** The Cookie header a browser would send after this answer. */
export const cookieOf = (answer: Answer) => ({
  Cookie: answer.headers.getSetCookie()[0]!.split(';')[0]!,
});

export async function start(t: TestContext, options: Partial<AppOptions> = {}) {
  const db = options.db ?? openDb(':memory:');
  seedCatalogue(db); // does nothing when the test filled its own
  const server = createApp({
    db,
    config: { shopOrigins: [SHOP], trustProxy: false, secureCookies: false, payments: 'demo' },
    ...options,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
    db.close();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function call(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Answer> {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
      headers: response.headers,
    };
  }

  /** Order as the shop does: ask for the total first, then send it along. */
  async function place(patch: object = {}, headers?: Record<string, string>) {
    const input = checkout(patch);
    const quote = await call('POST', '/quote', input);
    const expectedTotal = quote.body.totals?.total ?? 0;
    return call('POST', '/orders', { expectedTotal, ...input }, headers);
  }

  const stockOf = (id: string) =>
    (db.prepare('SELECT stock FROM variants WHERE id = ?').get(id) as { stock: number }).stock;
  const setStock = (id: string, stock: number) =>
    run(db, 'UPDATE variants SET stock = ? WHERE id = ?', stock, id);

  /** Signs up a shopper and returns the header that makes a call theirs. */
  async function shopper(email = 'ananya@example.com') {
    const input = { name: 'Ananya Mehta', email, password: 'correct horse', phone: '9876543210' };
    return cookieOf(await call('POST', '/auth/sign-up', input));
  }

  /** Signs the admin in and returns a `call` that is theirs. */
  async function admin() {
    const input = { email: 'owner@example.com', password: 'the real owner’s password' };
    await setAdmin(db, input.email, input.password);
    const cookie = cookieOf(await call('POST', '/auth/sign-in', input));
    return (method: string, path: string, body?: unknown) => call(method, path, body, cookie);
  }

  return { db, server, base, call, place, shopper, admin, stockOf, setStock };
}

export const OXBLOOD = 'set-velvet-oxblood:almond:medium:S';

/** Velvet Oxblood as the shop's bag holds it (₹1,299). */
export const oxblood = (patch: Partial<CartItem> = {}): CartItem => ({
  key: OXBLOOD,
  kind: 'variant',
  productSlug: 'velvet-oxblood',
  variantId: OXBLOOD,
  name: 'Velvet Oxblood',
  image: '/images/products/velvet-oxblood.svg',
  unitPrice: 1299,
  qty: 1,
  ...patch,
});

export const PUSHER = 'tool-cuticle-pusher:almond:short:Custom';

/** The cuticle pusher (₹99, 12 in stock). Tools are counted; nail sets are made to order. */
export const pusher = (patch: Partial<CartItem> = {}): CartItem =>
  oxblood({
    key: PUSHER,
    productSlug: 'cuticle-pusher',
    variantId: PUSHER,
    name: 'Cuticle Pusher',
    unitPrice: 99,
    ...patch,
  });

/** The Evening Duo as the shop's bag holds it (₹2,149). */
export const eveningDuo = (patch: Partial<CartItem> = {}): CartItem => ({
  key: 'bundle:evening-duo',
  kind: 'bundle',
  name: 'Evening Duo',
  image: '/images/bundles/evening-duo.svg',
  unitPrice: 2149,
  qty: 1,
  ...patch,
});

/** A ₹1,000 gift card as the shop's bag holds it. */
export const giftCard = (details: Partial<CartItem['giftCard']> = {}): CartItem => ({
  key: 'giftcard:1',
  kind: 'gift-card',
  name: 'Veraah gift card',
  image: '/images/gift-card.svg',
  unitPrice: 1000,
  qty: 1,
  giftCard: {
    amount: 1000,
    recipientName: 'Rhea',
    recipientEmail: 'rhea@example.com',
    deliveryDate: '2099-01-01',
    ...details,
  },
});

export const checkout = (patch: object = {}) => ({
  email: 'ananya@example.com',
  phone: '9876543210',
  shippingAddress: {
    firstName: 'Ananya',
    lastName: 'Mehta',
    street: '14B Pali Hill Residences',
    city: 'Mumbai',
    state: 'Maharashtra',
    pin: '400050',
    phone: '9876543210',
  } satisfies Order['shippingAddress'],
  paymentMethod: 'upi',
  paymentDetail: 'GPay',
  items: [oxblood()],
  ...patch,
});
