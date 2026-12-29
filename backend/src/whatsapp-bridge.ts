/**
 * The bridge to WhatsApp: links to the owner's number the way WhatsApp Web does, with Baileys, which is
 * unofficial. It is a program of its own that bridge.ts starts, and the only file that uses Baileys.
 *
 * It only sends. What people write to the number stays on its phone: nothing of it is read or kept here.
 */
import { mkdirSync } from 'node:fs';
import {
  makeWASocket,
  DisconnectReason,
  fetchLatestWaWebVersion,
  useMultiFileAuthState,
} from 'baileys';
import type { FromBridge, ToBridge } from './bridge.ts';

const RECEIPT_MS = 20_000;
const folder = process.argv[2];
if (!folder || !process.send) throw new Error('bridge.ts starts this program.');

process.umask(0o077); // the keys are for this program only
mkdirSync(folder, { recursive: true });
const { state, saveCreds } = await useMultiFileAuthState(folder);
const say = (message: FromBridge) => process.connected && process.send!(message);

// Baileys would write messages and numbers into the server's log.
const quiet = () => {};
const logger = {
  level: 'silent',
  child: () => logger,
  trace: quiet,
  debug: quiet,
  info: quiet,
  warn: quiet,
  error: quiet,
};

// Without the keys of its last moment, the link can break. So it never stops halfway through writing them.
let saving: Promise<unknown> = Promise.resolve();
const save = () => {
  saving = saving.then(saveCreds).catch((error: unknown) => {
    console.error('The WhatsApp keys weren’t saved:', error);
  });
};
let leaving = false;
async function leave(code: number) {
  leaving = true;
  await saving;
  process.exit(code);
}

/** WhatsApp's answers to messages, by the message's id: whether it took them. */
const receipts = new Map<string, (taken: boolean) => void>();
const early = new Map<string, boolean>();
const receiptOf = (id: string) =>
  new Promise<boolean>((resolve) => {
    const taken = early.get(id);
    if (taken !== undefined) return resolve(taken);
    receipts.set(id, resolve);
    setTimeout(() => resolve(false), RECEIPT_MS).unref();
  }).finally(() => {
    receipts.delete(id);
    early.clear(); // one message at a time, so the others are old
  });

// WhatsApp refuses versions that are too old. If it doesn't say which is new, Baileys' own is used.
const { version } = await fetchLatestWaWebVersion({ signal: AbortSignal.timeout(10_000) });

function connect() {
  let asked = false; // for a scan
  const socket = makeWASocket({
    version,
    auth: state,
    logger,
    countryCode: 'IN',
    defaultQueryTimeoutMs: RECEIPT_MS,
    markOnlineOnConnect: false, // else the phone stops telling the owner about new messages
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    shouldIgnoreJid: (jid) => /@(g\.us|broadcast|newsletter)$/.test(jid),
  });
  socket.ev.on('creds.update', save);
  socket.ws.on('CB:ack,class:message', ({ attrs }: { attrs: Record<string, string> }) => {
    const { id = '', error } = attrs;
    const answer = receipts.get(id);
    if (answer) answer(error === undefined);
    else early.set(id, error === undefined);
  });
  socket.ev.on('connection.update', ({ connection, qr, lastDisconnect }) => {
    if (leaving) return;
    if (qr) {
      asked = true;
      say({ state: 'scan', qr });
    }
    if (connection === 'open') {
      say({ state: 'open', number: `+${/^\d+/.exec(socket.user?.id ?? '')?.[0] ?? ''}` });
    }
    if (connection !== 'close') return;
    const error = lastDisconnect?.error as { output?: { statusCode?: number } } | undefined;
    const reason = error?.output?.statusCode;
    if (reason === DisconnectReason.restartRequired) {
      // Right after the scan. The new keys must be on the disk first.
      void saving.then(() => connect());
      return;
    }
    const ended = reason === DisconnectReason.loggedOut || reason === DisconnectReason.forbidden;
    if (ended || (asked && !state.creds.me)) {
      say({ state: 'unlinked' }); // bridge.ts lets go of this program now
      return;
    }
    console.error(`WhatsApp closed the connection (${reason ?? 'no reason'}).`);
    void leave(1); // bridge.ts starts it again
  });
  current = socket;
}
let current: ReturnType<typeof makeWASocket>;
connect();

async function send(number: string, text: string) {
  const [found] = (await current.onWhatsApp(`+91${number}`)) ?? [];
  if (!found) throw new Error('WhatsApp didn’t say whether this number has it.');
  if (!found.exists) return 'nobody';
  const sent = await current.sendMessage(found.jid, { text, linkPreview: null });
  return sent?.key.id && (await receiptOf(sent.key.id)) ? 'sent' : 'failed';
}

process.on('message', (message: ToBridge) => {
  if (message === 'unlink') {
    leaving = true;
    void current
      .logout()
      .catch(quiet)
      .then(() => leave(0));
    return;
  }
  const { id, number, text } = message;
  void send(number, text)
    .catch((error: unknown) => {
      console.error('WhatsApp:', error instanceof Error ? error.message : error);
      return 'failed' as const;
    })
    .then((result) => say({ id, result }));
});
// The shop has stopped or let go of this program. The number stays linked, unless it was unlinked.
process.on('disconnect', () => {
  leaving = true;
  void Promise.resolve(current.end(undefined)).then(() => leave(0));
});
