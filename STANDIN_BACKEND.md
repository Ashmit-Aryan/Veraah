# Stand-in backend: making the frontend ready for a real backend

Today the shop has no backend. Products, prices, settings and promo codes are files inside the
website (`src/data`), and the admin saves its changes in the browser only (`veraah:admin:v1`), so
the shop never sees them. The goal of this work:

> **The admin writes to the backend, and the shop reads from the backend.** A price, stock count,
> setting or bundle changed in the admin shows on the site straight away.

We get there without the real backend. We build a **stand-in backend** inside this project (a
small server that keeps the shop's data in one file and answers requests), and move the admin and
the shop onto it. When the real backend exists, the site is pointed at its address instead
(`PUBLIC_API_URL`), and it must answer the same requests in the same shapes (Step 5).

## Status

| Step | What                                                          | Status                               |
| ---- | ------------------------------------------------------------- | ------------------------------------ |
| 0    | Trial run: render pages on each request                       | Done (findings below)                |
| 1    | Price and bundle rules take their data as inputs              | Done (branch `api-seam-data-inputs`) |
| 2    | Stand-in backend: a server with one data file and read routes | Not started                          |
| 3    | Admin writes and shop reads through the stand-in backend      | Not started                          |
| 4    | Checkout and orders go through the server                     | Not started                          |
| 5    | The request list (`API.md`) for whoever builds the backend    | Not started                          |
| 6    | Bundle builder in the admin                                   | Not started                          |

### Implemented

- **Step 0, the trial run.** Switching Astro to server rendering works, and every needed fix is
  known (listed under Step 3a). The trial branch was thrown away.
- **Step 1.** The cart total, shipping, the cash-on-delivery fee, promo codes, delivery dates and
  bundle prices no longer read `src/data` or the store config themselves. They are handed the
  data by the caller, and `getPricingRules()` in `src/lib/api/cart.ts` is the one place that
  supplies it.

### Not implemented yet

- Steps 2 to 6.
- The admin still saves to the browser only, and the shop still reads the files built into the
  site.
- Pages are still built once ahead of time, so a change needs a rebuild.
- Orders and stock still live in the shopper's browser.
- Admin Settings is still read-only.
- The policy and FAQ text still read the store config when the server starts (moved from Step 1
  to Step 3d, see there).
- Sign-in is still a demo, with the admin passphrase printed on screen.

## Rules for every step

- Each step is its own pull request from `main`, merged before the next one starts. Big steps are
  split (3a, 3b, ...).
- `npm run verify` and the full browser suite (`npm run test:e2e`) pass on every PR.
- New logic gets a unit test that fails when the logic breaks.
- Pages, layouts and islands only talk to `src/lib/api`. Only `src/lib/api` and
  `src/lib/config.ts` may import `src/data` (enforced by the lint rule
  `veraah/no-direct-data-import`).
- Every response the frontend receives is checked with its Zod schema from `src/lib/schemas.ts`
  in `src/lib/api`, so a broken backend shows a clear error instead of a broken page.

---

## Step 0. Trial run: render pages on each request (done)

**Why.** Pages are built once (`output: 'static'`). For an admin change to show at once, shop pages
must be rendered on each visit from the backend's data.

**What was tried.** On a throwaway branch: the Node adapter (`@astrojs/node`), `output: 'server'`,
then build, run and request pages.

**Findings.**

- Pages without a slug rendered fine: home, shop, cart, checkout, admin, `robots.txt`.
- The five slug pages (products, bundles, collections, journal, policies) returned errors. They
  read `Astro.props`, which is empty when a page renders on request. They need `Astro.params.slug`
  and a real 404 response (`/products/nope/` gave a 500 instead of a 404).
- The sitemap came out empty. It needs the list of pages from the API.
- The Content Security Policy arrived as a response header. But `public/_headers` (HSTS and
  `frame-ancestors`) only works on static hosts, so the server must send those headers itself.
- The browser tests start the site with `vite preview`, which only serves static files. They must
  start the server build instead (`node dist/server/entry.mjs`).
- Four test files (a11y, links, seo, security) list pages by reading `dist/`. They need a list of
  routes instead.
- Only checked by requesting pages from the command line. The browser suite was not run in server
  mode.

**Result.** Moderate cost, every fix known. These fixes are Step 3a.

## Step 1. Rules take their data as inputs (done)

**Why.** The price rules run in the shopper's browser (cart drawer, cart page, checkout). They used
to import the promo codes and shipping fees straight from the site's files, so a backend could
never change them. Now they are handed their data, and later that data comes from the backend.

**What was done.**

- `src/lib/pricing.ts`:
  - `calculateTotals({ items, ..., rules })` takes `rules: PricingRules`, which holds
    `{ discounts, shipping }`.
  - `evaluateDiscount(code, items, discounts, now?)` takes the promo codes.
  - `deliveryWindowLabel(date, method, shipping)` and `estimateDeliveryForPin(pin, shipping)` take
    the shipping settings.
  - `ShippingSettings` is a plain interface of the seven numbers the rules read.
  - `PAYMENTS` became `paymentOptions(codFee)`, so the fee note follows the setting.
- `src/lib/api/cart.ts`: the new `getPricingRules()` returns the codes and shipping settings.
  `validateDiscount` and `estimateDelivery` use it.
- `src/lib/api/catalog.ts`: `bundleVariants(bundle, catalogue)` and
  `bundleLine(bundle, catalogue, qty?)` take the catalogue (from `getProducts()`).
- Callers updated:
  - `StorefrontLayout`, `cart.astro`, `checkout.astro`, both bundle pages, admin Settings and
    `orders.ts`/`admin.ts` in `src/lib/api`.
  - The islands `CartPage` and `CheckoutForm` get `rules` as a prop. `CartDrawer` gets only
    `shipping`, so promo codes are not written into every page.
- `eslint.config.js`: `no-direct-data-import` now allows only `src/lib/api/`, `src/lib/config.ts`
  and tests. Before, it allowed all of `src/lib`.
- Tests: all existing tests pass the data in. A new test in `tests/pricing.test.ts`, "rules come
  from the caller", checks totals and codes follow the settings they are given.

**Acceptance criteria (all met).**

- [x] No file in `src/lib` outside `src/lib/api/` and `src/lib/config.ts` imports `src/data`. The
      lint rule fails if one does.
- [x] With a free-shipping threshold of ₹900 and a COD fee of ₹75 passed in, a ₹1,000 bag ships
      free and pays ₹75 for COD. Hard-coding the old values makes the test fail (mutation-checked).
- [x] A promo code that only exists in the passed-in list works, and one that only exists in the
      site's files does not.
- [x] The shop looks and works exactly as before: 178 unit tests and 131 browser tests pass.
- [x] The built home page contains no promo codes.

## Step 2. The stand-in backend

**Why.** The admin and the shop need one shared place to write and read. It has to be a server, not
the browser, or the admin's changes stay on the admin's computer.

**What to do.**

1. Add the Node adapter (`@astrojs/node`, pinned) so the project can run server code. Keep shop
   pages pre-built for now (`export const prerender = true` where needed); only the API routes run
   on the server. The full switch is Step 3a.
2. The store: one module, `src/server/store.ts`.
   - It reads and writes one JSON file (path from `STANDIN_DATA_FILE`, default
     `.data/store.json`, git-ignored).
   - On first use it is seeded from `src/data` (products, collections, bundles, discounts, reviews,
     store settings, admin demo data).
   - Writes go to a temporary file that is then renamed, so a crash never leaves half a file.
   - Every read is checked with the Zod schemas. A file that fails the check is kept aside and
     reseeded, the way the browser storage already does.
   - `shortcut:` it is one file in one process, with no locking between servers. It is a stand-in,
     replaced by the real backend.
3. Read routes in `src/pages/api/` (`export const prerender = false`), JSON in and out:
   - `GET /api/products`, `GET /api/products/[slug]`
   - `GET /api/collections`, `GET /api/collections/[slug]`
   - `GET /api/bundles`, `GET /api/bundles/[slug]`
   - `GET /api/settings`
   - `GET /api/pricing-rules`
   - `GET /api/reviews?product=slug`
   - Unknown slugs answer 404 with `{ "error": "..." }`.
4. One request helper, `src/lib/api/http.ts`:
   `request(path, schema, init?)`.
   - It builds the URL from `PUBLIC_API_URL`, falling back to this site's own `/api/`.
   - It parses the answer with the schema, and turns failures into one error type with a
     readable message.
5. Move the read functions in `src/lib/api` (`getProducts`, `getProduct`, `getBundles`,
   `getPricingRules`, and so on) from importing `src/data` to `request(...)`. Their names and
   return types do not change, so no page or island changes.
6. Test setup: unit tests use a temporary data file per test. The browser tests start the server
   build.

**Acceptance criteria.**

- [ ] `GET /api/products` returns every product, and the response passes `productSchema`.
- [ ] Editing `.data/store.json` by hand (for example a price) and calling `GET /api/products/...`
      returns the new value without a rebuild.
- [ ] Deleting the data file and starting again reseeds it from `src/data`.
- [ ] A corrupt data file is kept aside and reseeded; the server does not crash.
- [ ] `src/lib/api` read functions no longer import `src/data` (only the store's seed does).
- [ ] A wrong response shape from the server shows a clear error, tested with a broken fixture.
- [ ] `PUBLIC_API_URL` pointing at another address sends every request there (unit test).
- [ ] All existing unit and browser tests pass, and the shop looks the same.

## Step 3. Admin writes and shop reads through the stand-in backend

Split into four pull requests.

### 3a. Shop pages render on each request

**What to do.**

- Switch to `output: 'server'`.
- Fix the five slug pages: read `Astro.params.slug`, fetch through `src/lib/api`, and answer a real
  404 (`return new Response(null, { status: 404 })` or rewrite to the 404 page) for unknown slugs.
  Remove their `getStaticPaths`.
- Send `Cache-Control` with a short lifetime on shop pages (for example
  `public, max-age=0, s-maxage=30, stale-while-revalidate=60`) so pages stay fast but changes show
  within seconds. Keep `no-store` on cart, checkout, account and admin pages.
- Send HSTS and `frame-ancestors 'none'` from the server (middleware in `src/middleware.ts`),
  because `public/_headers` only works on static hosts. Keep the existing CSP.
- Sitemap: a route that builds the list of pages from the API (products, bundles, collections,
  journal, policies), with the same private-page filter as today.
- Tests: Playwright starts `node dist/server/entry.mjs`. The a11y, links, seo and security specs
  get their page list from one route list instead of reading `dist/`. Update CI to match.

**Acceptance criteria.**

- [ ] Every page that worked before returns 200 with the same content.
- [ ] `/products/nope/` (and the other slug pages) return 404 with the normal 404 page.
- [ ] A product's price changed in the data file shows on its page on the next visit, with no
      rebuild.
- [ ] Every page sends the CSP, HSTS and `frame-ancestors` headers (security spec).
- [ ] The sitemap lists the same pages as before.
- [ ] The full browser suite runs against the server build, locally and in CI.

### 3b. Catalogue admin: products, stock, discounts, bundle prices

**What to do.**

- Write routes under `src/pages/api/admin/`:
  - `PUT /api/admin/products/[slug]` (details, status, variant prices)
  - `POST /api/admin/products` (new draft)
  - `POST /api/admin/stock/[variantId]` (set a count; stores the change and a stock log line)
  - `PATCH /api/admin/discounts/[code]` (pause or resume)
  - `POST /api/admin/discounts` (new code)
  - `PUT /api/admin/bundles/[slug]/price`
- Each write is checked on the server with the same Zod schemas and rules the admin uses today
  (`productFormSchema`, `bundlePriceError`, `setStock`, `keptVariantPrices`), and answers with the
  saved record. A bad request answers 400 with field errors the form can show.
- Move the merge logic from the browser into the store: what `adminProducts`, `bundleView` and
  `stockOf` in `src/lib/admin.ts` do with `veraah:admin:v1` is done once on the server. The shop
  and the admin both read the merged result.
- Admin sign-in for the stand-in:
  - `POST /api/admin/session` with the passphrase from the `ADMIN_PASSPHRASE` environment
    variable sets an `HttpOnly`, `Secure`, `SameSite=Strict` cookie.
  - Every `/api/admin/*` route answers 401 without it, and refuses requests whose `Origin` is not
    the site's.
  - The passphrase is no longer printed on screen.
- Admin screens (`AdminProducts`, `AdminInventory`, `AdminDiscounts`, `AdminBundles`) call async
  functions in `src/lib/api/admin.ts` (`saveProduct`, `createDraft`, `setStock`,
  `setDiscountStatus`, `createDiscount`, `setBundlePrice`) instead of `updateAdmin`. They show
  saving and error states.
- On first load, old browser edits under `veraah:admin:v1` are dropped once, with a one-line notice.

**Acceptance criteria.**

- [ ] Browser test: change a product's price in the admin, open the product page in a fresh
      browser context, and see the new price. The same for stock ("Only 2 left" or sold out), a
      paused promo code (refused at the cart) and a bundle price.
- [ ] Each write route refuses bad input with 400 and field errors (unit tests per route).
- [ ] Without the admin cookie every `/api/admin/*` route answers 401; with a foreign `Origin` it
      answers 403.
- [ ] The existing stock rules still hold on the server, including the oversold recount test.
- [ ] No admin screen imports `updateAdmin` for these areas.

### 3c. Orders, customers, reviews, custom requests in the admin

**What to do.**

- Write routes:
  - `PATCH /api/admin/orders/[id]` (status, courier, tracking number, notes; uses `statusError`)
  - `PUT /api/admin/customers/[email]/note`
  - `PATCH /api/admin/reviews/[id]` (approve, hide)
  - `PATCH /api/admin/custom-requests/[id]` (status, quote, message)
- Read routes for the admin lists, so the admin no longer combines lists in the browser
  (`useAdminOrders`, `useAdminProducts`):
  - `GET /api/admin/orders`
  - `GET /api/admin/customers`
  - `GET /api/admin/reviews`
  - `GET /api/admin/custom-requests`
- `AdminOrders`, `AdminCustomers`, `AdminReviews` and `AdminCustomOrders` call these through
  `src/lib/api/admin.ts`. After this, `adminStore` and `updateAdmin` are deleted.

**Acceptance criteria.**

- [ ] Browser test: mark an order shipped in the admin. The shopper's order tracking page shows it
      shipped, with the tracking number.
- [ ] Browser test: approve a review in the admin. It shows on the product page.
- [ ] The existing order rules hold on the server (shipping needs a tracking number, only a paid
      order can be refunded).
- [ ] `src/stores/admin.ts` and the `veraah:admin:v1` key are gone.

### 3d. Settings editable from the admin

**What to do.**

- `GET /api/settings` (Step 2) and `PUT /api/admin/settings`, checked by a new `settingsSchema`
  that covers shipping, returns, GST and contact details, with sensible limits (fees ≥ 0, windows
  in whole days).
- Admin Settings becomes a form (`saveSettings`).
- Everything that shows a setting reads it at request time:
  - `getPricingRules()` builds from the settings record.
  - `lib/policies.ts` and `lib/faq.ts` become functions that take the settings, such as
    `policyPages(settings)` and `faqEntries(settings)`. Today they build their text once when the
    module loads, so under server rendering a fee change would never reach `/faq/` or
    `/policies/` until a restart.
  - The announcement bar, `TrustLine`, the footer, checkout and the returns page get settings
    from `getSettings()`.
  - The plain values `src/lib/config.ts` exports (such as `freeShippingThreshold`) are removed
    from shop code; `store-config.ts` keeps only the starting values the store is seeded with.

**Acceptance criteria.**

- [ ] Browser test: change the free-shipping threshold in admin Settings. The announcement bar, the
      cart drawer's progress bar, the cart page, checkout, the shipping policy and the FAQ answer
      all show the new value, with no restart.
- [ ] A bad setting (negative fee, empty return window) is refused with a field error.
- [ ] No shop page, layout or island imports a setting from `src/lib/config.ts` (lint or grep test).

## Step 4. Checkout and orders through the server

**Why.** Prices, stock and promo codes must be decided by the server. Today the browser works out
the total, and orders and stock live in the shopper's browser, so two shoppers can buy the last
item at once and a shopper could change their own total.

**What to do.**

- `POST /api/quote` with the bag, promo code, shipping and payment method. It returns the totals
  worked out on the server with `calculateTotals`. The cart and checkout show the browser's own
  calculation instantly as a preview, then show the server's quote. The server's figure wins.
- `POST /api/orders` replaces the browser's `createOrder`:
  - It re-prices every item (the existing `PriceChangedError` flow).
  - It checks and reserves stock in the shared store in one step (`reserveStock`).
  - It applies the promo code and saves the order.
  - It answers with the order, or with 409 and the price changes, or with 409 "sold out".
- `GET /api/orders/[id]?email=` for order tracking, and `GET /api/account/orders` for the account
  page (the stand-in matches by the demo account's email).
- Promo codes stop being sent to the browser. `validateDiscount` calls the server (`/api/quote`),
  and `getPricingRules()` for the browser returns only the shipping settings.
- Remove the browser order store (`veraah:mock-db:v1`). Keep `lastOrderStore` only for the
  confirmation page.
- `shortcut:` payment is still the demo (no money taken; the card ending 0002 still fails). The
  real backend adds a payment provider.

**Acceptance criteria.**

- [ ] Browser test: two separate browser contexts each try to buy the last unit. One order
      succeeds, and the other sees "sold out".
- [ ] Changing an item's `unitPrice` in browser storage does not change what the order costs
      (unit test on the route).
- [ ] A paused or expired code is refused by the server even if the browser thinks it is valid.
- [ ] An order placed in one browser shows in the admin's order list and on order tracking from
      another browser.
- [ ] The page HTML and the browser's requests contain no list of promo codes.

## Step 5. The request list: `API.md`

**Why.** Whoever builds the real backend needs one exact list of what the frontend asks for and
what it expects back.

**What to do.**

- Write `API.md`. For every route from Steps 2–4 it gives:
  - the method and path
  - who may call it (public, signed-in shopper, admin)
  - the request body
  - the response for each status code
  - the error shape
- The shapes come from the Zod schemas in `src/lib/schemas.ts` (and `settingsSchema`). Generate
  JSON Schema from them with Zod's `z.toJSONSchema()` into `api/schemas/*.json`, so the shapes
  cannot drift from the code.
- A contract test runs the frontend's `src/lib/api` functions against a server given by
  `PUBLIC_API_URL`. It runs against the stand-in today, and against the real backend later.
- State the rules the real backend must keep:
  - prices in whole rupees, GST included
  - dates as ISO strings, India time for calendar days
  - `HttpOnly` session cookies
  - the server re-prices and reserves stock
  - admin routes need an admin session

**Acceptance criteria.**

- [ ] Every route the frontend calls is in `API.md`. A test fails if `src/lib/api` calls a path
      that is not listed.
- [ ] The JSON schema files are generated from the Zod schemas, and CI fails if they are stale.
- [ ] The contract test passes against the stand-in backend.

## Step 6. Bundle builder in the admin

**Why.** Bundles should be as editable as products: create one, choose its products, set its
price, and see it in the shop.

**What to do.**

- Routes:
  - `POST /api/admin/bundles` (new)
  - `PUT /api/admin/bundles/[slug]` (edit)
  - `PATCH /api/admin/bundles/[slug]` (show or hide)
- Server checks:
  - a unique slug
  - at least two items
  - each item points at a real variant
  - the price is above ₹0 and below the items' combined price (`bundlePriceError`)
- `AdminBundles` gets a builder:
  - name, slug, description
  - pick products and a variant for each, with quantities
  - live price check
  - image chosen from the products' images
  - draft or live status
- The bundle pages, the bundles list, search and the sitemap read bundles from the API, so a new
  live bundle appears everywhere at once. A draft bundle is visible only in the admin.
- Stock: a bundle is available while every item has enough stock (the existing `bundleLine`
  rule), and buying one reserves each item.

**Acceptance criteria.**

- [ ] Browser test: create a bundle in the admin from two products, set a price, make it live. It
      appears on `/bundles/`, has its own page, can be added to the bag and ordered, and the order
      reduces each item's stock.
- [ ] A bundle priced at or above its items' combined price, or with fewer than two items, is
      refused with a field error.
- [ ] A draft bundle answers 404 in the shop.
- [ ] Editing a live bundle's items or price shows in the shop on the next visit.

---

## After Step 6 (not part of this plan)

- **Bundles in the shop menu.** Bundles are only linked from the footer and search today. Add them
  to the catalogue tabs, the collections page and the header.
- **The real backend**, built outside this project to the contract in `API.md`. It also needs:
  - a real database
  - real sign-in (server sessions for shoppers and the admin)
  - payments through a provider such as Razorpay
  - emails (order confirmation, shipping updates, gift cards)
- **Connect the shop** by setting `PUBLIC_API_URL` and running the contract test and the browser
  suite against it.
- **Launch content** from `LAUNCH-CONTENT.md`.
- **Go live**:
  - a host that runs the server build
  - `PUBLIC_ALLOW_INDEXING=true`
  - the admin turned on behind the real sign-in
  - SEO and security checks re-run on the live site
