/** Every address the backend answers, in one list. What each one takes and gives is in API.md. */
import { z } from 'zod';
import { filterOrders, salesSummary, statusCounts, topProducts } from '@/lib/admin';
import { findProduct } from '@/lib/product-options';
import { ORDER_STATUSES } from '@/lib/schemas';
import {
  changePhone,
  getProfile,
  keepPhone,
  requestPasswordReset,
  resetPassword,
  saveProfile,
  signIn,
  signOut,
  signUp,
  userFor,
  type SignedIn,
} from './auth.ts';
import { sendCode } from './phone.ts';
import {
  addOption,
  addVariant,
  allBundles,
  allCollections,
  allOptions,
  allProducts,
  createBundle,
  createCollection,
  createDiscount,
  createProduct,
  deleteBundle,
  deleteCollection,
  deleteDiscount,
  deleteOption,
  deleteProduct,
  deleteVariant,
  lowStock,
  patchBundle,
  patchDiscount,
  setStock,
  shopBundles,
  shopProducts,
  stockLog,
  updateBundle,
  updateCollection,
  updateProduct,
} from './catalogue.ts';
import type { Config } from './config.ts';
import {
  allLooks,
  allSizeCharts,
  allPosts,
  createPost,
  deletePost,
  hasPosts,
  instagramTiles,
  saveInstagramTiles,
  saveLooks,
  saveSizeCharts,
  shopLooks,
  shopPosts,
  updatePost,
} from './content.ts';
import type { Db } from './db.ts';
import {
  allCustomRequests,
  CUSTOMER_PHOTO_LIMIT,
  customOrdersOf,
  customPhoto,
  customRequestList,
  decideCustomRequest,
  openCustomOrder,
  payCustomOrder,
  markReadByCustomer,
  markReadByTeam,
  newsForCustomer,
  newsForTeam,
  photoOf,
  readCustomRequest,
  submitCustomOrder,
  writeAsCustomer,
  writeAsTeam,
} from './custom.ts';
import { delhivery, deliveryTo, type Courier } from './delivery.ts';
import { isLinked } from './email.ts';
import { allMessages, notifyMe, patchMessage, submitContact, submitReturn } from './forms.ts';
import { ANY, createWaiting, type WaitingLimits } from './live.ts';
import { createHttpServer, HttpError, type Context, type Routes, type User } from './http.ts';
import {
  allLetters,
  allSubscribers,
  createLetter,
  deleteLetter,
  removeSubscriber,
  sendLetter,
  stopLetter,
  subscribe,
  unsubscribe,
  updateLetter,
} from './newsletter.ts';
import {
  allCustomers,
  allOrders,
  billFor,
  discountsWithUses,
  orderById,
  ordersOf,
  placeOrder,
  quote,
  saveCustomerNote,
  trackOrder,
} from './orders.ts';
import { askPickup, bookPaid, bookParcel, changeOrder, parcelLabel } from './parcels.ts';
import { demoPayments, giftCardsOpen, methodsOf, type Payments } from './payments.ts';
import {
  deleteSignature,
  getSignature,
  PHOTO_BODY_LIMIT,
  photoBytes,
  savePhoto,
  saveSignature,
} from './photos.ts';
import { placeOf } from './pins.ts';
import { deleteReview, allReviews, patchReview, shopReviews, submitReview } from './reviews.ts';
import { forgetCustomer } from './retention.ts';
import { getSettings, ownerPhone, saveOwnerPhone, saveSettings } from './settings.ts';
import { decidePayment, openPayment, submitUtr } from './upi.ts';
import {
  connectInstagram,
  disconnectInstagram,
  instagramAccount,
  withInstagramPhotos,
} from './instagram.ts';
import type { WhatsApp } from './whatsapp.ts';

export interface AppOptions {
  db: Db;
  config: Pick<Config, 'shopOrigins' | 'trustProxy' | 'secureCookies' | 'payments'> &
    Partial<Pick<Config, 'smtpUrl' | 'delhivery' | 'upi'>>;
  onWrite?(): void;
  log?(line: string): void;
  /** Aborted when the server stops. */
  stopping?: AbortSignal;
  /** For tests. */
  payments?: Payments;
  courier?: Courier;
  whatsapp?: WhatsApp;
  instagramFetch?: typeof fetch;
  waiting?: Partial<WaitingLimits>;
}

