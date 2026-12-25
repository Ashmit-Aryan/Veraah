/** Deletes messages the shop has kept long enough, and a customer's details when they ask for it. */
import { z } from 'zod';
import { storeConfig } from '@/data/store-config';
import { DELETED_EMAIL } from '@/lib/admin';
import { giftCardLine } from '@/lib/gift-card';
import {
  customOrderInputSchema,
  orderSchema,
  type ContactInput,
  type CustomOrderInput,
  type Order,
} from '@/lib/schemas';
import { all, one, run, tx, type Db } from './db.ts';
import { HttpError } from './http.ts';

/**
 * How many of each were deleted, for good. Orders stay until the customer asks, and so does a custom
 * request the customer accepted: it is a sale, and nothing else records it.
 */
export function deleteOld(db: Db, now = new Date()) {
  const date = new Date(now);
  date.setUTCFullYear(date.getUTCFullYear() - storeConfig.policies.keep.messageYears);
  const oldest = date.toISOString();
  return tx(db, () => ({
    messages: run(db, 'DELETE FROM messages WHERE created_at < ?', oldest),
    'custom requests': run(
      db,
      "DELETE FROM custom_requests WHERE created_at < ? AND status != 'accepted'",
      oldest,
    ),
    emails: run(db, 'DELETE FROM outbox WHERE created_at < ?', oldest),
  }));
}

/** Now and once a day. Returns how to stop. */
export function startDeletingOld(db: Db): () => void {
  const tidy = () => {
    try {
      const counts = Object.entries(deleteOld(db)).filter(([, count]) => count > 0);
      if (counts.length > 0) {
        console.log(
          `Deleted what is too old: ${counts.map(([what, n]) => `${n} ${what}`).join(', ')}.`,
        );
      }
    } catch (error) {
      console.error('Old records were not deleted; trying again tomorrow.', error);
    }
  };
  tidy();
  const timer = setInterval(tidy, 24 * 3_600_000);
  timer.unref();
  return () => clearInterval(timer);
}

/* When a customer asks ----------------------------------------------------------------------- */

const NAME = 'Deleted customer';

/** The order as proof of the sale only: nothing in it says who bought it. */
const withoutPerson = (order: Order): Order => ({
  ...order,
  customer: { name: NAME, email: DELETED_EMAIL, phone: '6000000000', city: 'Deleted' },
  shippingAddress: {
    firstName: 'Deleted',
    lastName: 'customer',
    street: 'Deleted',
    city: 'Deleted',
    state: order.shippingAddress.state,
    pin: '000000',
    phone: '6000000000',
  },
  paymentLabel: order.paymentLabel.split(/ \(| ending/)[0]!, // "UPI (name@bank)", "Card ending 1234"
  tracking: undefined, // the courier's page shows who it went to
  items: order.items.map((item) =>
    item.giftCard
      ? {
          ...giftCardLine(
            {
              ...item.giftCard,
              recipientName: 'Deleted',
              recipientEmail: DELETED_EMAIL,
              note: undefined,
            },
            '',
          ),
          key: item.key,
        }
      : item,
  ),
});

const isOpen = ({ status, paymentStatus }: Order) =>
  !['delivered', 'cancelled', 'refunded'].includes(status) ||
  (status === 'cancelled' && paymentStatus === 'paid'); // the money must still go back

/**
 * Deletes everything that says who this person is, for good. Only the admin can: addresses aren't
 * confirmed, so anyone could sign up with someone else's and delete their orders.
 * Their orders stay, without the person: they prove the sale, and the next order's number is counted
 * from them. Reviews hold no email address, so the admin deletes those one by one.
 */
export function forgetCustomer(db: Db, input: unknown) {
  const { email } = z
    .object({ email: z.email('Enter the whole email address').toLowerCase() })
    .parse(input);
  return tx(db, () => {
    const user = one<{ id: number; role: string }>(
      db,
      'SELECT id, role FROM users WHERE email = ?',
      email,
    );
    if (user?.role === 'admin') throw new HttpError(409, 'This is the account of an admin.');

    const orders = all<{ number: number; refunding: number; data: string }>(
      db,
      'SELECT number, refunding, data FROM orders WHERE email = ? OR user_id = ?',
      email,
      user?.id ?? null,
    );
    let found = orders.length;
    for (const { number, refunding, data } of orders) {
      const order = JSON.parse(data) as Order;
      if (refunding || isOpen(order)) {
        throw new HttpError(
          409,
          `Order ${order.id} isn’t finished. Deliver, cancel or refund it first.`,
        );
      }
      run(
        db,
        "UPDATE orders SET email = '', user_id = NULL, idempotency_key = NULL, notes = '', data = ? WHERE number = ?",
        JSON.stringify(orderSchema.parse(withoutPerson(order))),
        number,
      );
    }
    run(db, 'DELETE FROM customer_notes WHERE email NOT IN (SELECT email FROM orders)');

    // The emails to the team name the person too: a message's in its subject, all of them in their
    // text, which is kept until they are sent.
    const messages = all<{ id: string; kind: string; data: string }>(
      db,
      "DELETE FROM messages WHERE lower(json_extract(data, '$.email')) = ? RETURNING id, kind, data",
      email,
    );
    for (const { id, kind, data } of messages) {
      if (kind === 'return') run(db, 'DELETE FROM outbox WHERE instr(subject, ?) > 0', id);
      else {
        run(
          db,
          "DELETE FROM outbox WHERE subject = ? AND (body = '' OR instr(lower(body), ?) > 0)",
          `Message from ${(JSON.parse(data) as ContactInput).name}`,
          email,
        );
      }
    }
    const requests = all<{ id: string; status: string; data: string }>(
      db,
      "SELECT id, status, data FROM custom_requests WHERE lower(json_extract(data, '$.email')) = ?",
      email,
    );
    for (const { id, status, data } of requests) {
      run(db, 'DELETE FROM outbox WHERE instr(subject, ?) > 0', id);
      if (status !== 'accepted') run(db, 'DELETE FROM custom_requests WHERE id = ?', id);
      else {
        const sale: CustomOrderInput = {
          name: NAME,
          email: DELETED_EMAIL,
          measurements: 'Deleted',
          designNotes: 'Deleted, because the customer asked for it.',
          budget: (JSON.parse(data) as CustomOrderInput).budget,
        };
        run(
          db,
          "UPDATE custom_requests SET message = '', data = ? WHERE id = ?",
          JSON.stringify(customOrderInputSchema.parse(sale)),
          id,
        );
      }
    }
    found += messages.length + requests.length;

    found += run(db, 'DELETE FROM users WHERE email = ?', email);
    found += run(db, 'DELETE FROM newsletter WHERE email = ?', email);
    found += run(db, 'DELETE FROM stock_alerts WHERE email = ?', email);
    found += run(db, 'DELETE FROM outbox WHERE lower(recipient) = ?', email);
    if (found === 0) throw new HttpError(404, 'The shop holds nothing about this address.');
    return { ok: true };
  });
}
