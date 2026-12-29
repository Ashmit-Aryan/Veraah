/**
 * The backend for the shop's browser tests (playwright.config.ts starts it): the real one, with demo
 * data in memory, so it starts fresh on every run and can't touch a real database. There are no limits
 * on how often one address may call, because every test comes from this computer.
 */
import { setAdmin, userFor } from '../src/auth.ts';
import { routesFor } from '../src/app.ts';
import { createPost, saveInstagramTiles, saveLooks } from '../src/content.ts';
import { openDb, run } from '../src/db.ts';
import { letterEmail, waitingEmails, waitingLetters } from '../src/email.ts';
import { createHttpServer, HttpError } from '../src/http.ts';
import { seedCatalogue, seedDemo } from '../src/seed.ts';
import { sampleLooks, samplePosts, sampleTiles } from './sample-content.ts';

const { PORT, SHOP_ORIGIN, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
const db = openDb(':memory:');
seedCatalogue(db);
seedDemo(db);
// An address the owner typed and changed, when the admin still could.
run(
  db,
  `UPDATE products SET data = json_set(data, '$.formerSlugs', json('["rose-wax-classic"]'))
   WHERE slug = 'rose-wax-french'`,
);
for (const post of samplePosts) createPost(db, post);
saveLooks(db, sampleLooks);
saveInstagramTiles(db, sampleTiles);
await setAdmin(db, ADMIN_EMAIL!, ADMIN_PASSWORD!);

const routes = routesFor({
  db,
  config: { payments: 'demo', smtpUrl: 'smtp://not-used' } as never,
  courier: {
    name: 'Delhivery',
    test: true,
    serves: async (pin) => pin !== '190001',
    book: async (order) => {
      if (order.customer.email.startsWith('refused')) {
        throw new HttpError(409, 'Delhivery didn’t book it: Wallet is empty');
      }
      return `TEST${order.id.slice(4)}`;
    },
    reweigh: async () => {},
    cancel: async () => {},
    pickup: async () => 'Pickup asked for tomorrow.',
    label: async () => 'https://labels.example.com/label.pdf',
    track: async () => [],
  },
});
for (const route of Object.values(routes)) delete route.limit;
// Stands in for a mailbox, e.g. to follow the link in a password email.
routes['GET /test/emails'] = {
  handle: () => [
    ...waitingEmails(db),
    ...waitingLetters(db, { limit: 1000 }).map((letter) => ({
      recipient: letter.recipient,
      subject: letter.subject,
      body: letterEmail(letter, SHOP_ORIGIN!).text,
    })),
  ],
};

createHttpServer({
  config: { shopOrigins: [SHOP_ORIGIN!], trustProxy: false },
  routes,
  userFor: (cookie) => userFor(db, cookie, false),
}).listen(Number(PORT), '127.0.0.1');
