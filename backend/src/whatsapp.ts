/**
 * News about custom orders by WhatsApp, from the owner's own number: a bridge on this server is linked to
 * it the way WhatsApp Web is. That isn't an official way in, so WhatsApp can block the number at any time.
 * Nobody is left without news then: what can't go out this way goes by email.
 *
 * The messages wait in the outbox like every email (email.ts), with the number in `whatsapp`.
 */
import type { WhatsAppStatus } from '@/lib/schemas';
import { all, one, run, tx, type Db } from './db.ts';
import { oldest, unlinkWhatsApp, withShopLinks } from './email.ts';
import { tellTeam } from './forms.ts';

export type BridgeNews =
  /** The owner scans this code with WhatsApp to link the number. It changes every few seconds. */
  | { state: 'scan'; qr: string }
  | { state: 'open'; number: string }
  /** The connection is gone, and the bridge is trying to get it back. */
  | { state: 'closed' }
  /** Nothing is linked any more: the code was never scanned, or WhatsApp or the owner ended it. */
  | { state: 'unlinked' };

export interface Bridge {
  /** Sends a text to a mobile number of 10 digits. "nobody": that number isn't on WhatsApp. */
  send(number: string, text: string): Promise<'sent' | 'nobody'>;
  /** Ends the link and forgets its keys. */
  unlink(): Promise<void>;
  /** Stops, and stays linked for the next start. */
  stop(): void;
}
export type StartBridge = (tell: (news: BridgeNews) => void) => Bridge;

export interface WhatsApp {
  status(): WhatsAppStatus;
  /** Starts linking a number. The status then has the code to scan. */
  connect(): WhatsAppStatus;
  disconnect(): Promise<WhatsAppStatus>;
  /** Sends what waits, one after the other. */
  flush(): Promise<void>;
  /** Sends a text at once, for a code somebody is waiting for. 'unavailable': it couldn't go. */
  sendNow(number: string, text: string): Promise<'sent' | 'nobody' | 'unavailable'>;
  stop(): void;
}

/** More on one day looks like spam to WhatsApp. The rest goes by email. */
const DAY_LIMIT = 60;
/** How long a message waits for a lost connection before it goes by email. */
const PATIENCE_MS = 10 * 60_000;

const linkedNumber = (db: Db) => one<{ number: string }>(db, 'SELECT number FROM whatsapp')?.number;

interface Waiting {
  id: number;
  created_at: string;
  whatsapp: string;
  subject: string;
  body: string;
}
const waitingMessages = (db: Db, now = new Date()) =>
  all<Waiting>(
    db,
    `SELECT id, created_at, whatsapp, subject, body FROM outbox
     WHERE whatsapp IS NOT NULL AND sent_at IS NULL AND created_at > ? ORDER BY id`,
    oldest(now),
  );
const byEmail = (db: Db, id: number) =>
  run(db, 'UPDATE outbox SET whatsapp = NULL WHERE id = ?', id);

const NO_REPLIES = 'Please don’t answer here. Write to us on your private page.';

