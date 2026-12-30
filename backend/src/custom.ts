/**
 * Custom orders, from the first idea to the parcel. The customer has a private page, opened with the
 * token in its link: whoever has the link sees everything on it. Emails only say that there is news
 * and link to that page, so nothing a stranger types is ever emailed.
 */
import { z } from 'zod';
import { storeConfig } from '@/data/store-config';
import { declineSchema, quoteSchema } from '@/lib/admin';
import { formatINR } from '@/lib/format';
import { calculateTotals, deliveryWindowLabel, type ShippingSettings } from '@/lib/pricing';
import {
  customMessageInputSchema,
  customOrderInputSchema,
  type AccountCustomOrder,
  type CartItem,
  type CustomMessage,
  type CustomOrder,
  type CustomOrderInput,
  type CustomOrderPage,
  type Order,
} from '@/lib/schemas';
import { all, one, run, tx, type Db } from './db.ts';
import { deliveryTo, type Courier } from './delivery.ts';
import { ANSWER_ON_PAGE, isLinked, queueEmail } from './email.ts';
import { reference, tellTeam } from './forms.ts';
import { HttpError, type User } from './http.ts';
import { withVersion } from './live.ts';
import {
  collectPayment,
  customPage,
  mustDeliver,
  newToken,
  payingSchema,
  providerFor,
  saveNewOrder,
  sentWith,
} from './orders.ts';
import type { Payments } from './payments.ts';
import { dataUrl, webpIn } from './photos.ts';
import { getSettings } from './settings.ts';

/** The page makes each photo a JPG of a few hundred KB. */
export const CUSTOMER_PHOTO_LIMIT = 1_500_000;
/** What one request can hold from its customer, so nobody fills the disk through one link. */
const MAX_PHOTOS = 10;
const MAX_MESSAGES = 200;

/** What a side has of the other one's messages, and so whether the next one sends an email. */
const READ = 0;
const UNREAD = 1;
/** Seen as they came in, on a page that was open. The email for this turn was sent already. */
const SEEN_LIVE = 2;

interface CustomRow {
  id: string;
  token: string;
  created_at: string;
  status: CustomOrder['status'];
  quote: number | null;
  making_days: number | null;
  /** See `write`. */
  unread_team: number;
  unread_customer: number;
  /** Who was signed in when it was sent. */
  user_id: number | null;
  data: string;
}

/** What the customer sent. The budget of an old request is in words. */
const inputOf = (row: CustomRow) =>
  JSON.parse(row.data) as Omit<CustomOrderInput, 'budget'> & Pick<CustomOrder, 'budget'>;

function rowById(db: Db, id: string): CustomRow {
  const row = one<CustomRow>(db, 'SELECT * FROM custom_requests WHERE id = ?', id);
  if (!row) throw new HttpError(404, 'No such request.');
  return row;
}

const tokenSchema = z.object({ token: z.string() });

function rowByToken(db: Db, input: unknown): CustomRow {
  const { token } = tokenSchema.parse(input);
  const row = one<CustomRow>(db, 'SELECT * FROM custom_requests WHERE token = ?', token);
  if (!row) {
    throw new HttpError(
      404,
      'We couldn’t find this custom order. Open the whole link from our email, or write to us.',
    );
  }
  return row;
}

/** The order it became. One that was cancelled before it was paid doesn't count: it can be paid again. */
function orderOf(db: Db, id: string): Order | undefined {
  const row = one<{ data: string }>(
    db,
    `SELECT data FROM orders WHERE custom_request = ?
       AND NOT (data ->> 'status' = 'cancelled' AND data ->> 'paymentStatus' = 'pending')
     ORDER BY number DESC LIMIT 1`,
    id,
  );
  return row && (JSON.parse(row.data) as Order);
}

function viewOf(db: Db, row: CustomRow): CustomOrder {
  const order = orderOf(db, row.id);
  return {
    ...inputOf(row),
    id: row.id,
    createdAt: row.created_at,
    status: row.status,
    quote: row.quote ?? undefined,
    makingDays: row.making_days ?? undefined,
    order: order && {
      id: order.id,
      status: order.status,
      paymentStatus: order.paymentStatus,
      total: order.total,
      etaLabel: order.etaLabel,
      tracking: sentWith(order),
      billToken: order.billToken,
      utr: order.utr,
    },
  };
}

const messagesOf = (db: Db, id: string): CustomMessage[] =>
  all<{
    id: number;
    sender: CustomMessage['sender'];
    created_at: string;
    text: string;
    photo: number;
    client_id: string | null;
  }>(
    db,
    `SELECT id, sender, created_at, text, jpeg IS NOT NULL AS photo, client_id
     FROM custom_messages WHERE request_id = ? ORDER BY id`,
    id,
  ).map(({ created_at, photo, client_id, ...message }) => ({
    ...message,
    createdAt: created_at,
    hasPhoto: photo === 1,
    clientId: client_id ?? undefined,
  }));

