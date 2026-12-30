/**
 * Quotes and orders. The server decides every amount: prices, codes and fees come from the database,
 * and what the browser sends is only compared with them, never charged.
 */
import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { findOrder } from '@/lib/account';
import { customersFrom, statusError, timelineFor } from '@/lib/admin';
import { formatDate, formatINR, formatTime, toIsoDate } from '@/lib/format';
import { giftCardLine } from '@/lib/gift-card';
import {
  calculateTotals,
  deliveryWindowLabel,
  itemsInOrder,
  MAX_ITEMS_PER_ORDER,
  type DeliveryEstimate,
} from '@/lib/pricing';
import { getVariantAddData } from '@/lib/product-card';
import { needsNailSizes } from '@/lib/product-options';
import { samePerson, type Person } from '@/lib/same-person';
import {
  cartItemSchema,
  checkoutInputSchema,
  orderSchema,
  orderStatusSchema,
  payingInputSchema,
  trackOrderInputSchema,
  type AccountOrder,
  type CartItem,
  type CheckoutInput,
  type Order,
  type PaymentMethod,
} from '@/lib/schemas';
import {
  allDiscounts,
  returnStock,
  shopBundlesWithParts,
  shopProducts,
  takeStock,
} from './catalogue.ts';
import { all, one, run, tx, type Db } from './db.ts';
import { deliveryTo, type Courier } from './delivery.ts';
import { ANSWER_BY_EMAIL, ANSWER_ON_PAGE, queueEmail, type Line } from './email.ts';
import { fieldError, HttpError, type User } from './http.ts';
import { giftCardsOpen, isRefundedByHand, methodsOf, type Payments } from './payments.ts';
import { getSignature } from './photos.ts';
import { getSettings } from './settings.ts';

const FIRST_ORDER_NUMBER = 1001;
/** For a private link. */
export const newToken = () => randomBytes(16).toString('hex');

/* Pricing a bag ------------------------------------------------------------------------------ */

const labelOf = (item: CartItem) => [item.name, item.optionsLabel].filter(Boolean).join(' · ');
const gone = (item: CartItem) =>
  new HttpError(409, `${labelOf(item)} is no longer available.`, {
    code: 'unavailable',
    key: item.key,
  });

/** The bag again, built from the catalogue. Only the choice and the quantity are the shopper's. */
function priceItems(db: Db, items: CartItem[], now: Date): CartItem[] {
  const products = shopProducts(db);
  const bundles = shopBundlesWithParts(db);
  return items.map((item) => {
    if (item.kind === 'gift-card') {
      const card = item.giftCard!; // the bag's schema requires it
      if (item.qty !== 1) throw new HttpError(409, 'Add one gift card per person.');
      if (card.deliveryDate < toIsoDate(now)) {
        throw new HttpError(409, `The delivery date of ${labelOf(item)} has passed.`, {
          code: 'unavailable',
          key: item.key,
        });
      }
      return { ...giftCardLine(card, ''), key: item.key };
    }
    if (item.kind === 'bundle') {
      const found = bundles.find((b) => `bundle:${b.bundle.slug}` === item.key);
      if (!found) throw gone(item);
      const { bundle, parts } = found;
      return {
        key: item.key,
        kind: 'bundle',
        name: bundle.name,
        image: bundle.image.src,
        optionsLabel: `${parts.length} items`,
        unitPrice: bundle.price,
        compareAtPrice: bundle.compareAtPrice,
        qty: item.qty,
        stock: Math.min(...parts.map((p) => Math.floor(p.variant.stock / p.qty))),
        bundleItems: parts.flatMap((p) => Array<string>(p.qty).fill(p.variant.id)),
      };
    }
    const product = products.find((p) => p.variants.some((v) => v.id === item.variantId));
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (!product || !variant) throw gone(item);
    if (needsNailSizes(product, variant) && !item.nailSizes) {
      throw new HttpError(409, `Choose a size for each finger of ${product.name}.`, {
        code: 'unavailable',
        key: item.key,
      });
    }
    return {
      ...getVariantAddData(product, variant, item.nailSizes),
      key: item.key,
      kind: 'variant',
      qty: item.qty,
    };
  });
}

const bagSchema = z
  .array(cartItemSchema)
  .min(1, 'Your bag is empty')
  .max(50)
  .refine(
    (items) => itemsInOrder(items) <= MAX_ITEMS_PER_ORDER,
    `One order can hold up to ${MAX_ITEMS_PER_ORDER} items. Write to us if you need more`,
  );

const quoteInputSchema = z.object({
  items: bagSchema,
  promoCode: z.string().max(40).nullish(),
});
type QuoteInput = z.infer<typeof quoteInputSchema>;

