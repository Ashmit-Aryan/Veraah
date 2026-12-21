/** Every address the backend answers, in one list. What each one takes and gives is in API.md. */
import { allCollections, liveDiscounts, shopBundles, shopProducts } from './catalogue.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { createHttpServer, HttpError, type Routes } from './http.ts';
import { placeOrder, quote, trackOrder } from './orders.ts';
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

  return createHttpServer({
    config,
    routes: shop,
    userFor: () => null,
    onWrite,
    log,
  });
}
