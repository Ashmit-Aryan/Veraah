# Veraah backend

The server behind the shop: products, stock, bundles, promo codes, settings, orders, accounts and
everything the admin changes. It runs on Node and keeps its data in one SQLite file. There is no build
step.

**The shop can't work without it.** Every page asks it for products, prices and settings, so start it before
the shop. What is missing, and what the backend needs from you, is in
[PLACEHOLDERS.md](../PLACEHOLDERS.md). Every address it answers is in [API.md](API.md).

## Run it

You need the Node version in `../.nvmrc` or newer.

```sh
npm ci                  # in the main folder: the backend uses the shop's own rules and packages
cd backend
npm ci
cp .env.example .env    # then fill in ADMIN_EMAIL and ADMIN_PASSWORD
npm start
```

Open <http://localhost:4500/products>. Then start the shop with `npm run dev` in the main folder (or both at once with `./start.sh` there), and open it
on `http://localhost:4321`, not `127.0.0.1`: to a browser those are two sites, and you would not stay signed
in. The first start puts in the settings, the promo code and the sizing kit (hidden, none in
stock) from `../src/data`: you add the nail sets and other tools in the admin. To look around with made-up sets and orders, run
`npm run task demo` before the first start. After that the database is what counts: editing those files changes nothing here.

## Tasks

| Command                      | Does                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `npm run verify`             | Type check and all tests                                                          |
| `npm run dev`                | Starts it, and again whenever a file changes                                      |
| `npm run task demo`          | Fills a new database with made-up sets, orders and reviews. Not for the live shop |
| `npm run task admin`         | Gives `ADMIN_EMAIL` the password in `ADMIN_PASSWORD`, if you forgot it            |
| `npm run task emails`        | Shows emails that are waiting to be sent                                          |
| `npm run task backup [file]` | Saves a copy of the database, also while the server runs                          |

To start over, stop the server and delete `data/`. **That deletes every order.** Never commit that folder:
it holds customers' names and addresses, and this project is public.

## How it works

- **The shop's rules are used, not copied.** Prices, discounts, delivery dates and form checks come from
  `../src/lib`, so the page and the server can't disagree. `src/alias.mjs` lets Node find them.
- **The server decides what an order costs.** It ignores the prices the browser sends, and refuses the
  order with the new figures if they differ from what the shopper saw.
- **Stock is taken in the same step that saves the order**, so the last set can't be sold twice.
- **Old data is deleted for good**, at every start and once a day: messages, custom requests nobody accepted
  and the list of sent emails after 1 year (`policies.keep` in `../src/data/store-config.ts`, which the privacy
  policy shows too). Orders stay: they are the sales records. When a customer asks, the admin deletes
  their account, sign-ups, messages and notes, but not their orders.
- **Only the admin reaches `/admin`.** `src/http.ts` checks that for the whole area, before it looks for
  the route.

| File                                  | Holds                                                        |
| ------------------------------------- | ------------------------------------------------------------ |
| `src/main.ts`, `src/config.ts`        | Starting up, and the settings from `.env`                    |
| `src/app.ts`                          | The list of addresses                                        |
| `src/http.ts`                         | The web server: who may call, limits, errors                 |
| `src/db.ts`, `src/seed.ts`            | The tables, and the starting data                            |
| `src/catalogue.ts`, `src/settings.ts` | Products, stock, bundles, promo codes, the shop's settings   |
| `src/orders.ts`, `src/payments.ts`    | Quotes, orders, refunds, customers                           |
| `src/upi.ts`                          | Payments by hand: the UTR, the owner's answer, unpaid orders |
| `src/auth.ts`                         | Accounts, sign-in, forgotten passwords                       |
| `src/reviews.ts`, `src/forms.ts`      | Reviews, messages, returns, custom orders                    |
| `src/email.ts`                        | Emails waiting and sent                                      |
| `src/retention.ts`                    | Deleting old messages, and a customer's account              |

## Putting it online

1. Use a server that keeps its files, with the backend on a name under the shop's domain
   (`api.veraah.in`). Copy the whole project there: the backend needs `../src`.
2. In `.env`, set `SHOP_ORIGINS` to the shop's address, `DATABASE_FILE` to a folder that is backed up, and
   `SMTP_URL`. Cookies then only travel over HTTPS, and pretend payments are refused.
3. Put a proxy with HTTPS in front (Caddy or nginx) and set `TRUST_PROXY=true`. Without that setting
   everyone counts as one visitor, and the whole shop shares one limit of 30 orders per 15 minutes. Only
   set it behind your own proxy, which must add the visitor's address to `X-Forwarded-For`.
4. If the log says every email was turned away, check `EMAIL_FROM`: the mail server must allow that address.
   Correct it and start the backend again. Emails less than a day old are then tried again.
5. Keep it running with systemd or similar, and run `npm run task backup` every day, to another place.
   Delete backups after a month or so: an old one still holds what the shop has deleted since.
