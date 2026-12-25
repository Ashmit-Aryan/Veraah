/** Deletes messages the shop has kept long enough, and a customer's details when they ask for it. */
import { z } from 'zod';
import { storeConfig } from '@/data/store-config';
import type { ContactInput } from '@/lib/schemas';
import { all, one, run, tx, type Db } from './db.ts';
import { HttpError } from './http.ts';

/**
 * How many of each were deleted, for good. Orders stay: they are the shop's sales records. So does a
 * custom request the customer accepted, because nothing else records that sale.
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

/**
 * Deletes a customer's account, sign-ups, messages and notes, for good. Orders and accepted custom
 * requests stay complete, with name and address: they are the shop's sales records. Only the admin can
 * do this: addresses aren't confirmed, so anyone could sign up with someone else's. Reviews hold no
 * email address, so the admin deletes those one by one.
 */
export function forgetCustomer(db: Db, input: unknown) {
  const { email } = z
    .object({ email: z.email('Enter the whole email address').toLowerCase() })
    .parse(input);
  return tx(db, () => {
    const user = one<{ role: string }>(db, 'SELECT role FROM users WHERE email = ?', email);
    if (user?.role === 'admin') throw new HttpError(409, 'This is the account of an admin.');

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
    const ofPerson = "lower(json_extract(data, '$.email')) = ?";
    for (const { id } of all<{ id: string }>(
      db,
      `SELECT id FROM custom_requests WHERE ${ofPerson}`,
      email,
    )) {
      run(db, 'DELETE FROM outbox WHERE instr(subject, ?) > 0', id);
    }

    let found = messages.length;
    found += run(
      db,
      `DELETE FROM custom_requests WHERE ${ofPerson} AND status != 'accepted'`,
      email,
    );
    found += run(db, 'DELETE FROM customer_notes WHERE email = ?', email);
    found += run(db, 'DELETE FROM users WHERE email = ?', email);
    found += run(db, 'DELETE FROM newsletter WHERE email = ?', email);
    found += run(db, 'DELETE FROM stock_alerts WHERE email = ?', email);
    found += run(db, 'DELETE FROM outbox WHERE lower(recipient) = ?', email);
    if (found === 0)
      throw new HttpError(
        404,
        'Nothing to delete for this address. Orders are kept as sales records.',
      );
    return { ok: true };
  });
}