export function createWhatsApp(
  db: Db,
  {
    start,
    hasKeys = () => true,
    shop,
    onEmail = () => {},
    // Like a person, not like a machine that sends everything in one second.
    pause = () => 6000 + Math.random() * 9000,
  }: {
    start: StartBridge;
    /** Whether the keys of the linked number are still there. */
    hasKeys?: () => boolean;
    /** The address of the shop, for the links. */
    shop: string;
    /** Something is waiting as an email now. */
    onEmail?: () => void;
    pause?: () => number;
  },
): WhatsApp {
  let bridge: Bridge | null = null;
  /** Which bridge is the current one, so that late news from an earlier one counts for nothing. */
  let turn = 0;
  let state: 'off' | 'starting' | 'scan' | 'open' | 'closed' = 'off';
  let qr = '';
  let sending = false;
  let stopped = false;

  function hear(news: BridgeNews) {
    if (news.state === 'unlinked') {
      end('It isn’t linked any more. Perhaps you removed it on your phone, or WhatsApp ended it.');
      return;
    }
    state = news.state;
    qr = news.state === 'scan' ? news.qr : '';
    if (news.state === 'open') {
      run(
        db,
        `INSERT INTO whatsapp (id, number, linked_at) VALUES (1, ?, ?)
         ON CONFLICT (id) DO UPDATE SET number = excluded.number`,
        news.number,
        new Date().toISOString(),
      );
      void flush();
    }
  }

  /** `why` is for the owner, when they didn't end it themselves here. */
  function end(why?: string) {
    turn += 1;
    bridge?.stop();
    bridge = null;
    state = 'off';
    qr = '';
    const number = linkedNumber(db);
    if (number === undefined) return;
    tx(db, () => {
      unlinkWhatsApp(db);
      if (why) {
        tellTeam(db, 'WhatsApp is no longer connected to your shop', [
          `Your shop sent news about custom orders from ${number}. ${why}`,
          'Your customers get this news by email again. To connect a number again, open Settings:',
          { link: '/admin/settings/#whatsapp' },
        ]);
      }
    });
    onEmail();
  }

  function begin() {
    state = 'starting';
    const mine = ++turn;
    bridge = start((news) => {
      if (mine === turn && !stopped) hear(news);
    });
  }

  async function flush() {
    if (sending) return;
    sending = true;
    let emails = false;
    try {
      for (;;) {
        const [next] = waitingMessages(db);
        if (!next || stopped) break;
        const today = new Date().toISOString().slice(0, 10);
        const { n } = one<{ n: number }>(
          db,
          'SELECT count(*) AS n FROM outbox WHERE whatsapp IS NOT NULL AND sent_at >= ?',
          today,
        )!;
        const waited = Date.now() - Date.parse(next.created_at);
        if (state !== 'open' && linkedNumber(db) !== undefined && waited < PATIENCE_MS) break;
        const text = [next.subject, withShopLinks(next.body, shop), NO_REPLIES].join('\n\n');
        const result =
          state === 'open' && bridge && n < DAY_LIMIT
            ? await bridge.send(next.whatsapp, text).catch((error: unknown) => {
                console.error(
                  `WhatsApp message ${next.id} wasn’t sent, so it goes by email.`,
                  error,
                );
                return 'failed' as const;
              })
            : 'failed';
        if (result === 'sent') {
          run(
            db,
            "UPDATE outbox SET sent_at = ?, body = '' WHERE id = ?",
            new Date().toISOString(),
            next.id,
          );
          await new Promise((resolve) => setTimeout(resolve, pause()));
        } else {
          byEmail(db, next.id);
          emails = true;
        }
      }
    } catch (error) {
      console.error(error); // nobody waits for this, so it must not stop the server
    } finally {
      sending = false;
    }
    if (emails) onEmail();
  }

  if (linkedNumber(db) !== undefined) {
    // Without them it would ask for a new code, and the news would wait for nothing.
    if (hasKeys()) begin();
    else end('Its keys aren’t on this server, for example because it is a new one.');
  }
  async function sendNow(number: string, text: string) {
    const { n } = one<{ n: number }>(
      db,
      'SELECT count(*) AS n FROM outbox WHERE whatsapp IS NOT NULL AND sent_at >= ?',
      new Date().toISOString().slice(0, 10),
    )!;
    if (state !== 'open' || !bridge || n >= DAY_LIMIT) return 'unavailable' as const;
    return bridge.send(number, text).catch((error: unknown) => {
      console.error('A WhatsApp code wasn’t sent.', error);
      return 'unavailable' as const;
    });
  }

  const timer = setInterval(() => void flush(), 60_000);
  timer.unref();

  const status = (): WhatsAppStatus => {
    const number = linkedNumber(db);
    if (number !== undefined) {
      return { state: state === 'open' ? 'linked' : 'reconnecting', number };
    }
    if (state === 'scan') return { state, qr };
    return { state: state === 'off' ? 'off' : 'starting' };
  };
  return {
    status,
    connect() {
      if (!bridge) begin();
      return status();
    },
    async disconnect() {
      // The shop stops using it whatever WhatsApp says.
      const old = bridge;
      bridge = null;
      turn += 1;
      await old?.unlink().catch(console.error);
      end();
      return status();
    },
    flush,
    sendNow,
    stop() {
      stopped = true;
      clearInterval(timer);
      bridge?.stop();
    },
  };
}