function found<T>(record: T | undefined): T {
  if (record === undefined) throw new HttpError(404, 'Not found.');
  return record;
}

/** What the browser may know about who is signed in. */
const publicUser = ({ name, email, role, phone }: User) => ({
  name,
  email,
  role,
  ...(phone && { phone }),
});

const orderFilterSchema = z.object({
  status: z.enum(['all', ...ORDER_STATUSES]).default('all'),
  q: z.string().max(100).default(''),
  from: z.iso.date().optional(),
});
const waitingForSchema = z.object({ id: z.string().optional() });
const summarySchema = z.object({ days: z.coerce.number().int().min(1).max(366).default(30) });

export function routesFor({
  db,
  config,
  payments: given,
  courier = config.delhivery && delhivery(config.delhivery),
  whatsapp,
  instagramFetch,
  waiting,
}: Pick<
  AppOptions,
  'db' | 'config' | 'payments' | 'courier' | 'whatsapp' | 'instagramFetch' | 'waiting'
>): Routes {
  const bridged = () => {
    if (!whatsapp) throw new HttpError(503, 'WhatsApp can’t be used on this server.');
    return whatsapp;
  };
  /** The shopper doesn't wait for the courier. It is booked if the order is paid. */
  const bookSoon = (id: string | undefined) => {
    if (id) void bookPaid(db, courier, id).catch(console.error);
  };
  const { upi } = config;
  const payments = given ?? (upi ? { upi } : config.payments === 'demo' ? demoPayments : null);
  const customerWaits = createWaiting(db, waiting);
  const teamWaits = createWaiting(db, waiting);

  const shop: Routes = {
    'GET /health': { handle: () => ({ ok: getSettings(db) !== undefined }) },
    'GET /products': { handle: () => shopProducts(db) },
    'GET /products/:slug': {
      handle: ({ params }) => found(findProduct(shopProducts(db), params.slug!)),
    },
    'GET /photos/:id': { handle: ({ params }) => photoBytes(db, params.id!) },
    'GET /collections': { handle: () => allCollections(db) },
    'GET /collections/:slug': {
      handle: ({ params }) => found(allCollections(db).find((c) => c.slug === params.slug)),
    },
    'GET /bundles': { handle: () => shopBundles(db) },
    'GET /bundles/:slug': {
      handle: ({ params }) => found(shopBundles(db).find((b) => b.slug === params.slug)),
    },
    'GET /settings': {
      handle: () => {
        const products = shopProducts(db);
        const sets = products.filter((p) => p.category === 'sets');
        return {
          ...getSettings(db),
          payments: {
            methods: methodsOf(payments),
            demo: payments === demoPayments,
            byHand: payments !== null && 'upi' in payments,
            giftCards: giftCardsOpen(payments),
          },
          booksParcels: courier !== undefined,
          whatsapp: isLinked(db),
          has: {
            collections: allCollections(db).length > 0,
            bundles: shopBundles(db).length > 0,
            bestsellers: sets.some((p) => p.tags.includes('bestseller')),
            sale: sets.some((p) => p.tags.includes('sale')),
            journal: hasPosts(db),
            lookbook: shopLooks(db).length > 0,
            sizingKit: products.some((p) => p.slug === 'sizing-kit'),
          },
        };
      },
    },
    'GET /posts': { handle: () => shopPosts(db) },
    'GET /size-charts': { handle: () => allSizeCharts(db) },
    'GET /lookbook': { handle: () => shopLooks(db) },
    'GET /instagram': { handle: () => instagramTiles(db) },
    'GET /reviews': { handle: ({ query }) => shopReviews(db, query.get('product')) },
    'GET /delivery/:pin': {
      limit: 60,
      handle: async ({ params }) => ({
        ...(await deliveryTo(params.pin!, getSettings(db).shipping, courier ?? null)),
        place: placeOf(params.pin!),
      }),
    },
    'POST /quote': { limit: 300, handle: ({ body, user }) => quote(db, body, new Date(), user) },
    'POST /orders': {
      status: 201,
      limit: 30,
      handle: async ({ body, user, header }) => {
        const order = await placeOrder(db, payments, body, {
          user,
          idempotencyKey: header('idempotency-key'),
          courier,
        });
        if (user) keepPhone(db, user, order.customer.phone);
        bookSoon(order.id);
        return order;
      },
    },
    'POST /reviews': {
      status: 201,
      limit: 10,
      handle: ({ body, user }) => {
        submitReview(db, body, user);
        return { message: 'Thank you. Your review shows once we have read it.' };
      },
    },
    'POST /contact': { status: 201, limit: 10, handle: ({ body }) => submitContact(db, body) },
    'POST /returns': { status: 201, limit: 10, handle: ({ body }) => submitReturn(db, body) },
    'POST /custom-orders': {
      status: 201,
      limit: 10,
      handle: ({ body, user }) => submitCustomOrder(db, body, user),
    },
    // The token is in the body here too.
    'POST /custom-orders/open': { limit: 200, handle: ({ body }) => openCustomOrder(db, body) },
    'POST /custom-orders/photo': { limit: 600, handle: ({ body }) => customPhoto(db, body) },
    // An open page asks about 40 times in 15 minutes, and once more for each change.
    'POST /custom-orders/wait': {
      limit: 1000,
      handle: (context) => {
        const { id, read } = newsForCustomer(db, context.body);
        return customerWaits(context, id, read);
      },
    },
    'POST /custom-orders/read': { limit: 400, handle: ({ body }) => markReadByCustomer(db, body) },
    'POST /custom-orders/messages': {
      status: 201,
      limit: 100, // people send many short messages in a chat
      bodyLimit: CUSTOMER_PHOTO_LIMIT,
      handle: ({ body }) => writeAsCustomer(db, body),
    },
    'POST /custom-orders/pay': {
      status: 201,
      limit: 30,
      handle: async ({ body, user }) => {
        const page = await payCustomOrder(db, payments, body, { user, courier });
        bookSoon(page.order?.id);
        return page;
      },
    },
    'POST /newsletter': { status: 201, limit: 10, handle: ({ body }) => subscribe(db, body) },
    'POST /newsletter/unsubscribe': { limit: 20, handle: ({ body }) => unsubscribe(db, body) },
    'POST /notify-me': { status: 201, limit: 20, handle: ({ body }) => notifyMe(db, body) },
    'POST /orders/track': { limit: 30, handle: ({ body }) => trackOrder(db, body) },
    // The token is in the body, not the address: addresses end up in logs.
    'POST /bill': { limit: 60, handle: ({ body }) => billFor(db, body) },
    'POST /pay': { limit: 60, handle: ({ body }) => openPayment(db, payments, body) },
    'POST /pay/utr': { limit: 20, handle: ({ body }) => submitUtr(db, payments, body) },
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
      handle: async (context) => welcome(context, await signUp(db, context.body, secure, whatsapp)),
    },
    'POST /auth/phone-code': { limit: 10, handle: ({ body }) => sendCode(db, whatsapp, body) },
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
    'GET /account/custom-orders': { handle: ({ user }) => customOrdersOf(db, user!) },
    'POST /account/phone': {
      limit: 10,
      handle: ({ user, body }) => changePhone(db, user!, body, whatsapp),
    },
    'GET /account/profile': { handle: ({ user }) => getProfile(db, user!) },
    'PUT /account/profile': { handle: ({ user, body }) => saveProfile(db, user!, body) },
  };

  // Only reached by an admin: http.ts checks every address under /admin.
  const admin: Routes = {
    'GET /admin/summary': {
      handle: ({ query }) => {
        const { days } = summarySchema.parse({ days: query.get('days') ?? undefined });
        const orders = allOrders(db);
        return {
          ...salesSummary(orders, new Date(), days),
          topProducts: topProducts(orders),
          statusCounts: statusCounts(orders),
          lowStock: lowStock(db),
          pendingReviews: allReviews(db).filter((r) => r.status === 'pending').length,
          newCustomRequests: allCustomRequests(db).filter((r) => r.status === 'new' || r.unread)
            .length,
          openMessages: allMessages(db).filter((m) => m.status === 'open').length,
        };
      },
    },

    'GET /admin/posts': { handle: () => allPosts(db) },
    'POST /admin/posts': { status: 201, handle: ({ body }) => createPost(db, body) },
    'PUT /admin/posts/:slug': {
      handle: ({ params, body }) => updatePost(db, params.slug!, body),
    },
    'DELETE /admin/posts/:slug': { handle: ({ params }) => deletePost(db, params.slug!) },
    'PUT /admin/size-charts': { handle: ({ body }) => saveSizeCharts(db, body) },
    'GET /admin/lookbook': { handle: () => allLooks(db) },
    'PUT /admin/lookbook': { handle: ({ body }) => saveLooks(db, body) },
    'PUT /admin/instagram': {
      handle: async ({ body }) =>
        saveInstagramTiles(
          db,
          await withInstagramPhotos(db, body, instagramTiles(db), instagramFetch),
        ),
    },
    'GET /admin/instagram-account': { handle: () => instagramAccount(db) },
    'PUT /admin/instagram-account': {
      handle: ({ body }) => connectInstagram(db, body, instagramFetch),
    },
    'DELETE /admin/instagram-account': { handle: () => disconnectInstagram(db) },
    'POST /admin/photos': {
      status: 201,
      bodyLimit: PHOTO_BODY_LIMIT,
      handle: ({ body }) => savePhoto(db, body),
    },
    'GET /admin/products': { handle: () => allProducts(db) },
    'POST /admin/products': { status: 201, handle: ({ body }) => createProduct(db, body) },
    'PUT /admin/products/:slug': {
      handle: ({ params, body }) => updateProduct(db, params.slug!, body),
    },
    'DELETE /admin/products/:slug': { handle: ({ params }) => deleteProduct(db, params.slug!) },
    'POST /admin/products/:slug/variants': {
      status: 201,
      handle: ({ params, body }) => addVariant(db, params.slug!, body),
    },
    'DELETE /admin/variants/:variantId': {
      handle: ({ params }) => deleteVariant(db, params.variantId!),
    },
    'GET /admin/options': { handle: () => allOptions(db) },
    'POST /admin/options/:kind': {
      status: 201,
      handle: ({ params, body }) => addOption(db, params.kind!, body),
    },
    'DELETE /admin/options/:kind/:name': {
      handle: ({ params }) => deleteOption(db, params.kind!, params.name!),
    },
    'POST /admin/stock/:variantId': {
      handle: ({ params, body }) => setStock(db, params.variantId!, body),
    },
    'GET /admin/stock-log': { handle: () => stockLog(db) },

    'POST /admin/collections': { status: 201, handle: ({ body }) => createCollection(db, body) },
    'PUT /admin/collections/:slug': {
      handle: ({ params, body }) => updateCollection(db, params.slug!, body),
    },
    'DELETE /admin/collections/:slug': {
      handle: ({ params }) => deleteCollection(db, params.slug!),
    },

    'GET /admin/bundles': { handle: () => allBundles(db) },
    'POST /admin/bundles': { status: 201, handle: ({ body }) => createBundle(db, body) },
    'PUT /admin/bundles/:slug': {
      handle: ({ params, body }) => updateBundle(db, params.slug!, body),
    },
    'PATCH /admin/bundles/:slug': {
      handle: ({ params, body }) => patchBundle(db, params.slug!, body),
    },
    'DELETE /admin/bundles/:slug': { handle: ({ params }) => deleteBundle(db, params.slug!) },

    'GET /admin/discounts': { handle: () => discountsWithUses(db) },
    'POST /admin/discounts': { status: 201, handle: ({ body }) => createDiscount(db, body) },
    'PATCH /admin/discounts/:code': {
      handle: ({ params, body }) => patchDiscount(db, params.code!, body),
    },
    'DELETE /admin/discounts/:code': { handle: ({ params }) => deleteDiscount(db, params.code!) },

    'PUT /admin/settings': { handle: ({ body }) => saveSettings(db, body) },
    'GET /admin/whatsapp': { handle: () => bridged().status() },
    'POST /admin/whatsapp': { handle: () => bridged().connect() },
    'DELETE /admin/whatsapp': { handle: () => bridged().disconnect() },
    'GET /admin/whatsapp/owner': { handle: () => ownerPhone(db) },
    'PUT /admin/whatsapp/owner': { handle: ({ body }) => saveOwnerPhone(db, body) },
    'GET /admin/signature': { handle: () => getSignature(db) },
    'PUT /admin/signature': {
      bodyLimit: PHOTO_BODY_LIMIT,
      handle: ({ body }) => saveSignature(db, body),
    },
    'DELETE /admin/signature': { handle: () => deleteSignature(db) },

    'GET /admin/orders': {
      handle: ({ query }) => {
        const { status, q, from } = orderFilterSchema.parse(Object.fromEntries(query));
        return filterOrders(allOrders(db), { status, query: q, from });
      },
    },
    'GET /admin/orders/:id': { handle: ({ params }) => orderById(db, params.id!) },
    'PATCH /admin/orders/:id': {
      handle: ({ params, body }) => changeOrder(db, { payments, courier }, params.id!, body),
    },
    'POST /admin/orders/:id/payment': {
      handle: async ({ params, body }) => {
        const order = decidePayment(db, params.id!, body);
        await bookPaid(db, courier, order.id);
        return orderById(db, order.id);
      },
    },
    'POST /admin/orders/:id/parcel': {
      handle: ({ params, body }) => bookParcel(db, courier, params.id!, body),
    },
    'POST /admin/orders/:id/pickup': {
      handle: ({ params }) => askPickup(db, courier, params.id!),
    },
    'GET /admin/orders/:id/label': { handle: ({ params }) => parcelLabel(db, courier, params.id!) },

    'GET /admin/customers': { handle: () => allCustomers(db) },
    // The email is in the body, not the address: addresses end up in logs.
    'PUT /admin/customers/note': { handle: ({ body }) => saveCustomerNote(db, body) },
    'POST /admin/customers/forget': { handle: ({ body }) => forgetCustomer(db, body) },

    'GET /admin/reviews': { handle: () => allReviews(db) },
    'PATCH /admin/reviews/:id': {
      handle: ({ params, body }) => patchReview(db, params.id!, body),
    },
    'DELETE /admin/reviews/:id': { handle: ({ params }) => deleteReview(db, params.id!) },

    'GET /admin/custom-requests': { handle: () => allCustomRequests(db) },
    'PATCH /admin/custom-requests/:id': {
      handle: ({ params, body }) => decideCustomRequest(db, params.id!, body),
    },
    'GET /admin/custom-requests/:id': { handle: ({ params }) => readCustomRequest(db, params.id!) },
    'POST /admin/custom-requests/:id/messages': {
      status: 201,
      bodyLimit: PHOTO_BODY_LIMIT,
      handle: ({ params, body }) => writeAsTeam(db, params.id!, body),
    },
    'POST /admin/custom-requests/:id/read': {
      handle: ({ params, body }) => markReadByTeam(db, params.id!, body),
    },
    // The list, or with an `id` that request.
    'POST /admin/custom-requests/wait': {
      handle: (context) => {
        const id = waitingForSchema.parse(context.body).id;
        return id === undefined
          ? teamWaits(context, ANY, () => customRequestList(db))
          : teamWaits(context, id, () => newsForTeam(db, id));
      },
    },
    'GET /admin/custom-requests/:id/photos/:message': {
      handle: ({ params }) => photoOf(db, params.id!, Number(params.message)),
    },

    'GET /admin/messages': { handle: () => allMessages(db) },
    'PATCH /admin/messages/:id': {
      handle: ({ params, body }) => patchMessage(db, params.id!, body),
    },

    'GET /admin/newsletter': { handle: () => allSubscribers(db) },
    // The email is in the body here too.
    'POST /admin/newsletter/remove': { handle: ({ body }) => removeSubscriber(db, body) },
    'GET /admin/letters': { handle: () => allLetters(db) },
    'POST /admin/letters': { status: 201, handle: ({ body }) => createLetter(db, body) },
    'PUT /admin/letters/:id': { handle: ({ params, body }) => updateLetter(db, params.id!, body) },
    'DELETE /admin/letters/:id': { handle: ({ params }) => deleteLetter(db, params.id!) },
    'POST /admin/letters/:id/send': {
      handle: ({ params }) => sendLetter(db, params.id!, Boolean(config.smtpUrl)),
    },
    'POST /admin/letters/:id/stop': { handle: ({ params }) => stopLetter(db, params.id!) },
  };

  return { ...shop, ...account, ...admin };
}

export function createApp(options: AppOptions) {
  const { db, config, onWrite, log, stopping } = options;
  return createHttpServer({
    config,
    routes: routesFor(options),
    userFor: (cookie) => userFor(db, cookie, config.secureCookies),
    onWrite,
    log,
    stopping,
  });
}
