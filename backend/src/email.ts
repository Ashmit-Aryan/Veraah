/**
 * Emails. They are saved in the same transaction as what they tell about (so an order is never
 * saved without its email, or the other way round) and sent from there afterwards. Newsletters
 * (newsletter.ts) wait in their own list and go out only when nothing else is waiting.
 */
import { createTransport, type SendMailOptions } from 'nodemailer';
import { all, one, run, type Db } from './db.ts';

/**
 * A paragraph, or a link to a page of the shop. `email` and `whatsapp` are for one of the two only, such
 * as a link that opens the bill: that goes by email alone.
 */
export type Line = Paragraph | { email?: Paragraph; whatsapp?: Paragraph };
type Paragraph = string | { link: string };

/** Nobody reads what is written to the shop's WhatsApp number. */
export const ANSWER_BY_EMAIL: Line = {
  whatsapp: 'Please don’t answer here. We sent you the same by email, and you can reply to that.',
};
export const ANSWER_ON_PAGE: Line = {
  whatsapp: 'Please don’t answer here. Write to us on your private page.',
};

/** Turned into the shop's full address when the email is sent. */
const SHOP = '{shop}';

/** The shop has a WhatsApp number to send from (whatsapp.ts). */
export const isLinked = (db: Db) => one(db, 'SELECT 1 FROM whatsapp') !== undefined;

/** Nothing goes by WhatsApp from now on. The same news went by email already. */
export function unlinkWhatsApp(db: Db): void {
  run(db, 'DELETE FROM whatsapp');
  run(db, 'DELETE FROM outbox WHERE whatsapp IS NOT NULL AND sent_at IS NULL');
}

const isParagraph = (line: Line): line is Paragraph => typeof line === 'string' || 'link' in line;

const textFor = (way: 'email' | 'whatsapp', lines: Line[]) =>
  lines
    .flatMap((line) => (isParagraph(line) ? line : (line[way] ?? [])))
    .map((line) => (typeof line === 'string' ? line : `${SHOP}${line.link}`))
    .concat('Veraah')
    .join('\n\n');

/** `whatsapp`: the number that gets it as well, while the shop has WhatsApp (whatsapp.ts). */
export function queueEmail(
  db: Db,
  to: string,
  subject: string,
  lines: Line[],
  whatsapp?: string,
): void {
  const now = new Date();
  // Those too old to send may hold a reset link or an address, so their text isn't kept either.
  run(db, "UPDATE outbox SET body = '' WHERE created_at <= ? AND body != ''", oldest(now));
  // Two rows: each is sent, or fails, without the other.
  for (const number of whatsapp && isLinked(db) ? [null, whatsapp] : [null]) {
    run(
      db,
      'INSERT INTO outbox (created_at, recipient, subject, body, whatsapp) VALUES (?, ?, ?, ?, ?)',
      now.toISOString(),
      to,
      subject,
      textFor(number === null ? 'email' : 'whatsapp', lines),
      number,
    );
  }
}

interface Waiting {
  id: number;
  recipient: string;
  subject: string;
  body: string;
  attempts: number;
}

export const MAX_ATTEMPTS = 8; // refusals for good; one that is told "later" is tried until it is too old
/** Older than this is out of date: without it, setting up email later would send months of post. */
const TOO_OLD_MS = 24 * 3_600_000;
export const oldest = (now: Date) => new Date(now.getTime() - TOO_OLD_MS).toISOString();

export const waitingEmails = (db: Db, now = new Date()) =>
  all<Waiting>(
    db,
    `SELECT id, recipient, subject, body, attempts FROM outbox
     WHERE sent_at IS NULL AND whatsapp IS NULL AND attempts < ? AND created_at > ? ORDER BY id`,
    MAX_ATTEMPTS,
    oldest(now),
  );

/**
 * Newsletters stop once this many emails, of any kind, went out on a day, so orders keep the rest.
 * shortcut: fits Resend's free plan (100 a day, counted in UTC), make it a setting on a bigger one.
 */
export const NEWSLETTER_DAY_LIMIT = 70;

const sentToday = (db: Db) =>
  one<{ n: number }>(
    db,
    `SELECT (SELECT count(*) FROM outbox WHERE sent_at >= ?1 AND whatsapp IS NULL)
          + (SELECT count(*) FROM letter_sends WHERE sent_at >= ?1) AS n`,
    new Date().toISOString().slice(0, 10),
  )!.n;