/** The set as a line of an order, and what it costs with delivery. */
function priced(row: CustomRow, shipping: ShippingSettings) {
  const item: CartItem = {
    key: `custom:${row.id}`,
    kind: 'custom',
    name: 'Custom nail set',
    optionsLabel: row.id,
    image: '/illustrations/wax-seal-rose.svg',
    unitPrice: row.quote!,
    qty: 1,
  };
  return {
    items: [item],
    totals: calculateTotals({ items: [item], rules: { discounts: [], shipping } }),
  };
}

function pageOf(db: Db, row: CustomRow): CustomOrderPage {
  const totals = row.status === 'quoted' ? priced(row, getSettings(db).shipping).totals : undefined;
  return withVersion({
    ...viewOf(db, row),
    shipping: totals?.shipping,
    total: totals?.total,
    messages: messagesOf(db, row.id),
  });
}

/** By email, and by WhatsApp while the shop has it. A request from before may have no number. */
const tellCustomer = (db: Db, row: CustomRow, subject: string, line: string) => {
  const { email, whatsapp } = inputOf(row);
  queueEmail(db, email, subject, [line, { link: customPage(row.token) }, ANSWER_ON_PAGE], whatsapp);
};

const emailTeam = (db: Db, id: string, line: string) =>
  tellTeam(db, `Custom order ${id}`, [line, { link: `/admin/custom-orders/?request=${id}` }]);

/* The conversation --------------------------------------------------------------------------- */

interface NewMessage {
  text: string;
  jpeg?: Uint8Array;
  clientId?: string;
}

/**
 * Saves a message. The other side is told only when it had opened the page or answered since the
 * last one: one per turn, so a stranger can't use up the emails that orders need.
 */
