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
  // Those too old to send may hold a reset link or an address, so their text isn't kept either.
  run(db, "UPDATE outbox SET body = '' WHERE created_at <= ? AND body != ''", oldest(new Date()));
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
  attempts: number;
}

const MAX_ATTEMPTS = 8; // refusals for good; one that is told "later" is tried until it is too old
/** Older than this is out of date: without it, setting up email later would send months of post. */
const TOO_OLD_MS = 24 * 3_600_000;
const oldest = (now: Date) => new Date(now.getTime() - TOO_OLD_MS).toISOString();

export const waitingEmails = (db: Db, now = new Date()) =>
  all<Waiting>(
    db,
    `SELECT id, recipient, subject, body, attempts FROM outbox
     WHERE sent_at IS NULL AND attempts < ? AND created_at > ? ORDER BY id`,
    MAX_ATTEMPTS,
    oldest(now),
  );

export const withShopLinks = (body: string, shop: string) => body.replaceAll(SHOP, shop);

/** The server took our call but not this email. Any other failure is about the server or our login. */
const turnedAway = (code: unknown) => code === 'EENVELOPE' || code === 'EMESSAGE';

interface Post {
  /** `onlyNew` leaves emails that were turned away before to the timer. */
  flush(options?: { onlyNew?: boolean }): Promise<void>;
  stop(): void;
}

/** Sends what is waiting, now and every five minutes. Returns how to send at once and how to stop. */
export function startPost(
  db: Db,
  { smtpUrl, from, shop }: { smtpUrl: string | undefined; from: string; shop: string },
): Post {
  if (!smtpUrl) return { flush: async () => {}, stop: () => {} };
  const transport = createTransport(smtpUrl);
  // A wrong EMAIL_FROM gets every email turned away. Correcting it takes a restart, so try them again.
  run(db, 'UPDATE outbox SET attempts = 0 WHERE sent_at IS NULL');
  let sending = false;
  let again = false;

  async function sendWaiting(onlyNew: boolean) {
    for (const { id, recipient, subject, body, attempts } of waitingEmails(db)) {
      if (onlyNew && attempts > 0) continue;
      try {
        await transport.sendMail({ from, to: recipient, subject, text: withShopLinks(body, shop) });
        // The text may hold a reset link or an address, so it isn't kept once sent.
        run(
          db,
          "UPDATE outbox SET sent_at = ?, body = '' WHERE id = ?",
          new Date().toISOString(),
          id,
        );
      } catch (error) {
        const { code, responseCode, message } = error as Error & {
          code?: string;
          responseCode?: number;
        };
        if (!turnedAway(code)) {
          // The others would fail the same way. None of them is to blame, so none loses a try.
          console.error(`Emails are waiting: the mail server can’t be used. ${message}`);
          return;
        }
        // 4xx is "later", e.g. the day's limit is reached. It only counts as tried before.
        const later = responseCode !== undefined && responseCode < 500;
        const tried = later ? Math.max(attempts, 1) : attempts + 1;
        run(db, 'UPDATE outbox SET attempts = ? WHERE id = ?', tried, id);
        console.error(`Email ${id} was turned away (${code}).`);
      }
    }
  }

  async function flush({ onlyNew = false } = {}) {
    again = true;
    if (sending) return; // the pass under way starts over when it is done
    sending = true;
    try {
      while (again) {
        again = false;
        await sendWaiting(onlyNew);
        onlyNew = true; // what was turned away just now waits for the timer
      }
    } catch (error) {
      console.error(error); // nobody waits for this, so it must not stop the server
    } finally {
      sending = false;
    }
  }

  const timer = setInterval(() => void flush(), 5 * 60_000);
  timer.unref();
  return {
    flush,
    stop: () => {
      clearInterval(timer);
      transport.close();
    },
  };
}
