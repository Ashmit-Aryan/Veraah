/** Small jobs for the person running the shop: `npm run task <name>`. */
import { existsSync } from 'node:fs';
import { backup } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { setAdmin } from './auth.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { waitingEmails, withShopLinks } from './email.ts';
import { seedCatalogue, seedDemo } from './seed.ts';

process.umask(0o077); // files made here hold customers' details: this user only

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const config = loadConfig(process.env);

const [name, argument] = process.argv.slice(2);
const db = openDb(config.databaseFile);

switch (name) {
  case 'demo':
    if (!seedCatalogue(db)) {
      throw new Error('Demo data only goes in a new database: set another DATABASE_FILE first.');
    }
    seedDemo(db);
    console.log('Added the demo products, orders, reviews and custom requests.');
    break;
  case 'admin':
    if (!config.adminEmail || !config.adminPassword) {
      throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.');
    }
    await setAdmin(db, config.adminEmail, config.adminPassword);
    console.log('That email is now an admin with that password, and signed out everywhere.');
    break;
  case 'emails':
    for (const { recipient, subject, body } of waitingEmails(db)) {
      console.log(
        `To: ${recipient}\nSubject: ${subject}\n\n${withShopLinks(body, config.shopOrigins[0]!)}\n${'-'.repeat(60)}`,
      );
    }
    break;
  case 'backup': {
    const file =
      argument ?? `${config.databaseFile}.${new Date().toISOString().replaceAll(':', '-')}`;
    if (existsSync(file)) throw new Error(`${file} already exists.`);
    await backup(db, file); // safe while the server is running
    console.log(`Saved a copy to ${file}. It holds customers' details: keep it private.`);
    break;
  }
  default:
    console.error(
      'Tasks:\n  admin          give ADMIN_EMAIL the password in ADMIN_PASSWORD (a new admin, or a forgotten one)\n' +
        '  demo           fill a new database with made-up products, orders and reviews (not for the live shop)\n' +
        '  emails         show emails waiting to be sent\n  backup [file]  save a copy of the database',
    );
    process.exitCode = 1;
}
db.close();
