/** Small jobs for the person running the shop: `npm run task <name>`. */
import { existsSync } from 'node:fs';
import { backup } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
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
    seedCatalogue(db);
    seedDemo(db);
    console.log('Added the demo orders, reviews and custom requests.');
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
      'Tasks:\n  demo           add made-up orders and reviews to a new database (not for the live shop)\n' +
        '  emails         show emails waiting to be sent\n  backup [file]  save a copy of the database',
    );
    process.exitCode = 1;
}
db.close();