function write(
  db: Db,
  row: CustomRow,
  sender: CustomMessage['sender'],
  { text, jpeg, clientId }: NewMessage,
): void {
  run(
    db,
    `INSERT INTO custom_messages (request_id, sender, created_at, text, jpeg, client_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    row.id,
    sender,
    new Date().toISOString(),
    text,
    jpeg ?? null,
    clientId ?? null,
  );
  if (sender === 'customer') {
    if (row.unread_team === READ)
      emailTeam(db, row.id, 'The customer wrote to you. Read it and answer here:');
    // Who answers has read the page.
    run(
      db,
      'UPDATE custom_requests SET unread_team = ?, unread_customer = ? WHERE id = ?',
      UNREAD,
      READ,
      row.id,
    );
  } else {
    if (row.unread_customer === READ) {
      tellCustomer(
        db,
        row,
        `A message about your custom order ${row.id}`,
        'We wrote to you about your custom set. Read it and answer on your private page:',
      );
    }
    run(db, 'UPDATE custom_requests SET unread_customer = ? WHERE id = ?', UNREAD, row.id);
  }
}

async function messageIn(input: unknown): Promise<NewMessage> {
  const { jpeg, ...message } = customMessageInputSchema.parse(input);
  return { ...message, jpeg: jpeg === undefined ? undefined : await webpIn({ jpeg }) };
}

/** The page sent it again because it never heard that the first try had arrived. */
const isRepeated = (
  db: Db,
  id: string,
  sender: CustomMessage['sender'],
  { clientId }: NewMessage,
) =>
  clientId !== undefined &&
  one(
    db,
    'SELECT 1 FROM custom_messages WHERE request_id = ? AND sender = ? AND client_id = ?',
    id,
    sender,
    clientId,
  ) !== undefined;

const readSchema = z.object({ last: z.number().int().nonnegative() });

/** The page is open and shows the messages up to `last`. One that came after it stays unread. */
function markRead(db: Db, id: string, reader: CustomMessage['sender'], input: unknown) {
  const { last } = readSchema.parse(input);
  const column = reader === 'team' ? 'unread_team' : 'unread_customer';
  run(
    db,
    `UPDATE custom_requests SET ${column} = ? WHERE id = ? AND ${column} = ? AND NOT EXISTS
       (SELECT 1 FROM custom_messages WHERE request_id = ? AND sender != ? AND id > ?)`,
    SEEN_LIVE,
    id,
    UNREAD,
    id,
    reader,
    last,
  );
  return { ok: true };
}

/** One photo of the conversation. The request is asked for too, so an id alone opens nothing. */
export function photoOf(db: Db, requestId: string, messageId: number) {
  const row = one<{ jpeg: Uint8Array | null }>(
    db,
    'SELECT jpeg FROM custom_messages WHERE request_id = ? AND id = ?',
    requestId,
    messageId,
  );
  if (!row?.jpeg) throw new HttpError(404, 'Not found.');
  return { photo: dataUrl(row.jpeg) };
}

/* The customer's side ------------------------------------------------------------------------ */

export function submitCustomOrder(db: Db, input: unknown, user: User | null = null) {
  const request = customOrderInputSchema.parse(input);
  const id = reference('CUS');
  const token = newToken();
  tx(db, () => {
    run(
      db,
      `INSERT INTO custom_requests (id, token, created_at, status, unread_team, user_id, data)
       VALUES (?, ?, ?, 'new', 1, ?, ?)`,
      id,
      token,
      new Date().toISOString(),
      user?.id ?? null,
      JSON.stringify(request),
    );
    emailTeam(db, id, 'Someone asks for a custom set. Read it and answer here:');
    tellCustomer(
      db,
      rowById(db, id),
      `We have your custom order request ${id}`,
      `Thank you. We answer on your private page ${storeConfig.brand.replyTime}, and tell you when there is news. You can write to us and add photos there. The link is private, so don’t share it:`,
    );
  });
  return {
    reference: id,
    token,
    message: `We answer on your private page ${storeConfig.brand.replyTime}. When there is news, we send an email to ${request.email}${isLinked(db) ? ` and a WhatsApp message to ${request.whatsapp}` : ''}.`,
  };
}

/**
 * The requests in an account: those sent while signed in, with the token that opens their page, and
 * those with its email address. Nobody confirmed that address, so of these it only says how far they are.
 */
export const customOrdersOf = (db: Db, user: User): AccountCustomOrder[] =>
  all<CustomRow>(
    db,
    `SELECT * FROM custom_requests WHERE user_id = ? OR lower(json_extract(data, '$.email')) = ?
     ORDER BY created_at DESC, rowid DESC`,
    user.id,
    user.email,
  ).map((row) => {
    const order = orderOf(db, row.id);
    const mine = row.user_id === user.id;
    return {
      id: row.id,
      createdAt: row.created_at,
      status: row.status,
      order: order && {
        id: order.id,
        status: order.status,
        paymentStatus: order.paymentStatus,
        utr: mine ? order.utr : undefined,
      },
      token: mine ? row.token : undefined,
    };
  });

export function openCustomOrder(db: Db, input: unknown): CustomOrderPage {
  const row = rowByToken(db, input);
  run(db, 'UPDATE custom_requests SET unread_customer = ? WHERE id = ?', READ, row.id);
  return pageOf(db, row);
}

/** For a page that waits. Reading it this way doesn't mark anything as read. */
export function newsForCustomer(db: Db, input: unknown) {
  const { id } = rowByToken(db, input);
  return { id, read: () => pageOf(db, rowById(db, id)) };
}

export const markReadByCustomer = (db: Db, input: unknown) =>
  markRead(db, rowByToken(db, input).id, 'customer', input);

export function customPhoto(db: Db, input: unknown) {
  const { id } = z.object({ id: z.number().int() }).parse(input);
  return photoOf(db, rowByToken(db, input).id, id);
}

export async function writeAsCustomer(db: Db, input: unknown): Promise<CustomOrderPage> {
  rowByToken(db, input); // before the work of converting a photo
  const message = await messageIn(input);
  return tx(db, () => {
    const row = rowByToken(db, input);
    if (isRepeated(db, row.id, 'customer', message)) return pageOf(db, row);
    const sent = one<{ messages: number; photos: number }>(
      db,
      `SELECT count(*) AS messages, count(jpeg) AS photos
       FROM custom_messages WHERE request_id = ? AND sender = 'customer'`,
      row.id,
    )!;
    if (message.jpeg && sent.photos >= MAX_PHOTOS) {
      throw new HttpError(
        409,
        `You can send up to ${MAX_PHOTOS} photos. Tell us in words instead.`,
      );
    }
    if (sent.messages >= MAX_MESSAGES) {
      throw new HttpError(409, 'This page is full. Please write to us from the contact page.');
    }
    write(db, row, 'customer', message);
    return pageOf(db, row);
  });
}

/**
 * Turns an accepted request into an order, paid or (by hand) to be paid on the order's own page. The price is the team's, never the browser's, and one
 * request is paid once: a second try after it worked just shows the page again.
 */
export async function payCustomOrder(
  db: Db,
  payments: Payments | null,
  input: unknown,
  { user, courier = null }: { user: User | null; courier?: Courier | null },
  now = new Date(),
): Promise<CustomOrderPage> {
  const paying = payingSchema.parse(input);
  const provider = providerFor(payments, paying);
  const { id } = rowByToken(db, input);
  const { shipping } = getSettings(db);
  const delivery = await deliveryTo(paying.shippingAddress.pin, shipping, courier);

  const order = tx(db, () => {
    const row = rowById(db, id);
    const earlier = orderOf(db, id);
    if (earlier?.paymentStatus === 'pending' && !('upi' in provider)) {
      throw new HttpError(
        409,
        `We are still checking your payment for order ${earlier.id}. Please don’t pay again.`,
        { code: 'in-progress' },
      );
    }
    if (earlier) return null;
    if (row.status !== 'quoted') {
      throw new HttpError(409, 'This set can’t be paid for now.', { code: 'unavailable' });
    }
    const { items, totals } = priced(row, shipping);
    if (paying.expectedTotal !== totals.total) {
      throw new HttpError(
        409,
        `Your total is now ${formatINR(totals.total)}. Please check it before you pay.`,
        { code: 'total-changed' },
      );
    }
    mustDeliver(delivery);
    const days = row.making_days ?? shipping.dispatchDays.max;
    return saveNewOrder(
      db,
      {
        email: inputOf(row).email,
        paying,
        items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping,
        total: totals.total,
        etaLabel: deliveryWindowLabel(now, { ...shipping, dispatchDays: { min: days, max: days } }),
      },
      { holdsStock: false, userId: user?.id, customRequest: id },
      now,
    );
  });
  if (order) {
    const { status, paymentStatus } = await collectPayment(db, provider, order, paying);
    if (paymentStatus === 'paid') {
      emailTeam(
        db,
        id,
        status === 'new'
          ? `It is paid: order ${order.id}. You can start making it.`
          : `Order ${order.id} was paid after you cancelled it. Don’t make it: refund it in Admin → Orders.`,
      );
    }
  }
  return pageOf(db, rowById(db, id));
}

/* The team's side ---------------------------------------------------------------------------- */

/** Without the token: only the customer's own emails hold the link. */
const teamView = (db: Db, row: CustomRow) => ({
  ...viewOf(db, row),
  unread: row.unread_team === UNREAD,
});

/** The one with the newest message first. */
export const allCustomRequests = (db: Db) =>
  all<CustomRow>(
    db,
    `SELECT * FROM custom_requests AS r ORDER BY coalesce(
       (SELECT max(created_at) FROM custom_messages WHERE request_id = r.id), created_at) DESC, rowid DESC`,
  ).map((row) => teamView(db, row));

export const customRequestList = (db: Db) => withVersion({ requests: allCustomRequests(db) });

/** For a page that waits. Reading it this way doesn't mark anything as read. */
export function newsForTeam(db: Db, id: string) {
  const { unread, ...request } = teamView(db, rowById(db, id));
  // Not part of the version: the page that marks it as read has nothing new to show for it.
  return { ...withVersion({ ...request, messages: messagesOf(db, id) }), unread };
}

/** Opening it marks it as read. */
export function readCustomRequest(db: Db, id: string) {
  run(db, 'UPDATE custom_requests SET unread_team = ? WHERE id = ?', READ, id);
  return newsForTeam(db, id);
}

export function markReadByTeam(db: Db, id: string, input: unknown) {
  rowById(db, id);
  return markRead(db, id, 'team', input);
}

export async function writeAsTeam(db: Db, id: string, input: unknown) {
  const message = await messageIn(input);
  tx(db, () => {
    const row = rowById(db, id);
    if (!isRepeated(db, id, 'team', message)) write(db, row, 'team', message);
  });
  return readCustomRequest(db, id);
}

/** Accepts it with a price, or declines it. Either can still change until it is ordered. */
export function decideCustomRequest(db: Db, id: string, input: unknown) {
  const patch =
    typeof input === 'object' && input !== null && 'quote' in input
      ? quoteSchema.parse(input)
      : declineSchema.extend({ status: z.literal('declined') }).parse(input);
  tx(db, () => {
    const row = rowById(db, id);
    const order = orderOf(db, id);
    if (order) throw new HttpError(409, `This set is already ordered, as ${order.id}.`);
    if ('quote' in patch) {
      run(
        db,
        "UPDATE custom_requests SET status = 'quoted', quote = ?, making_days = ? WHERE id = ?",
        patch.quote,
        patch.makingDays,
        id,
      );
      tellCustomer(
        db,
        row,
        `Your custom order ${id} is accepted`,
        'We can make your set. See the price and pay on your private page. We start making it once you have paid:',
      );
    } else {
      run(db, "UPDATE custom_requests SET status = 'declined' WHERE id = ?", id);
      tellCustomer(
        db,
        row,
        `News about your custom order ${id}`,
        'We are sorry, we can’t make this set. Read why, and write back if you like, on your private page:',
      );
    }
    // The email above already tells the customer, so the note doesn't send another.
    write(db, { ...row, unread_customer: UNREAD }, 'team', { text: patch.message });
  });
  return readCustomRequest(db, id);
}