interface WaitingLetter extends Omit<Waiting, 'body'> {
  text: string;
  token: string;
}

export const waitingLetters = (db: Db, { after = 0, attempts = MAX_ATTEMPTS, limit = 1 } = {}) =>
  all<WaitingLetter>(
    db,
    `SELECT s.id, s.email AS recipient, s.attempts, l.subject, l.text, n.token
     FROM letter_sends s JOIN letters l ON l.id = s.letter_id JOIN newsletter n ON n.email = s.email
     WHERE s.sent_at IS NULL AND s.id > ? AND s.attempts < ? ORDER BY s.id LIMIT ?`,
    after,
    attempts,
    limit,
  );

/** The link holds the token after "#", so opening it changes nothing and no server's log gets it. */
export function letterEmail({ recipient, subject, text, token }: WaitingLetter, shop: string) {
  const stop = `${shop}/unsubscribe/#${token}`;
  return {
    to: recipient,
    subject,
    text: `${text}\n\nVeraah\n\nYou get this because this address joined the newsletter at ${shop}. To stop it: ${stop}`,
    headers: { 'List-Unsubscribe': `<${stop}>` },
  };
}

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
  run(
    db,
    `UPDATE letter_sends SET attempts = 0 WHERE sent_at IS NULL
     AND letter_id IN (SELECT id FROM letters WHERE started_at > ?)`,
    new Date(Date.now() - 7 * 24 * 3_600_000).toISOString(), // not a wrong address, again and again
  );
  let sending = false;
  let again = false;
  let lettersWait = false; // told "later", so newsletters wait for the timer

  /** "down": the server can't be used, and the others would fail the same way. */
  async function deliver(
    name: string,
    mail: SendMailOptions,
  ): Promise<'sent' | 'later' | 'refused' | 'down'> {
    try {
      await transport.sendMail({ from, ...mail });
      return 'sent';
    } catch (error) {
      const { code, responseCode, message } = error as Error & {
        code?: string;
        responseCode?: number;
      };
      if (!turnedAway(code)) {
        console.error(`Emails are waiting: the mail server can’t be used. ${message}`);
        return 'down';
      }
      console.error(`${name} was turned away (${code}).`);
      // 4xx is "later", e.g. the day's limit is reached.
      return responseCode !== undefined && responseCode < 500 ? 'later' : 'refused';
    }
  }

  /** Returns false when the mail server can't be used. Then no email loses a try. */
  async function sendWaiting(onlyNew: boolean): Promise<boolean> {
    for (const { id, recipient, subject, body, attempts } of waitingEmails(db)) {
      if (onlyNew && attempts > 0) continue;
      const mail = { to: recipient, subject, text: withShopLinks(body, shop) };
      const result = await deliver(`Email ${id}`, mail);
      if (result === 'down') return false;
      if (result === 'sent') {
        // The text may hold a reset link or an address, so it isn't kept once sent.
        run(
          db,
          "UPDATE outbox SET sent_at = ?, body = '' WHERE id = ?",
          new Date().toISOString(),
          id,
        );
      } else {
        // "Later" only counts as tried before.
        const tried = result === 'later' ? Math.max(attempts, 1) : attempts + 1;
        run(db, 'UPDATE outbox SET attempts = ? WHERE id = ?', tried, id);
      }
    }
    return true;
  }

  /** One at a time: a new email of another kind (`again`) goes before the next one. */
  async function sendLetters(onlyNew: boolean) {
    let after = 0;
    while (!again && !lettersWait && sentToday(db) < NEWSLETTER_DAY_LIMIT) {
      const [next] = waitingLetters(db, { after, attempts: onlyNew ? 1 : MAX_ATTEMPTS });
      if (!next) return;
      after = next.id;
      const result = await deliver(`Newsletter email ${next.id}`, letterEmail(next, shop));
      if (result === 'sent') {
        run(
          db,
          'UPDATE letter_sends SET sent_at = ? WHERE id = ?',
          new Date().toISOString(),
          next.id,
        );
      } else if (result === 'refused') {
        run(db, 'UPDATE letter_sends SET attempts = attempts + 1 WHERE id = ?', next.id);
      } else lettersWait = true;
    }
  }

  async function flush({ onlyNew = false } = {}) {
    again = true;
    if (!onlyNew) lettersWait = false;
    if (sending) return; // the pass under way starts over when it is done
    sending = true;
    try {
      while (again) {
        again = false;
        if (await sendWaiting(onlyNew)) await sendLetters(onlyNew);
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
