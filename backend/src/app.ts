/** Every address the backend answers, in one list. What each one takes and gives is in API.md. */
import {
  getProfile,
  requestPasswordReset,
  resetPassword,
  saveProfile,
  signIn,
  signOut,
  signUp,
  userFor,
  type SignedIn,
} from './auth.ts';
import { allCollections, liveDiscounts, shopBundles, shopProducts } from './catalogue.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { createHttpServer, HttpError, type Context, type Routes, type User } from './http.ts';
import { ordersOf, placeOrder, quote, trackOrder } from './orders.ts';
import { demoPayments, type Payments } from './payments.ts';
import { shopReviews } from './reviews.ts';
import { getSettings } from './settings.ts';

export interface AppOptions {
  db: Db;
  config: Pick<Config, 'shopOrigins' | 'trustProxy' | 'secureCookies' | 'payments'>;
  onWrite?(): void;
  log?(line: string): void;
  /** For tests. */
  payments?: Payments;
}

function found<T>(record: T | undefined): T {
  if (record === undefined) throw new HttpError(404, 'Not found.');
  return record;
}

/** What the browser may know about who is signed in. */
const publicUser = ({ name, email, role }: User) => ({ name, email, role });

export function createApp({ db, config, onWrite, log, payments: given }: AppOptions) {
  const payments = given ?? (config.payments === 'demo' ? demoPayments : null);

  const shop: Routes = {
    'GET /health': { handle: () => ({ ok: getSettings(db) !== undefined }) },
    'GET /products': { handle: () => shopProducts(db) },
    'GET /products/:slug': {
      handle: ({ params }) => found(shopProducts(db).find((p) => p.slug === params.slug)),
    },
    'GET /collections': { handle: () => allCollections(db) },
    'GET /collections/:slug': {
      handle: ({ params }) => found(allCollections(db).find((c) => c.slug === params.slug)),
    },
    'GET /bundles': { handle: () => shopBundles(db) },
    'GET /bundles/:slug': {
      handle: ({ params }) => found(shopBundles(db).find((b) => b.slug === params.slug)),
    },
    'GET /settings': { handle: () => getSettings(db) },
    'GET /pricing-rules': {
      handle: () => ({ discounts: liveDiscounts(db), shipping: getSettings(db).shipping }),
    },
    'GET /reviews': { handle: ({ query }) => shopReviews(db, query.get('product')) },
    'POST /quote': { limit: 300, handle: ({ body }) => quote(db, body) },
    'POST /orders': {
      status: 201,
      limit: 30,
      handle: ({ body, user, header }) =>
        placeOrder(db, payments, body, { user, idempotencyKey: header('idempotency-key') }),
    },
    'POST /orders/track': { limit: 30, handle: ({ body }) => trackOrder(db, body) },
  };

  const secure = config.secureCookies;
  const welcome = ({ setCookie }: Context, { user, cookie }: SignedIn) => {
    setCookie(cookie);
    return publicUser(user);
  };
  const account: Routes = {
    'POST /auth/sign-up': {
      status: 201,
      limit: 10,
      handle: async (context) => welcome(context, await signUp(db, context.body, secure)),
    },
    'POST /auth/sign-in': {
      limit: 20,
      handle: async (context) => welcome(context, await signIn(db, context.body, secure)),
    },
    'POST /auth/sign-out': {
      handle: ({ cookie, setCookie }) => {
        setCookie(signOut(db, cookie, secure));
        return { ok: true };
      },
    },
    'GET /auth/me': { handle: ({ user }) => ({ user: user && publicUser(user) }) },
    'POST /auth/forgot-password': {
      limit: 5,
      handle: ({ body }) => requestPasswordReset(db, body),
    },
    'POST /auth/reset-password': { limit: 10, handle: ({ body }) => resetPassword(db, body) },

    // Only reached signed in: http.ts checks every address under /account.
    'GET /account/orders': { handle: ({ user }) => ordersOf(db, user!) },
    'GET /account/profile': { handle: ({ user }) => getProfile(db, user!) },
    'PUT /account/profile': { handle: ({ user, body }) => saveProfile(db, user!, body) },
  };

  return createHttpServer({
    config,
    routes: { ...shop, ...account },
    userFor: (cookie) => userFor(db, cookie, secure),
    onWrite,
    log,
  });
}
