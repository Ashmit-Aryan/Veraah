/**
 * The backend for the shop's browser tests (playwright.config.ts starts it): the real one, with demo
 * data in memory, so it starts fresh on every run and can't touch a real database. There are no limits
 * on how often one address may call, because every test comes from this computer.
 */
import { setAdmin, userFor } from '../src/auth.ts';
import { routesFor } from '../src/app.ts';
import { openDb, run } from '../src/db.ts';
import { waitingEmails } from '../src/email.ts';
import { createHttpServer } from '../src/http.ts';
import { seedCatalogue, seedDemo } from '../src/seed.ts';

const { PORT, SHOP_ORIGIN, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
const db = openDb(':memory:');
seedCatalogue(db);
seedDemo(db);
await setAdmin(db, ADMIN_EMAIL!, ADMIN_PASSWORD!);
// Most tests buy this one, many at the same time.
run(db, "UPDATE variants SET stock = 5000 WHERE id = 'set-velvet-oxblood:almond:medium:S'");

const routes = routesFor({ db, config: { payments: 'demo' } as never });
for (const route of Object.values(routes)) delete route.limit;
// Stands in for a mailbox, e.g. to follow the link in a password email.
routes['GET /test/emails'] = { handle: () => waitingEmails(db) };

createHttpServer({
  config: { shopOrigins: [SHOP_ORIGIN!], trustProxy: false },
  routes,
  userFor: (cookie) => userFor(db, cookie, false),
}).listen(Number(PORT), '127.0.0.1');
