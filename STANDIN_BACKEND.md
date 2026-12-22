# Connecting the shop and the admin to the backend

> **The goal: the admin writes to the backend, and the shop reads from the backend.** A price, stock
> count, setting or bundle changed in the admin then shows on the site straight away. The table under
> "Status" says which parts are done.

The backend is in [`backend/`](./backend/README.md), and [`backend/API.md`](./backend/API.md) lists every
address it answers. The files in `src/data` only fill a new database, and give the unit tests something to
work with.

This file used to plan a small stand-in server, for the time before there was a real one. **The stand-in is
no longer needed**: don't merge the `standin-backend` branch.

## Status

| Step | What                                      | Status |
| ---- | ----------------------------------------- | ------ |
| –    | The backend itself                        | Done   |
| –    | Price rules take their data as inputs     | Done   |
| 1    | Shop pages read from the backend          | Done   |
| 2    | Admin: products, stock, codes, bundles    | Done   |
| 3    | Admin: orders, customers, reviews, quotes | Done   |
| 4    | Admin: settings                           | Done   |
| 5    | Checkout, orders, accounts and forms      | Done   |

## Rules for every step

- Each step is its own pull request from `main`, merged before the next one starts.
- `npm run verify` and the full browser suite (`npm run test:e2e`) pass on every PR. New logic gets a unit
  test that fails when the logic breaks.
- Pages, layouts and islands only talk to `src/lib/api` (the lint rule `veraah/no-direct-data-import` checks
  part of this).
- Every answer from the backend is checked with its Zod schema in `src/lib/api`, so a broken answer shows a
  clear error instead of a broken page.

## Step 1. Shop pages read from the backend

- Copy from `standin-backend`: the request helper `src/lib/api/http.ts` (`request`, `requestOrNull`,
  `ApiError`, with the backend's address in `PUBLIC_API_URL`), the read functions in `src/lib/api` that use
  it, and `connect-src` for that address in `astro.config.mjs`. Leave out its server (`src/server`,
  `src/pages/api`).
- Shipping fees come from `GET /settings`. Promo codes are never sent to the browser: `POST /quote` checks
  the one a shopper types.
- Render pages on each request (`output: 'server'` with the Node adapter), or a change needs a rebuild. A
  trial showed what that takes:
  - The five slug pages (products, bundles, collections, journal, policies) read `Astro.params.slug` instead
    of `Astro.props`, and answer a real 404 for an unknown one. Their `getStaticPaths` goes.
  - The sitemap comes out empty, so a route builds it from the backend's lists, without the private pages
    (`src/lib/private-paths.mjs`).
  - `public/_headers` and `public/_redirects` only work on static hosts. The server sends those headers (HSTS,
    `frame-ancestors`, `nosniff` and the rest) and the `/guide` redirect itself. **Don't put it on a public
    address before that.**
  - The browser tests start the server build, and the a11y, keyboard, links, seo and security specs get their
    pages from a list of routes instead of reading `dist/`.
- Shop pages get a short `Cache-Control` (for example `public, max-age=0, s-maxage=30`). Cart, checkout,
  account and admin pages get `no-store`.
- On your computer, open both on `localhost`, not `127.0.0.1`: to a browser they are different sites, and the
  sign-in cookie stays behind.

**Done when:**

- [x] A product's price changed in the backend shows on its page on the next visit, with no rebuild.
- [x] Every page that worked before still does. `/products/nope/` and the other slug pages answer 404 with
      the normal page.
- [x] The page HTML and the browser's requests contain no list of promo codes.
- [x] Every page sends the CSP, HSTS and `frame-ancestors`, and the sitemap lists the same pages as before.
- [x] The full browser suite runs against the server build. CI runs the same command, but hasn't yet:
      nothing has been pushed.

## Step 2. Admin: products, stock, codes and bundles

- The admin signs in through `POST /auth/sign-in`. The passphrase on the screen goes.
- `AdminProducts`, `AdminInventory`, `AdminDiscounts` and `AdminBundles` call async functions in
  `src/lib/api/admin.ts` instead of `updateAdmin`, and show saving and error states.
- `AdminBundles` gets a builder: name, address, description, products with a variant and a quantity each, a
  live price check, a picture from the products' own, and draft or on sale.
- Old browser edits under `veraah:admin:v1` are dropped, without a notice: they were only a trial.

**Done when:**

- [x] Browser test: change a price in the admin, open the product in a fresh browser, and see it. The same
      for stock, a paused promo code (refused at the bag) and a bundle price.
- [x] Browser test: create a bundle from two products and put it on sale. It appears on `/bundles/` and in
      the sitemap, can be ordered, and the order takes each part from stock. (Not in search: that covers
      sets and tools only, and links to the bundles page.)
- [x] What the backend refuses is shown next to the field it is about.
- [x] A draft bundle answers 404 in the shop.

## Step 3. Admin: orders, customers, reviews and custom orders

- `AdminOrders`, `AdminCustomers`, `AdminReviews` and `AdminCustomOrders` read and write through
  `src/lib/api/admin.ts`. After this `src/stores/admin.ts` is deleted.

**Done when:**

- [x] Browser test: mark an order shipped. The shopper's tracking page shows it, with the tracking number.
- [x] Browser test: publish a review. It shows on the product page.
- [x] `src/stores/admin.ts` and the `veraah:admin:v1` key are gone.

## Step 4. Admin: settings

- Admin Settings becomes a form (`PUT /admin/settings`).
- Everything that shows a setting reads it on each request: the announcement bar, `TrustLine`, the footer,
  checkout and the returns page. `lib/policies.ts` and `lib/faq.ts` become functions that take the settings;
  today they write their text once, when the server starts.
- `src/lib/config.ts` no longer exports settings, and `store-config.ts` only holds the starting values.

**Done when:**

- [x] Browser test: change the free-shipping threshold. The announcement bar, bag drawer, bag page, checkout,
      shipping policy and FAQ show the new one, with no restart.
- [x] No page, layout or island imports a setting from `src/lib/config.ts`.

## Step 5. Checkout, orders, accounts and forms

- The bag and checkout show the browser's own sum at once, then the backend's (`POST /quote`), which wins.
- `POST /orders` replaces the browser's `createOrder`. "Placing an order" in `API.md` says what to do with
  each refusal.
- Order tracking, the account pages, sign-up, sign-in, the new-password page and the forms use their addresses
  in `API.md`.
- The browser's own order list (`veraah:mock-db:v1`) goes. `lastOrderStore` stays for the confirmation page.

**Done when:**

- [x] Browser test: two browsers try to buy the last one. One order succeeds, the other sees "sold out".
- [x] A paused or expired code is refused even if the browser thinks it works.
- [x] An order placed in one browser shows in the admin, and on order tracking in another browser.

## After this

- **Bundles in the shop menu.** They are only linked from the footer and search today.
- What the backend still needs, and what it needs from you:
  [`backend/NEEDED-FROM-YOU.md`](./backend/NEEDED-FROM-YOU.md).
- **Launch content** from [`LAUNCH-CONTENT.md`](./LAUNCH-CONTENT.md), then `PUBLIC_ALLOW_INDEXING=true` and
  the SEO and security checks again on the live site.