function price(db: Db, input: QuoteInput, now: Date, who: Person) {
  const items = priceItems(db, input.items, now);
  const changes = items.flatMap((item, i) => {
    const from = input.items[i]!.unitPrice;
    return item.unitPrice === from ? [] : [{ label: labelOf(item), from, to: item.unitPrice }];
  });
  const totals = calculateTotals({
    promoCode: input.promoCode,
    ...(input.promoCode ? historyOf(db, who) : {}),
    items,
    rules: { discounts: allDiscounts(db), shipping: getSettings(db).shipping },
  });
  return { items, changes, totals };
}

/** Cancelled and refunded orders give a code back. Unpaid ones hold it, so two tabs can't both use it. */
const COUNTS = "json_extract(data, '$.status') NOT IN ('cancelled', 'refunded')";

/**
 * What this person ordered before, as far as codes ask.
 * shortcut: it reads every order, which is quick for the thousands a small shop has.
 */
function historyOf(db: Db, who: Person): { orderedBefore: boolean; usedCodes: string[] } {
  const theirs = all<{
    userId: number | null;
    email: string;
    phone: string;
    street: string;
    pin: string;
    code: string | null;
  }>(
    db,
    `SELECT user_id AS userId, email, json_extract(data, '$.customer.phone') AS phone,
       json_extract(data, '$.shippingAddress.street') AS street,
       json_extract(data, '$.shippingAddress.pin') AS pin,
       json_extract(data, '$.promoCode') AS code
     FROM orders WHERE ${COUNTS}`,
  ).filter(({ userId, email, phone, street, pin }) =>
    samePerson(who, { userId, emails: [email], phone, address: { street, pin } }),
  );
  return {
    orderedBefore: theirs.length > 0,
    usedCodes: theirs.flatMap(({ code }) => code ?? []),
  };
}

/** Every code, with how many orders used it. */
export function discountsWithUses(db: Db) {
  const counts = all<{ code: string; uses: number }>(
    db,
    `SELECT json_extract(data, '$.promoCode') AS code, count(*) AS uses FROM orders
     WHERE ${COUNTS} GROUP BY code`,
  );
  return allDiscounts(db).map((discount) => ({
    ...discount,
    uses: counts.find(({ code }) => code === discount.code)?.uses ?? 0,
  }));
}

/**
 * What a bag costs right now. `changes` lists items whose price differs from the one sent. Whether a
 * code was used before is only said to someone signed in, about themselves: anyone could send another
 * person's email address or phone here.
 */
export const quote = (db: Db, input: unknown, now = new Date(), user: User | null = null) =>
  price(db, quoteInputSchema.parse(input), now, {
    userId: user?.id,
    emails: user ? [user.email] : [],
  });

/* Placing an order --------------------------------------------------------------------------- */

/** What it takes to pay, for a bag and for a custom order. */
export const payingSchema = payingInputSchema.extend({
  paymentDetail: z.string().trim().max(40).optional(),
  /** The total the shopper was shown. If the real one differs, they are asked to look again. */
  expectedTotal: z.number({ error: 'Send the total the shopper was shown' }).int().nonnegative(),
});
type Paying = z.infer<typeof payingSchema>;

const orderInputSchema = checkoutInputSchema.extend({
  ...payingSchema.shape,
  items: bagSchema,
  promoCode: quoteInputSchema.shape.promoCode,
});

const idempotencyKeySchema = z.string().regex(/^[\w-]{16,100}$/, 'Send a longer Idempotency-Key.');

function paymentLabel({ paymentMethod, paymentDetail: detail }: Paying): string {
  switch (paymentMethod) {
    case 'upi':
      return detail ? `UPI (${detail})` : 'UPI';
    case 'card':
      return `Card ending ${detail}`;
    case 'wallet':
      return detail ? `Wallet (${detail})` : 'Wallet';
  }
}

/** The variants one unit of a line takes from stock (a bundle takes each of its parts). */
const unitsOf = (item: CartItem): string[] =>
  item.kind === 'bundle' ? item.bundleItems! : item.variantId ? [item.variantId] : [];

function takeStockFor(db: Db, items: CartItem[]): void {
  for (const item of items) {
    for (const id of unitsOf(item)) {
      if (takeStock(db, id, item.qty)) continue;
      const { stock } = one<{ stock: number }>(db, 'SELECT stock FROM variants WHERE id = ?', id)!;
      const label = item.kind === 'bundle' ? item.name : labelOf(item);
      throw new HttpError(
        409,
        stock === 0 || item.stock === 0
          ? `${label} is sold out.`
          : `Only ${stock} left of ${label}.`,
        { code: 'sold-out', key: item.key },
      );
    }
  }
}

