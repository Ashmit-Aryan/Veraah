/**
 * The mobile number on an account. While the shop has WhatsApp, a code sent there checks it. When
 * WhatsApp can't bring one, the number is taken unchecked, so nobody is kept out of an account.
 */
import { createHash, randomInt } from 'node:crypto';
import { phoneCodeInputSchema } from '@/lib/schemas';
import { one, run, type Db } from './db.ts';
import { fieldError } from './http.ts';
import type { WhatsApp } from './whatsapp.ts';

const LASTS_MS = 5 * 60_000;
const RESEND_MS = 60_000;
const TRIES = 5;
/** WhatsApp takes few messages a day (whatsapp.ts). Codes leave the rest for news about orders. */
const CODES_A_DAY = 30;
const SUBJECT = 'Sign-up code';

const fingerprint = (phone: string, code: string) =>
  createHash('sha256').update(`${phone}:${code}`).digest('hex');
const at = (ms: number) => new Date(Date.now() + ms).toISOString();

/** `code_hash` is null when the code couldn't be sent: then none is asked for. */
interface Row {
  code_hash: string | null;
  sent_at: string;
  tries: number;
}
const waitingCode = (db: Db, phone: string) =>
  one<Row>(
    db,
    'SELECT code_hash, sent_at, tries FROM phone_codes WHERE phone = ? AND expires_at > ?',
    phone,
    at(0),
  );

const canSend = (whatsapp: WhatsApp | undefined): whatsapp is WhatsApp =>
  whatsapp?.status().state === 'linked';

/** Sends a code. `sent: false` means: go on without one. */
export async function sendCode(
  db: Db,
  whatsapp: WhatsApp | undefined,
  input: unknown,
): Promise<{ sent: boolean }> {
  const { phone } = phoneCodeInputSchema.parse(input);
  if (!canSend(whatsapp)) return { sent: false };
  const last = waitingCode(db, phone);
  if (last?.code_hash && last.sent_at > at(-RESEND_MS)) return { sent: true };

  const today = at(0).slice(0, 10);
  const { n } = one<{ n: number }>(
    db,
    'SELECT count(*) AS n FROM outbox WHERE subject = ? AND sent_at >= ?',
    SUBJECT,
    today,
  )!;
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  const result =
    n < CODES_A_DAY
      ? await whatsapp.sendNow(
          phone,
          `${code} is your Veraah code. It works for 5 minutes. Don’t share it with anyone.`,
        )
      : 'unavailable';
  run(db, 'DELETE FROM phone_codes WHERE expires_at <= ?', at(0));
  run(
    db,
    `INSERT OR REPLACE INTO phone_codes (phone, code_hash, sent_at, expires_at, tries)
     VALUES (?, ?, ?, ?, 0)`,
    phone,
    result === 'sent' ? fingerprint(phone, code) : null,
    at(0),
    at(LASTS_MS),
  );
  if (result !== 'sent') return { sent: false };
  // Counted with the day's other WhatsApp messages. The code itself is not kept.
  run(
    db,
    `INSERT INTO outbox (created_at, recipient, subject, body, whatsapp, sent_at)
     VALUES (?1, '', ?2, '', ?3, ?1)`,
    at(0),
    SUBJECT,
    phone,
  );
  return { sent: true };
}

/**
 * Whether this number is proven with this code. False: no code is needed now. Throws when one is and
 * it is missing or wrong. A code is used up with `useCode`, once what it was for is saved.
 */
export function checkCode(
  db: Db,
  whatsapp: WhatsApp | undefined,
  phone: string,
  code: string | undefined,
): boolean {
  if (!canSend(whatsapp)) return false;
  const row = waitingCode(db, phone);
  if (row && row.code_hash === null) return false;
  if (!row || !code) {
    throw fieldError('code', 'Enter the code we sent to this number on WhatsApp');
  }
  if (row.tries >= TRIES) throw fieldError('code', 'Too many wrong codes. Ask for a new one');
  if (row.code_hash !== fingerprint(phone, code)) {
    run(db, 'UPDATE phone_codes SET tries = tries + 1 WHERE phone = ?', phone);
    throw fieldError('code', 'That code isn’t right');
  }
  return true;
}

export const useCode = (db: Db, phone: string) =>
  run(db, 'DELETE FROM phone_codes WHERE phone = ?', phone);
