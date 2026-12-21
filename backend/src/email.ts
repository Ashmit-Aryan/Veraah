/**
 * Emails. They are saved in the same transaction as what they tell about (so an order is never
 * saved without its email, or the other way round) and sent from there afterwards.
 */
import { createTransport } from 'nodemailer';
import { all, run, type Db } from './db.ts';

/** A paragraph, or a link to a page of the shop. */
type Line = string | { link: string };

/** Turned into the shop's full address when the email is sent. */
const SHOP = '{shop}';

export function queueEmail(db: Db, to: string, subject: string, lines: Line[]): void {
  const body = lines.map((line) => (typeof line === 'string' ? line : `${SHOP}${line.link}`));
  run(
    db,
    'INSERT INTO outbox (created_at, recipient, subject, body) VALUES (?, ?, ?, ?)',
    new Date().toISOString(),
    to,
    subject,
    [...body, 'Veraah Atelier'].join('\n\n'),
  );
}

interface Waiting {
  id: number;
  recipient: string;
  subject: string;
  body: string;
}

const MAX_ATTEMPTS = 8;
/** Older than this is out of date: without it, setting up email later would send months of post. */
const TOO_OLD_MS = 24 * 3_600_000;

export const waitingEmails = (db: Db, now = new Date()) =>
  all<Waiting>(
    db,
    `SELECT id, recipient, subject, body FROM outbox
     WHERE sent_at IS NULL AND attempts < ? AND created_at > ? ORDER BY id`,
    MAX_ATTEMPTS,
    new Date(now.getTime() - TOO_OLD_MS).toISOString(),
  );

export const withShopLinks = (body: string, shop: string) => body.replaceAll(SHOP, shop);

/** Sends what is waiting, now and every minute. Returns how to send at once and how to stop. */
export function startPost(
  db: Db,
  { smtpUrl, from, shop }: { smtpUrl: string | undefined; from: string; shop: string },
) {
  if (!smtpUrl) return { flush: async () => {}, stop: () => {} };
  const transport = createTransport(smtpUrl);
  let sending = false;

  async function flush() {
    if (sending) return;
    sending = true;
    try {
      for (const { id, recipient, subject, body } of waitingEmails(db)) {
        try {
          await transport.sendMail({
            from,
            to: recipient,
            subject,
            text: withShopLinks(body, shop),
          });
          // The text may hold a reset link or an address, so it isn't kept once sent.
          run(
            db,
            "UPDATE outbox SET sent_at = ?, body = '' WHERE id = ?",
            new Date().toISOString(),
            id,
          );
        } catch (error) {
          run(db, 'UPDATE outbox SET attempts = attempts + 1 WHERE id = ?', id);
          console.error(`Email ${id} was not sent: ${(error as Error).message}`);
        }
      }
    } finally {
      sending = false;
    }
  }

  const timer = setInterval(() => void flush(), 60_000);
  timer.unref();
  return {
    flush,
    stop: () => {
      clearInterval(timer);
      transport.close();
    },
  };
}
