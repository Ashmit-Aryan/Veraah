/** What shoppers send in: messages, returns, sign-ups for news and stock alerts. */
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { storeConfig } from '@/data/store-config';
import { RETURN_REASON_LABELS } from '@/lib/account';
import {
  contactInputSchema,
  notifyMeInputSchema,
  returnRequestInputSchema,
  type ContactInput,
  type ReturnRequestInput,
  type Settings,
} from '@/lib/schemas';
import { addStockAlert } from './catalogue.ts';
import { all, one, run, tx, type Db } from './db.ts';
import { isLinked, queueEmail, type Line } from './email.ts';
import { HttpError } from './http.ts';
import { trackOrder } from './orders.ts';
import { getSettings, ownerPhone } from './settings.ts';

/** "RET-K3F9A2C": short enough to read out on the phone. */
export const reference = (prefix: string) =>
  `${prefix}-${randomInt(36 ** 6, 36 ** 7)
    .toString(36)
    .toUpperCase()}`;

/** Tells the team, at the shop's own support address and on the owner's own number. */
export const tellTeam = (db: Db, subject: string, lines: Line[]) =>
  queueEmail(
    db,
    getSettings(db).contact.supportEmail,
    subject,
    lines,
    ownerPhone(db).phone || undefined,
  );

function saveMessage(db: Db, kind: 'contact' | 'return', id: string, data: object): void {
  run(
    db,
    'INSERT INTO messages (id, kind, created_at, data) VALUES (?, ?, ?, ?)',
    id,
    kind,
    new Date().toISOString(),
    JSON.stringify(data),
  );
}

export function submitContact(db: Db, input: unknown) {
  const message = contactInputSchema.parse(input);
  tx(db, () => {
    saveMessage(db, 'contact', reference('MSG'), message);
    tellTeam(db, `Message from ${message.name}`, [
      message.message,
      `Reply to ${message.email}${message.orderNumber ? `, about order ${message.orderNumber}` : ''}.`,
    ]);
  });
  return {
    message: `Thank you, ${message.name.split(' ')[0]}. We will reply to ${message.email} ${storeConfig.brand.replyTime}.`,
  };
}

const HOUR = 3_600_000;

/** Why the shop can't help with this problem now, or null. */
function tooEarlyOrLate(
  { id, status, createdAt, timeline, etaLabel }: ReturnType<typeof trackOrder>,
  reason: ReturnRequestInput['reason'],
  { cancelWindowHours, damagedReportWindowHours }: Settings['returns'],
  now: Date,
): string | null {
  const passed = (since: string, hours: number) => now.getTime() - Date.parse(since) > hours * HOUR;
  if (status === 'cancelled' || status === 'refunded') return `Order ${id} was already ${status}.`;
  const sent = status === 'shipped' || status === 'delivered';
  if (reason === 'cancel') {
    if (sent) return `Order ${id} has already been sent, so it can’t be cancelled.`;
    return passed(createdAt, cancelWindowHours)
      ? `An order can be cancelled within ${cancelWindowHours} hours. We are already making ${id}.`
      : null;
  }
  // "Shipped" is enough: the parcel may have arrived before the team marked it delivered.
  if (!sent) return `We haven’t sent order ${id} yet. It should arrive ${etaLabel}.`;
  const arrived = timeline.find((step) => step.step === 'delivered')?.timestamp;
  return reason !== 'not-arrived' && arrived && passed(arrived, damagedReportWindowHours)
    ? `Please report a damaged or wrong parcel within ${damagedReportWindowHours} hours of delivery.`
    : null;
}

export function submitReturn(db: Db, input: unknown, now = new Date()) {
  const request = returnRequestInputSchema.parse(input);
  return tx(db, () => {
    const order = trackOrder(db, request); // the number and the email must belong together
    const { returns, contact } = getSettings(db);
    const problem = tooEarlyOrLate(order, request.reason, returns, now);
    if (problem) throw new HttpError(409, problem);
    const id = reference('RET');
    saveMessage(db, 'return', id, { ...request, orderNumber: order.id });
    tellTeam(db, `${RETURN_REASON_LABELS[request.reason]}: ${id} for order ${order.id}`, [
      request.item,
      request.notes ?? '',
      `Reply to ${request.email}.`,
    ]);
    return {
      reference: id,
      message:
        request.reason === 'damaged' || request.reason === 'wrong-item'
          ? `Now send your opening video and photos to ${contact.supportEmail}, with the reference ${id}. We will answer you there.`
          : `We will check order ${order.id} and write to ${request.email}.`,
    };
  });
}

export function notifyMe(db: Db, input: unknown) {
  const { variantId, email, phone } = notifyMeInputSchema.parse(input);
  addStockAlert(db, variantId, email, phone);
  const also = phone && isLinked(db) ? ` and message ${phone}` : '';
  return { message: `We’ll email ${email}${also} as soon as this set is back in stock.` };
}

/* The team's side ---------------------------------------------------------------------------- */

interface MessageRow {
  id: string;
  kind: 'contact' | 'return';
  created_at: string;
  status: 'open' | 'done';
  data: string;
}

const toMessage = ({ created_at, data, ...row }: MessageRow) => ({
  ...(JSON.parse(data) as ContactInput | ReturnRequestInput),
  ...row,
  createdAt: created_at,
});

export const allMessages = (db: Db) =>
  all<MessageRow>(db, 'SELECT * FROM messages ORDER BY created_at DESC, rowid DESC').map(toMessage);

export function patchMessage(db: Db, id: string, input: unknown) {
  const { status } = z.object({ status: z.enum(['open', 'done']) }).parse(input);
  const row = one<MessageRow>(
    db,
    'UPDATE messages SET status = ? WHERE id = ? RETURNING *',
    status,
    id,
  );
  if (!row) throw new HttpError(404, 'No such message.');
  return toMessage(row);
}
