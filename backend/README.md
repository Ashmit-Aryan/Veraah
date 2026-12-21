# Veraah backend

The server behind the shop: products, stock, bundles, promo codes, settings, orders, accounts and
everything the admin changes. It runs on Node and keeps its data in one SQLite file. There is no build
step.

**The pages don't use it fully yet.** On the `standin-backend` branch the shop can read from it; checkout,
sign-in and the admin still save in the browser. What is missing, and what it needs from you, is in
[NEEDED-FROM-YOU.md](NEEDED-FROM-YOU.md). Every address it answers is in [API.md](API.md).

## Run it

You need the Node version in `../.nvmrc` or newer.

```sh
npm ci                  # in the main folder: the backend uses the shop's own rules and packages
cd backend
npm ci
cp .env.example .env    # then fill in ADMIN_EMAIL and ADMIN_PASSWORD
npm start
```

Open <http://localhost:4500/products>. The first start fills the database from `../src/data`. After that the
database is what counts: editing those files changes nothing here.

To see the shop read from it: the pages that can do that are on another branch, `standin-backend`, so give
them a folder of their own next to this one. With the backend running, from the main folder:

```sh
git worktree add ../Veraah-shop standin-backend
cd ../Veraah-shop
npm ci
PUBLIC_API_URL=http://localhost:4500 npm run dev
```

Then open <http://localhost:4321>. A product or bundle page shows a new price when you reload it. A shop made
with `npm run build` shows it after the next build. Return days and contact details don't come from the
backend yet.

Use `localhost` for both, not `127.0.0.1`: to a browser they are different sites, and the sign-in cookie
stays behind.

## Tasks

| Command                      | Does                                                                     |
| ---------------------------- | ------------------------------------------------------------------------ |
| `npm run verify`             | Type check and all tests                                                 |
| `npm run dev`                | Starts it, and again whenever a file changes                             |
| `npm run task demo`          | Adds made-up orders and reviews to a new database. Not for the live shop |
| `npm run task admin`         | Gives `ADMIN_EMAIL` the password in `ADMIN_PASSWORD`, if you forgot it   |
| `npm run task emails`        | Shows emails that are waiting to be sent                                 |
| `npm run task backup [file]` | Saves a copy of the database, also while the server runs                 |

To start over, stop the server and delete `data/`. **That deletes every order.** Never commit that folder:
it holds customers' names and addresses, and this project is public.

## How it works

- **The shop's rules are used, not copied.** Prices, discounts, delivery dates and form checks come from
  `../src/lib`, so the page and the server can't disagree. `src/alias.mjs` lets Node find them.
- **The server decides what an order costs.** It ignores the prices the browser sends, and refuses the
  order with the new figures if they differ from what the shopper saw.
- **Stock is taken in the same step that saves the order**, so the last set can't be sold twice.
- **Only the admin reaches `/admin`.** `src/http.ts` checks that for the whole area, before it looks for
  the route.

| File                                  | Holds                                                      |
| ------------------------------------- | ---------------------------------------------------------- |
| `src/main.ts`, `src/config.ts`        | Starting up, and the settings from `.env`                  |
| `src/app.ts`                          | The list of addresses                                      |
| `src/http.ts`                         | The web server: who may call, limits, errors               |
| `src/db.ts`, `src/seed.ts`            | The tables, and the starting data                          |
| `src/catalogue.ts`, `src/settings.ts` | Products, stock, bundles, promo codes, the shop's settings |
| `src/orders.ts`, `src/payments.ts`    | Quotes, orders, refunds, customers                         |
| `src/auth.ts`                         | Accounts, sign-in, forgotten passwords                     |
| `src/reviews.ts`, `src/forms.ts`      | Reviews, messages, returns, custom orders                  |
| `src/email.ts`                        | Emails waiting and sent                                    |

## Putting it online

1. Use a server that keeps its files, with the backend on a name under the shop's domain
   (`api.veraah.in`). Copy the whole project there: the backend needs `../src`.
2. In `.env`, set `SHOP_ORIGINS` to the shop's address, `DATABASE_FILE` to a folder that is backed up, and
   `SMTP_URL`. Cookies then only travel over HTTPS, and pretend payments are refused.
3. Put a proxy with HTTPS in front (Caddy or nginx) and set `TRUST_PROXY=true`. Without that setting
   everyone counts as one visitor, and the whole shop shares one limit of 30 orders per 15 minutes. Only
   set it behind your own proxy, which must add the visitor's address to `X-Forwarded-For`.
4. Keep it running with systemd or similar, and run `npm run task backup` every day, to another place.
