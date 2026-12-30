/** Starts the backend: `npm start`. */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { hasAdmin, setAdmin } from './auth.ts';
import { bridgeIn } from './bridge.ts';
import { loadConfig } from './config.ts';
import { openDb, run } from './db.ts';
import { delhivery } from './delivery.ts';
import { startPost } from './email.ts';
import { startCheckingParcels } from './parcels.ts';
import { startDeletingOld } from './retention.ts';
import { seedShop } from './seed.ts';
import { startCancellingUnpaid } from './upi.ts';
import { startRefreshingInstagram } from './instagram.ts';
import { createWhatsApp } from './whatsapp.ts';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const config = loadConfig(process.env);

const db = openDb(config.databaseFile);
if (seedShop(db)) console.log('New database: add your nail sets in the admin.');
if (!hasAdmin(db)) {
  if (config.adminEmail && config.adminPassword) {
    await setAdmin(db, config.adminEmail, config.adminPassword);
    console.log('Created the admin from ADMIN_EMAIL and ADMIN_PASSWORD.');
  } else {
    console.warn(
      'No admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env and start again.',
    );
  }
}

const post = startPost(db, {
  smtpUrl: config.smtpUrl,
  from: config.emailFrom,
  shop: config.shopOrigins[0]!,
});
if (!config.smtpUrl)
  console.warn('No SMTP_URL: emails are kept, not sent. See `npm run task emails`.');
if (config.payments === 'demo')
  console.warn('PAYMENTS=demo: orders are marked paid, but no money moves.');

const whatsAppKeys = join(dirname(config.databaseFile), 'whatsapp');
const whatsapp = createWhatsApp(db, {
  start: bridgeIn(whatsAppKeys),
  hasKeys: () => existsSync(whatsAppKeys),
  shop: config.shopOrigins[0]!,
  onEmail: () => void post.flush(),
});

const courier = config.delhivery && delhivery(config.delhivery);
const stopping = new AbortController();
let stopDeletingOld = () => {};
let stopCheckingParcels = () => {};
let stopCancellingUnpaid = () => {};
let stopRefreshingInstagram = () => {};
const server = createApp({
  db,
  config,
  courier,
  whatsapp,
  onWrite: () => {
    void post.flush({ onlyNew: true });
    void whatsapp.flush();
  },
  log: (line) => console.log(line),
  stopping: stopping.signal,
});
server.on('error', (error: NodeJS.ErrnoException) => {
  const taken = error.code === 'EADDRINUSE';
  console.error(taken ? `Port ${config.port} is in use. Is the backend already running?` : error);
  process.exit(1);
});
server.listen(config.port, config.host, () => {
  // "localhost", like the shop's own address: to a browser 127.0.0.1 is another site, without cookies.
  const host = config.host === '127.0.0.1' ? 'localhost' : config.host;
  console.log(`Veraah backend on http://${host}:${config.port}`);
  // Only now, so that starting it twice by accident doesn't disturb the one that is running.
  if (run(db, 'UPDATE orders SET refunding = 0 WHERE refunding = 1') > 0) {
    console.warn(
      'A refund was cut off when the server stopped. Check it with the payment provider.',
    );
  }
  void post.flush();
  stopDeletingOld = startDeletingOld(db);
  if (courier) stopCheckingParcels = startCheckingParcels(db, courier);
  stopCancellingUnpaid = startCancellingUnpaid(db);
  stopRefreshingInstagram = startRefreshingInstagram(db);
});

function stop() {
  post.stop();
  whatsapp.stop();
  stopDeletingOld();
  stopCheckingParcels();
  stopCancellingUnpaid();
  stopRefreshingInstagram();
  stopping.abort(); // pages that wait for news get their answer now, and ask the next version
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