function returnStockOf(db: Db, order: Order): void {
  for (const item of order.items) {
    for (const id of unitsOf(item)) returnStock(db, id, item.qty);
  }
}

export interface OrderRow {
  number: number;
  email: string;
  payment_method: PaymentMethod;
  payment_id: string | null;
  holds_stock: number;
  refunding: number;
  notes: string;
  /** The request it was made from, for a custom set. */
  custom_request: string | null;
  /** The tracking number the shop got by booking the parcel itself. */
  booked_awb: string | null;
  /** What was arranged for the pickup, and what went wrong with the courier: for the team only. */
  pickup: string | null;
  parcel_problem: string | null;
  /** 1 while the courier still has to be told that the booked parcel isn't sent after all. */
  parcel_cancel: number;
  /** Until when an unpaid order is kept, and the last UTR the owner couldn't find (upi.ts). */
  pay_by: string | null;
  refused_utr: string | null;
  data: string;
}

export const numberOf = (orderId: string) => Number(orderId.slice('VRH-'.length));
export const orderIn = (row: Pick<OrderRow, 'data'>) => JSON.parse(row.data) as Order;

export function insertOrder(
  db: Db,
  order: Order,
  extra: {
    paymentMethod: PaymentMethod;
    holdsStock: boolean;
    userId?: number;
    idempotencyKey?: string;
    notes?: string;
    customRequest?: string;
  },
): void {
  run(
    db,
    `INSERT INTO orders (number, email, user_id, created_at, payment_method, holds_stock, idempotency_key, notes, custom_request, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    numberOf(order.id),
    order.customer.email.toLowerCase(),
    extra.userId ?? null,
    order.createdAt,
    extra.paymentMethod,
    Number(extra.holdsStock),
    extra.idempotencyKey ?? null,
    extra.notes ?? '',
    extra.customRequest ?? null,
    JSON.stringify(orderSchema.parse(order)),
  );
}

export const saveOrder = (db: Db, order: Order) =>
  run(
    db,
    'UPDATE orders SET data = ? WHERE number = ?',
    JSON.stringify(orderSchema.parse(order)),
    numberOf(order.id),
  );

/** What the customer is told: a parcel is booked long before it leaves. */
export const sentWith = ({ status, tracking }: Order) =>
  status === 'new' || status === 'packed' ? undefined : tracking;

export const customPage = (token: string) => `/my-custom-order/#${token}`;

/** Where the customer sees how far it is. A custom order has a private page of its own. */
function followPage(db: Db, { id }: Order): { link: string; custom: boolean; whatsapp?: string } {
  const request = one<{ token: string; whatsapp: string | null }>(
    db,
    `SELECT token, data ->> 'whatsapp' AS whatsapp FROM custom_requests
     WHERE id = (SELECT custom_request FROM orders WHERE number = ?)`,
    numberOf(id),
  );
  return request
    ? { link: customPage(request.token), custom: true, whatsapp: request.whatsapp ?? undefined }
    : { link: '/track-order/', custom: false };
}

/** By email, and by WhatsApp while the shop has it: to the number of the custom order, or of the checkout. */
export function tellCustomer(db: Db, order: Order, subject: string, lines: Line[]): void {
  const { custom, whatsapp } = followPage(db, order);
  queueEmail(
    db,
    order.customer.email,
    subject,
    [...lines, custom ? ANSWER_ON_PAGE : ANSWER_BY_EMAIL],
    whatsapp ?? order.customer.phone,
  );
}

/** Nothing the shopper typed: anyone can place an order with someone else's email address. */
function emailConfirmation(db: Db, order: Order): void {
  const nameOf = (item: CartItem) => (item.kind === 'gift-card' ? item.name : labelOf(item));
  const { link, custom } = followPage(db, order);
  tellCustomer(db, order, `Your Veraah order ${order.id}`, [
    `Thank you. We have your order ${order.id}.`,
    order.items
      .map((item) => `${item.qty} × ${nameOf(item)}: ${formatINR(item.unitPrice * item.qty)}`)
      .join('\n'),
    `Total: ${formatINR(order.total)} (${order.paymentLabel.split(' (')[0]})`,
    `Arrives ${order.etaLabel}.`,
    custom
      ? 'Follow it on your private page:'
      : 'Follow it here, with your order number and the email address you ordered with:',
    { link },
    { email: 'Your bill, to print or save. This link is private, so don’t share it:' },
    { email: { link: `/bill/#${order.billToken}` } },
    { whatsapp: 'Your bill is in the email we sent you.' },
  ]);
}

const choicesIn = (items: CartItem[]) =>
  items.map(({ kind, key, variantId, qty, nailSizes }) => ({
    kind,
    key,
    variantId,
    qty,
    nailSizes,
  }));

/** The order an earlier try with the same key made, so a double click or a retry buys once. */
function earlierOrder(
  db: Db,
  key: string | undefined,
  { email, items }: Pick<CheckoutInput, 'email' | 'items'>,
): Order | null {
  if (key === undefined) return null;
  const row = one<OrderRow>(db, 'SELECT * FROM orders WHERE idempotency_key = ?', key);
  if (!row) return null;
  if (row.email !== email.toLowerCase()) {
    throw new HttpError(
      409,
      'You already placed an order from this checkout, with another email address. Check that inbox before you order again.',
      { code: 'already-ordered' },
    );
  }
  const order = orderIn(row);
  // One to be paid by hand isn't being paid right now: its page says how to.
  if (order.paymentStatus === 'pending' && !row.pay_by && !order.utr) {
    throw new HttpError(409, 'Your payment is still going through. Please wait a moment.', {
      code: 'in-progress',
    });
  }
  if (!isDeepStrictEqual(choicesIn(items), choicesIn(order.items))) {
    throw new HttpError(
      409,
      `You already placed order ${order.id} from this checkout, with a different bag. Check your email before you order again.`,
      { code: 'already-ordered', orderId: order.id },
    );
  }
  return order;
}

/** The connected provider, or why this can't be paid for. */
export function providerFor(
  payments: Payments | null,
  { paymentMethod, paymentDetail }: Paying,
): Payments {
  if (paymentMethod === 'card' && !/^\d{4}$/.test(paymentDetail ?? '')) {
    throw fieldError('paymentDetail', 'Card payments need the last four digits only.');
  }
  if (!payments) {
    throw new HttpError(503, 'We aren’t taking orders yet. Please come back soon.', {
      code: 'payment-unavailable',
    });
  }
  if (!methodsOf(payments).includes(paymentMethod)) {
    throw fieldError('paymentMethod', 'We can’t take this way to pay. Please choose another one.');
  }
  return payments;
}

export function mustDeliver(delivery: DeliveryEstimate): void {
  if (delivery.ok && delivery.serviceable) return;
  throw fieldError('shippingAddress.pin', delivery.ok ? delivery.etaLabel : delivery.error, 409);
}

/** Saves an unpaid order with the next number. */
export function saveNewOrder(
  db: Db,
  {
    email,
    paying,
    ...rest
  }: Pick<
    Order,
    'items' | 'subtotal' | 'discount' | 'shipping' | 'total' | 'promoCode' | 'etaLabel'
  > & {
    email: string;
    paying: Paying;
  },
  extra: Omit<Parameters<typeof insertOrder>[2], 'paymentMethod'>,
  now: Date,
): Order {
  const last = one<{ n: number | null }>(db, 'SELECT max(number) AS n FROM orders')!.n ?? 0;
  const number = Math.max(FIRST_ORDER_NUMBER, last + 1);
  const createdAt = now.toISOString();
  const { phone, shippingAddress } = paying;
  const order: Order = {
    id: `VRH-${number}`,
    createdAt,
    status: 'new',
    paymentStatus: 'pending', // only the payment provider or the owner makes it "paid"
    paymentLabel: paymentLabel(paying),
    customer: {
      name: `${shippingAddress.firstName} ${shippingAddress.lastName}`,
      email,
      phone,
      city: shippingAddress.city,
    },
    shippingAddress,
    ...rest,
    timeline: timelineFor('new').map((step) =>
      step.step === 'placed' ? { ...step, timestamp: createdAt } : step,
    ),
    invoiceNumber: `INV-${number}`,
    billToken: newToken(),
  };
  insertOrder(db, order, { ...extra, paymentMethod: paying.paymentMethod });
  return order;
}

/** How long an unpaid order is kept, from now. */
export const payDeadline = (now: Date) => new Date(now.getTime() + 24 * 3_600_000).toISOString();
const payPage = ({ billToken }: Order) => `/pay/#${billToken}`;
/** Opens the page to pay on and nothing else. The bill's token can't be worked out from it. */
const payToken = ({ id, billToken }: Order) =>
  `${numberOf(id)}-${createHash('sha256').update(`pay:${billToken}`).digest('hex').slice(0, 32)}`;
/** The email's link leads on to the bill, with the address. A phone number can be mistyped, so its link doesn't. */
export const payLink = (order: Order): Line[] => [
  { email: { link: payPage(order) }, whatsapp: { link: `/pay/#${payToken(order)}` } },
];

/**
 * By hand, the order waits: upi.ts takes it from here. The email is the way back to its page.
 * shortcut: orders nobody pays for hold tools for a day and use up emails. If someone does that on
 * purpose, ask for the payment before the order is saved, which takes a payment provider.
 */
function askToPay(db: Db, order: Order): Order {
  return tx(db, () => {
    // Which app they use isn't known.
    const next: Order = { ...order, paymentLabel: 'UPI' };
    const until = payDeadline(new Date(order.createdAt));
    saveOrder(db, next);
    run(db, 'UPDATE orders SET pay_by = ? WHERE number = ?', until, numberOf(order.id));
    tellCustomer(db, order, `Pay for your Veraah order ${order.id}`, [
      `Thank you. We keep order ${order.id} for you until ${formatDate(until)}, ${formatTime(until)}.`,
      `Pay ${formatINR(order.total)} by UPI, and then type in the UTR, the 12-digit number of your payment. Both are on this page:`,
      ...payLink(order),
      'If you have already done this, you don’t need to do anything. We check your payment and tell you.',
    ]);
    return next;
  });
}

/** Marks an order as paid, inside a transaction. */
export function recordPayment(
  db: Db,
  row: OrderRow,
  paymentId: string,
  changes: Partial<Order> = {},
): Order {
  const next: Order = { ...orderIn(row), ...changes, paymentStatus: 'paid' };
  saveOrder(db, next);
  run(
    db,
    'UPDATE orders SET payment_id = ?, pay_by = NULL, refused_utr = NULL WHERE number = ?',
    paymentId,
    row.number,
  );
  if (row.custom_request) {
    run(db, "UPDATE custom_requests SET status = 'accepted' WHERE id = ?", row.custom_request);
  }
  if (next.status === 'new') emailConfirmation(db, next);
  return next;
}

/**
 * Charges for a saved order and marks it paid, or removes it when the payment was declined. By hand
 * the order comes back unpaid.
 */
export async function collectPayment(
  db: Db,
  payments: Payments,
  order: Order,
  { paymentMethod, paymentDetail }: Paying,
): Promise<Order> {
  if ('upi' in payments) return askToPay(db, order);
  let paymentId: string | null;
  try {
    paymentId = await payments.charge({
      orderId: order.id,
      amount: order.total,
      method: paymentMethod,
      detail: paymentDetail,
    });
  } catch (error) {
    // The money may have been taken, so the order stays, unpaid and with its stock set aside.
    // shortcut: the team checks these with the provider by hand (as after a crash at this point);
    // a real provider's webhook should settle them.
    console.error(error);
    throw new HttpError(
      502,
      `We couldn’t confirm your payment for order ${order.id}. Please don’t pay again. We’ll check it and email you.`,
      { code: 'payment-unconfirmed', orderId: order.id },
    );
  }

  // Record the payment, or undo the order. It is read again: the team may have cancelled it.
  const paid = tx(db, () => {
    const row = rowById(db, order.id);
    if (paymentId === null) {
      if (row.holds_stock) returnStockOf(db, orderIn(row));
      run(db, 'DELETE FROM orders WHERE number = ?', row.number);
      return null;
    }
    return recordPayment(db, row, paymentId);
  });
  if (!paid) {
    throw new HttpError(402, 'Your card was declined. Please try another card or payment method.', {
      code: 'payment-failed',
    });
  }
  return paid;
}

export async function placeOrder(
  db: Db,
  payments: Payments | null,
  body: unknown,
  {
    user,
    idempotencyKey,
    courier = null,
  }: { user: User | null; idempotencyKey: string | undefined; courier?: Courier | null },
  now = new Date(),
): Promise<Order> {
  const input = orderInputSchema.parse(body);
  const key = idempotencyKeySchema.optional().parse(idempotencyKey);
  const ships = input.items.some((item) => item.kind !== 'gift-card');
  const hasGiftCard = input.items.some((item) => item.kind === 'gift-card');
  const provider = providerFor(payments, input);
  if (hasGiftCard && !giftCardsOpen(provider)) {
    throw new HttpError(409, 'Gift cards aren’t on sale yet. Please take it out of your bag.', {
      code: 'unavailable',
    });
  }

  // Asked before the order is saved: a transaction can't wait for the courier.
  const { shipping } = getSettings(db);
  const delivery = ships ? await deliveryTo(input.shippingAddress.pin, shipping, courier) : null;

  // 1. Price it, take the stock and save the order, all or nothing.
  const { order, repeated } = tx(db, () => {
    const earlier = earlierOrder(db, key, input);
    if (earlier) return { order: earlier, repeated: true };

    const { items, changes, totals } = price(db, input, now, {
      userId: user?.id,
      emails: user ? [input.email, user.email] : [input.email],
      phone: input.phone,
      address: input.shippingAddress,
    });
    if (changes.length > 0) {
      throw new HttpError(
        409,
        'Some prices in your bag have changed. We’ve updated them, so please review your total.',
        { code: 'price-changed', items, changes, totals },
      );
    }
    if (totals.promoError) {
      throw new HttpError(409, totals.promoError, { code: 'promo', totals });
    }
    if (input.expectedTotal !== totals.total) {
      throw new HttpError(
        409,
        `Your total is now ${formatINR(totals.total)}. Please check it before you order.`,
        { code: 'total-changed', items, changes, totals },
      );
    }

    if (delivery) mustDeliver(delivery);
    takeStockFor(db, items);

    const cardDates = items
      .map((item) => item.giftCard?.deliveryDate)
      .filter((d) => d !== undefined);
    const placed = saveNewOrder(
      db,
      {
        email: input.email,
        paying: input,
        items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping,
        total: totals.total,
        promoCode: totals.discountCode ?? undefined,
        etaLabel: ships
          ? deliveryWindowLabel(now, shipping)
          : `by email on ${[...new Set(cardDates)].sort().map(formatDate).join(', ')}`,
      },
      {
        holdsStock: true,
        userId: user?.id,
        idempotencyKey: key,
        notes: input.notes && `From the shopper: ${input.notes}`,
      },
      now,
    );
    return { order: placed, repeated: false };
  });
  if (repeated) return order;

  // 2. Charge for it. The stock is already set aside, so nobody pays for a set that has just gone.
  return collectPayment(db, provider, order, input);
}

/* Reading orders ----------------------------------------------------------------------------- */

/**
 * How far an order is. Order numbers can be guessed, so this leaves out everything about the person:
 * no address, phone or amounts, and no gift card details.
 */
export function trackOrder(db: Db, input: unknown) {
  const { orderNumber, email } = trackOrderInputSchema.parse(input);
  const rows = all<OrderRow>(db, 'SELECT * FROM orders WHERE email = ?', email.toLowerCase());
  const order = findOrder(rows.map(orderIn), orderNumber, email);
  // The same answer for a wrong number and a wrong email, so neither can be guessed.
  if (!order) throw new HttpError(404, 'We couldn’t find that order. Check the number and email.');
  const { id, createdAt, status, etaLabel, timeline, items } = order;
  return {
    id,
    createdAt,
    status,
    etaLabel,
    tracking: sentWith(order),
    timeline,
    items: items.map(({ key, kind, name, optionsLabel, image, qty }) => ({
      key,
      name,
      // A gift card's says who it is for.
      ...(kind !== 'gift-card' && optionsLabel && { optionsLabel }),
      image,
      qty,
    })),
  };
}

/**
 * For whoever has the order's private link: the buyer, also without an account, and the admin.
 * shortcut: it shows who runs the shop today, so a new address also changes older bills.
 */
export function billFor(db: Db, input: unknown) {
  return { order: orderIn(rowByToken(db, input)), ...getSignature(db) };
}

const tokenIn = (input: unknown) => z.object({ token: z.string() }).parse(input).token;
const notFound = () =>
  new HttpError(
    404,
    'We couldn’t find this order. Open the whole link from your order email, or write to us.',
  );

function rowByToken(db: Db, input: unknown): OrderRow {
  const row = one<OrderRow>(
    db,
    "SELECT * FROM orders WHERE json_extract(data, '$.billToken') = ?",
    tokenIn(input),
  );
  if (!row) throw notFound();
  return row;
}

/** The order to pay for, by either link. `showsBill` is false for the one that went by WhatsApp. */
export function rowToPay(db: Db, input: unknown): { row: OrderRow; showsBill: boolean } {
  const token = tokenIn(input);
  const number = /^(\d+)-/.exec(token)?.[1];
  if (number === undefined) return { row: rowByToken(db, input), showsBill: true };
  const row = one<OrderRow>(db, 'SELECT * FROM orders WHERE number = ?', Number(number));
  if (!row || payToken(orderIn(row)) !== token) throw notFound();
  return { row, showsBill: false };
}

/**
 * The orders placed while signed in, and those with this account's email address. Addresses aren't
 * confirmed, so anyone could sign up with someone else's: the second kind leaves out everything about
 * the person, and the links that would show it.
 */
export const ordersOf = (db: Db, user: User): AccountOrder[] =>
  all<OrderRow & { user_id: number | null }>(
    db,
    'SELECT * FROM orders WHERE user_id = ? OR email = ? ORDER BY number DESC',
    user.id,
    user.email,
  ).map((row) => (row.user_id === user.id ? orderIn(row) : withoutPerson(orderIn(row))));

/** Listed one by one, so that something new in an order stays out until someone adds it here. */
const withoutPerson = (order: Order): AccountOrder => ({
  id: order.id,
  createdAt: order.createdAt,
  status: order.status,
  paymentStatus: order.paymentStatus,
  paymentLabel: order.paymentLabel.split(/ \(| ending/)[0]!, // no UPI name or card digits
  items: order.items.map((item) =>
    item.giftCard
      ? {
          ...item,
          optionsLabel: undefined,
          giftCard: {
            amount: item.giftCard.amount,
            deliveryDate: item.giftCard.deliveryDate,
            recipientName: 'Not shown',
            recipientEmail: 'not-shown@example.com',
          },
        }
      : item,
  ),
  subtotal: order.subtotal,
  discount: order.discount,
  shipping: order.shipping,
  total: order.total,
  promoCode: order.promoCode,
  etaLabel: order.etaLabel,
  tracking: order.tracking,
  timeline: order.timeline,
});

export interface AdminOrder extends Order {
  notes: string;
  parcel: { booked: boolean; pickup: string | null; problem: string | null };
}
function adminView(row: OrderRow): AdminOrder {
  const order = orderIn(row);
  const booked = row.booked_awb !== null && row.booked_awb === order.tracking?.awb;
  return {
    ...order,
    notes: row.notes,
    parcel: { booked, pickup: row.pickup, problem: row.parcel_problem },
  };
}

/**
 * shortcut: every order at once, filtered by the callers. 5,000 orders take 0.06 s and 6 MB; with more
 * than that, load them page by page.
 */
export const allOrders = (db: Db): AdminOrder[] =>
  all<OrderRow>(db, 'SELECT * FROM orders ORDER BY created_at DESC, number DESC').map(adminView);

export function orderById(db: Db, id: string): AdminOrder {
  return adminView(rowById(db, id));
}

export function rowById(db: Db, id: string): OrderRow {
  const row = orderSchema.shape.id.safeParse(id).success
    ? one<OrderRow>(db, 'SELECT * FROM orders WHERE number = ?', numberOf(id))
    : undefined;
  if (!row) throw new HttpError(404, 'No such order.');
  return row;
}

/* The admin's changes ------------------------------------------------------------------------ */

const patchSchema = z.object({
  status: orderStatusSchema.optional(),
  courier: z.string().trim().max(60).optional(),
  awb: z.string().trim().max(60).optional(),
  notes: z.string().max(1000).optional(),
});
type Patch = z.infer<typeof patchSchema>;

/** The order after a change, or an error saying why it can't be made. */
function changed(row: OrderRow, patch: Patch, now: Date): Order {
  const order = orderIn(row);
  const to = patch.status ?? order.status;
  const courier = patch.courier ?? order.tracking?.courier ?? '';
  const awb = patch.awb ?? order.tracking?.awb ?? '';
  const paid = order.paymentStatus === 'paid';

  if (row.refunding) throw new HttpError(409, 'A refund for this order is under way.');
  if (to !== order.status) {
    const problem = statusError(order, to, awb);
    if (problem) throw fieldError(problem.field, problem.message);
    // A closed order gave its stock back, so it can't simply be opened again.
    if (order.status === 'refunded' || (order.status === 'cancelled' && to !== 'refunded')) {
      throw fieldError('status', `This order was ${order.status}. Place a new one instead`);
    }
    if (!paid && to !== 'cancelled') {
      throw fieldError('status', 'This order hasn’t been paid for');
    }
  }
  if (awb && !courier) throw fieldError('courier', 'Choose the courier');
  if (to === 'shipped' && !awb) throw fieldError('awb', 'Add the tracking number first');

  const reached = new Map(order.timeline.map((step) => [step.step, step.timestamp]));
  return {
    ...order,
    status: to,
    paymentStatus: to === 'refunded' ? 'refunded' : order.paymentStatus,
    tracking: courier && awb ? { courier, awb } : undefined,
    timeline:
      to === order.status
        ? order.timeline
        : timelineFor(to).map((step) => ({
            ...step,
            timestamp: step.done ? (reached.get(step.step) ?? now.toISOString()) : undefined,
          })),
  };
}

function emailStatus(db: Db, order: Order): void {
  const { id, status, tracking } = order;
  const { link, custom } = followPage(db, order);
  if (status === 'shipped' && tracking) {
    tellCustomer(db, order, `Your Veraah order ${id} is on its way`, [
      `Order ${id} left our atelier with ${tracking.courier}. Tracking number: ${tracking.awb}.`,
      { link },
    ]);
  } else if (status === 'cancelled') {
    const unpaid = order.paymentStatus === 'pending';
    tellCustomer(db, order, `Your Veraah order ${id} was cancelled`, [
      `Order ${id} has been cancelled.`,
      ...(unpaid
        ? [
            `Your payment didn’t reach us. If you did pay, ${custom ? 'write to us on your private page' : 'reply to our email'} with the UTR, the 12-digit number of the payment in your UPI app.`,
          ]
        : []),
      ...(custom
        ? [
            unpaid
              ? 'If you didn’t, you can pay again on your private page:'
              : 'If you didn’t expect this, write to us on your private page:',
            { link },
          ]
        : unpaid
          ? []
          : [{ email: 'If you didn’t expect this, reply to this email.' }]),
    ]);
  } else if (status === 'refunded') {
    tellCustomer(db, order, `Your refund for Veraah order ${id}`, [
      `We have refunded ${formatINR(order.total)} for order ${id}, to the source account, the one you paid from. It arrives in ${getSettings(db).returns.refundTimeline}.`,
    ]);
  }
}

export async function patchOrder(
  db: Db,
  payments: Payments | null,
  id: string,
  input: unknown,
  now = new Date(),
): Promise<AdminOrder> {
  const patch = patchSchema.parse(input);

  // Money first: the order only says "refunded" once the provider has accepted it. The mark stops a
  // second click from refunding twice meanwhile.
  const refund = tx(db, () => {
    const row = rowById(db, id);
    const next = changed(row, patch, now);
    if (next.status !== 'refunded' || orderIn(row).status === 'refunded') return null;
    if (!row.payment_id || isRefundedByHand(row.payment_id)) return null;
    if (!payments || 'upi' in payments) {
      throw new HttpError(503, 'Online payment is off, so refund it with the provider directly.');
    }
    run(db, 'UPDATE orders SET refunding = 1 WHERE number = ?', row.number);
    return { payments, paymentId: row.payment_id, total: next.total };
  });
  try {
    if (refund) await refund.payments.refund(refund.paymentId, refund.total);
  } catch (error) {
    console.error(error);
    throw new HttpError(502, 'The payment service didn’t accept the refund. Try again later.');
  } finally {
    if (refund) run(db, 'UPDATE orders SET refunding = 0 WHERE number = ?', numberOf(id));
  }

  return tx(db, () => {
    const row = rowById(db, id);
    const before = orderIn(row);
    const next = changed(row, patch, now);
    saveOrder(db, next);
    if (patch.notes !== undefined) {
      run(db, 'UPDATE orders SET notes = ? WHERE number = ?', patch.notes, row.number);
    }
    if (next.status !== before.status || next.tracking?.awb !== before.tracking?.awb) {
      run(db, 'UPDATE orders SET parcel_problem = NULL WHERE number = ?', row.number);
    }
    // Booked, but it never left: the order is over, or goes with another courier (parcels.ts).
    const unsent = before.status === 'new' || before.status === 'packed';
    const over = next.status === 'cancelled' || next.status === 'refunded';
    if (row.booked_awb && unsent && (over || next.tracking?.awb !== row.booked_awb)) {
      run(db, 'UPDATE orders SET parcel_cancel = 1 WHERE number = ?', row.number);
    }
    if (next.status !== before.status) {
      // Goods that never left go back on the shelf. Once sent, the team counts what comes back, even
      // if the status is moved back afterwards.
      const sent = next.status === 'shipped' || next.status === 'delivered';
      if (row.holds_stock && (sent || over)) {
        if (over) returnStockOf(db, next);
        run(db, 'UPDATE orders SET holds_stock = 0 WHERE number = ?', row.number);
      }
      emailStatus(db, next);
    }
    return orderById(db, id);
  });
}

/* Customers ---------------------------------------------------------------------------------- */

export function allCustomers(db: Db) {
  const notes = new Map(
    all<{ email: string; note: string }>(db, 'SELECT * FROM customer_notes').map((row) => [
      row.email,
      row.note,
    ]),
  );
  return customersFrom(allOrders(db)).map((c) => ({ ...c, note: notes.get(c.email) ?? '' }));
}

export function saveCustomerNote(db: Db, input: unknown) {
  const { email, note } = z
    .object({
      email: z.email('Enter a valid email address').toLowerCase(),
      note: z.string().trim().max(1000, 'Keep it to 1000 characters'),
    })
    .parse(input);
  if (!one(db, 'SELECT 1 FROM orders WHERE email = ?', email)) {
    throw new HttpError(404, 'No such customer.');
  }
  run(
    db,
    'INSERT INTO customer_notes (email, note) VALUES (?, ?) ON CONFLICT (email) DO UPDATE SET note = excluded.note',
    email,
    note,
  );
  return { email, note };
}
