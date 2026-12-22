# Veraah

Veraah is a premium, reusable press-on nail brand. This repository holds the static storefront built with **Astro 7 + React islands + Tailwind CSS v4**, and the backend it is going to use, in [`backend/`](./backend/README.md). The pages aren't connected to it yet, so for now they run on typed mock data; [`STANDIN_BACKEND.md`](./STANDIN_BACKEND.md) is the plan for connecting them.

> **Approved plan:** [`PLAN.md`](./PLAN.md) (milestones a–g, then Phase 2 h, then the demo admin i).  
> **Read-only reference:** `./veraah` contains the original 41 Stitch HTML exports and 5 brand PNGs. It is never modified, formatted, linted or scanned by Tailwind. No Stitch HTML is copied as-is.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to `main`: `npm run verify` (type check, lint, Prettier, unit tests, build) and then the Playwright browser tests in `e2e/` (buy a set on desktop and a 390 px phone, declined card and retry, cash on delivery with express shipping, search, empty states). A failed run uploads the Playwright report and traces as an artifact. To make it block merging, turn on branch protection for `main` and require the **CI / Verify and browser tests** check.

## Current state — milestone (h) complete: catalogue views, gift cards, bundles, journal, care guide, lookbook, reviews, custom orders, order tracking, wishlist and returns

Milestone (a) foundations are complete and committed (`1cf8ada`): Astro 7 + React + Tailwind v4, full token layer in `src/styles/global.css`, local Fontsource imports, strict TS/ESLint/Prettier/`astro check`/Vitest, Zod schemas, storage helpers and local placeholder brand assets.

Milestone (b) is implemented on top:

- **Indexing flag (follow-up 1):** `PUBLIC_ALLOW_INDEXING` defaults to `false`. While it is `false`, **every page** emits `<meta name="robots" content="noindex, nofollow">`, `robots.txt` responds with `User-agent: *` / `Disallow: /` and the sitemap is left empty. Set `PUBLIC_ALLOW_INDEXING=true` to behave as the milestone (a) setup: public pages are indexable, private/utility routes (`PRIVATE_PATHS` in `src/lib/private-paths.mjs`) stay `noindex`, are excluded from the sitemap, and `robots.txt` lists the private disallows plus the sitemap URL. See [Indexing flag](#indexing-flag-public_allow_indexing).
- **Layouts:** `BaseLayout` (document shell, SEO/canonical/OG, skip link, scroll reveal, robots computation, global `ToastHost`), `StorefrontLayout` (AnnouncementBar + Navbar + `<main id="main">` + Footer + CartDrawer), `FocusedLayout` (MinimalHeader + minimal footer for checkout/confirmation/auth/maintenance), `AdminLayout` (Oxblood desktop sidebar, mobile top bar + bottom nav, noindex).
- **Shell components:** `AnnouncementBar.astro` (Oxblood, `text-announce`), `Navbar.astro` (sticky Parchment + Gold hairline, exact five links **Shop · Collections · Sizing guide · Journal · About** with active underline), `MinimalHeader.astro`, `Footer.astro` (full Oxblood footer with four link columns, newsletter mini-form, gold Instagram glyph, `@veraahh`, payment marks and legal row; minimal variant for focused flows), `PageStub.astro` and `ProductCard.astro`.
- **Islands (`src/components/islands/`):** `HeaderActions.tsx` (`client:load`; search/account/wishlist links + bag button with live count badge), `MobileMenu.tsx` (`client:load`; focus-trapped full-height Oxblood dialog, Escape, scroll lock, focus return), `CartDrawer.tsx` (`client:load`; 420px right slide-in / full-width mobile, free-shipping progress, line items with 44px steppers, empty state, subtotal + Checkout/View bag), `ToastHost.tsx` (`client:load`; polite live region, 3.5s auto-dismiss, hydrates persisted stores), `NewsletterForm.tsx` (`client:visible`; validated email, loading/success/error), `Modal.tsx`, `ProductCard.tsx` + `AddToBagButton.tsx` + `WishlistButton.tsx` parity controls, and `StyleguideDemos.tsx`.
- **Dialog contract (`useDialog.ts`):** focus moved into the panel, Tab trapped, Escape closes, body scroll locked (ref-counted), focus returned to the trigger; shared by MobileMenu, CartDrawer and Modal.
- **UI primitives (`src/components/ui/`, Astro, zero JS):** `Button`, `IconButton`, `Badge`, `Tag`, `Price`, `RatingStars`, `Eyebrow`, `SectionHeading`, `Field`, `Input`, `Select`, `Textarea`, `Checkbox`, `Radio`, `Chip`, `Container`, `Hairline`, `Divider`, `Logo`, `WaxSeal`, `Skeleton`, `EmptyState`, `Breadcrumbs`, `Pagination`, `StepNumber`, `TrustLine`, `AccordionItem`, `Prose`, `InstagramIcon` (custom brand glyph) and `PaymentMarks`.
- **Stores (`src/stores/`):** `persist.ts` (`persistedAtom` + `hydrateStores`; late-loaded store modules hydrate themselves instead of overwriting persisted data), `cart.ts` (line items, count, subtotal, add/setQty/remove/clear), `wishlist.ts` (persisted slugs, toggle, count), `ui.ts` (drawers, mobile menu, toast).
- **Mock API boundary (`src/lib/api/`):** `subscribeNewsletter` and `sampleProducts` (from `src/data/sample-products.ts` + `src/lib/product-card.ts`) for the milestone (b) card specimens; `src/lib/config.ts` is the typed gateway for `store-config`, navigation, footer columns, private paths and the indexing flag.
- **Phase 1 routing stubs:** `/shop/`, `/collections/`, `/collections/[slug]/` (3 collections), `/products/[slug]/` (10 catalogue products), `/search/`, `/sizing-guide/`, `/guide/apply-and-remove/`, `/about/`, `/contact/`, `/faq/`, `/cart/`, `/checkout/` (FocusedLayout), `/order-confirmation/`, `/account/login/`, `/account/`, `/account/orders/`, `/policies/`, `/policies/[slug]/` (4 policies), `/wishlist/`, `/track-order/`, `/journal/`, `/bundles/`, `/gift-cards/`, `/lookbook/`, `/maintenance/`, `/404`, `/admin/` + `/admin/products/`, `/admin/inventory/`, `/admin/orders/` (AdminLayout; working demo screens since milestone i).
- **Styleguide** (`/styleguide/`) extended to specimen the shell, all primitives, Astro + React ProductCard parity, and interactive drawers/toasts/modal.
- **Tests:** 76 Vitest tests across 13 files (pricing and promo rules, order creation and the declined card, search, format helpers, Zod schemas, robots/route helpers, URL-safe storage, cart/wishlist/UI stores incl. stock caps and persisted-store hydration ordering, product card helpers, catalogue data + `getProducts`, and a jsdom test that dialogs keep focus across re-renders).

Milestone (h) part 4 adds the after-purchase pages:

- **Order tracking** (`/track-order/`): order number plus the email used, then the order's status, expected arrival, progress steps and items. The number alone is not enough (`findOrder` in `src/lib/account.ts`). The confirmation page links here with the number filled in; the email is never put in the URL. Orders live in the browser they were placed in (mock database), so the "not found" message says so and points to the contact page.
- **Wishlist** (`/wishlist/`): the saved sets at today's catalogue prices and badges, using the same product card as the shop. The heart removes a set, and Add to bag works as everywhere else. Empty state links to the shop.
- **Returns** (`/returns/`): order number, email, which set, reason, and exchange or refund. It confirms with a `#RET-…` reference and the pickup window from the store config. The details are typed in rather than picked from this browser's orders, so it works from any device. The account order page's "Request a return" opens it with the number filled in. Footer Help links: Start a return, Track order.
- **Not built, on purpose:** saved sizes and addresses in the account. Without a backend they would only live in one browser, and they would keep personal data on the device. A separate "Move to bag" button is also left out: Add to bag on the wishlist card does the job, and the set stays saved.
- Tests: `tests/account.test.ts` (lookup needs the right email; return form messages) and `e2e/tracking-wishlist-returns.spec.ts`.

Milestone (h) part 3 adds reviews and custom orders:

- **Ratings come only from review records.** The invented `rating` and `reviewCount` fields are gone from the products. Stars on product pages, the `/reviews/` summary, Home's "Worn & loved" quotes and the product's search-engine rating (`aggregateRating`) are all computed from `getReviews()` in `src/lib/api/reviews.ts`. A product or page with no reviews claims no rating.
- **Seeded reviews are demo content.** The six reviews in `src/data/reviews.ts` are marked `demo: true` and are dropped when `PUBLIC_ALLOW_INDEXING=true`. **Before launch:** if you open the shop to real customers with indexing still off, the demo reviews will show. Turn indexing on, or delete the seeds.
- **The demo admin is left out of the live site.** With `PUBLIC_ALLOW_INDEXING=true`, every `/admin/` page shows only "The admin is not part of the live site yet": the demo's passphrase is printed on screen and its orders and customers are made up. The real admin needs a backend.
- `/reviews/`: rating summary and distribution, every review, and a "Write a review" form. The form validates and thanks the customer. Nothing is stored or published, because moderation needs a backend (admin, milestone i).
- `/custom-order/`: a one-page request form covering sizes, design, budget, an optional event date (today or later, in India's time zone), name, email and an optional WhatsApp number. It confirms with a `#CUS-…` reference. There are no photo uploads, since there is no server to receive them: the confirmation asks the customer to reply to our email with photos.
- Footer links to both pages. The privacy policy lists what the two forms collect.
- Trimmed from the plan, on purpose: review filters (by rating, photos or product) and photo uploads, and the four-step custom-order wizard.
- Tests: `tests/reviews.test.ts` (the launch gate, the empty summary, `aggregateRating`, the custom-order parser) and `e2e/reviews-custom-order.spec.ts`.

Milestone (h) part 2 adds the editorial pages:

- **Journal:** a Markdown content collection (`src/content.config.ts`, posts in `src/content/journal/`, three draft posts). `/journal/` shows the newest post large, then the rest. `/journal/[slug]/` has the post, its read time, the sets it mentions (`relatedProducts` in the frontmatter; a missing slug fails the build), two "Read next" posts (same category first) and Article structured data.
- **Care guide** (`/care-guide/`): four illustrated care steps from `CARE_STEPS` in `src/lib/guide.ts`, linked from the application guide.
- **Lookbook** (`/lookbook/`): six looks (`src/data/lookbook.ts`, served by `getLooks()`) in a masonry grid; each look links to the set it wears.
- Trimmed from the plan, on purpose: the lookbook pop-up (each look links to its product page instead), the Journal category chips (a filter over three posts adds nothing) and a second newsletter form on articles (the footer already has one on every page). Post covers and looks reuse the placeholder product art until real photography arrives.
- Tests: `e2e/journal-lookbook-care.spec.ts`, and the Article structured-data check in `e2e/seo.spec.ts`.

Milestone (h) part 1 starts the Phase 2 storefront:

- **`/new-arrivals/`, `/bestsellers/`, `/sale/`:** the shop grid with only that view's sets (filters and sort still work). Chips link the views and Shop together; the current one is marked.
- **`/gift-cards/`:** `GiftCardForm` with ₹500, ₹1,000, ₹2,000, ₹3,500 or a custom whole amount up to ₹10,000, recipient, a note and a delivery date from today in India, with a live preview. Each card is its own bag line. Gift cards ship free, and promo codes neither discount them nor count them towards a minimum order (before this, VERAAH10 would have taken ₹1,000 off a ₹10,000 card). Rules in `src/lib/gift-card.ts`.
- **`/bundles/` and `/bundles/[slug]/`:** The Bridal Trio, Evening Duo and Soft Atelier Duo (`src/data/bundles.ts`). Each set comes as a 24-nail full set at its featured fit. The crossed-out price and "You save" are worked out from the current set prices. A bundle is one bag line; checkout prices it from the catalogue and counts every set inside it against the same stock as single sets, so bundles can't oversell a set.
- Tests: `tests/gift-card.test.ts`, bundle and stock cases in `tests/orders.test.ts`, and `e2e/gifts-bundles.spec.ts` (a custom gift card and a bundle bought end to end, the three catalogue views).
- **Bundle savings differ from the plan:** at today's set prices The Bridal Trio saves ₹747 (plan: ₹450), Evening Duo ₹398 (plan: ₹250) and Soft Atelier Duo ₹398 (plan: ₹200). Bundle prices are as planned; confirm them or the savings.
- New arrivals, Bestsellers and Sale open with an Oxblood banner; bundle pages get the same sticky add-to-bag bar on phones as product pages (`StickyAddToBag` now takes its button as children).
- Not built: reordering bundles or gift cards from order history (they are skipped, as before).

Milestone (g) part 3 is a performance pass. Lighthouse (mobile, Lighthouse 13, built site), before → after:

| Page     | Performance     | Largest paint       | Layout shift  |
| -------- | --------------- | ------------------- | ------------- |
| Home     | 100 → 100       | 1.8 s → 1.9 s       | 0 → 0         |
| Shop     | 99 → 100        | 2.0 s → 1.1 s       | 0 → 0         |
| Product  | 100 or 91 → 100 | up to 1.5 s → 1.0 s | 0 or 0.20 → 0 |
| Checkout | 97 → 96         | 2.6 s → 2.7 s       | 0 → 0         |

- **Fonts:** on a phone the product-page breadcrumbs wrapped to two lines in the fallback font, so the page jumped 44 px when the web font arrived (CLS 0.20 on some loads). Fonts now use Astro's Fonts API with size-matched fallbacks; `e2e/performance.spec.ts` blocks the fonts and checks nothing on the first screen moves.
- **Images:** the first row of the shop and search grids loads first (`fetchpriority="high"`, not lazy); the rest stay lazy. Home and product pages already did this.
- **Checked and left alone:** putting the CSS inside each page made pages 48 KB heavier with no reliable gain; the React runtime (about 40 KB Lighthouse calls "unused") is needed by every interactive part; Checkout's largest paint is text that appears once its form loads, and it is a private page.
- With `PUBLIC_ALLOW_INDEXING=true` (launch), SEO is 100 on Home, Shop and product pages. Checkout scores 66 by design: it is `noindex`. Accessibility is 100 after part 2.

Milestone (g) part 2 is an accessibility and motion pass, checked by browser tests on every built page at phone and desktop sizes:

- `e2e/a11y.spec.ts` runs axe (WCAG 2.2 AA plus best practice) on every page and allows no issues at all. Fixes: "Add to bag" buttons now announce their visible words first, then the product (WCAG 2.5.3 Label in Name), the announcement bar is a landmark, and the sizing guide and product grids have the headings screen readers navigate by.
- `e2e/keyboard.spec.ts`: no console errors or hydration warnings on any page; every Tab stop shows a focus ring; every tap target on a phone is at least 44 px (FAQ "All" chip widened); the skip link comes first; the bag drawer and mobile menu keep focus inside, close on Escape and hand focus back.
- With "reduce motion" switched on, every section shows at once and nothing animates; otherwise sections fade in as they scroll into view and product images zoom gently on hover.

Milestone (g) part 1 adds search-engine data and security hardening (details in [SECURITY.md](SECURITY.md)):

- **Structured data** from `src/lib/seo.ts`: Organization and WebSite (with search box) on the home page, Product on product pages, BreadcrumbList wherever breadcrumbs show, FAQPage on `/faq/`. Product pages get a fuller search snippet built from their own facts. `e2e/seo.spec.ts` checks every built page for a unique title, a description, a canonical link, a share image and JSON-LD that parses.
- **Content Security Policy** on every page: scripts and styles only from this site or by exact hash, no `eval`, no plugins. The two inline layout scripts live in `src/lib/inline-scripts.mjs` so their hashes are computed, not copied. `e2e/security.spec.ts` opens every built page and fails on any blocked script. `public/_headers` adds HSTS and `frame-ancestors 'none'` for Cloudflare Pages.
- **Scanning:** CodeQL on every pull request, `npm audit` (high and critical) in CI, Dependabot for npm and Actions with a 7-day cooldown, and `/.well-known/security.txt` for reporting problems.
- **Privacy:** signing out now leaves nothing about the shopper in the browser.

Milestone (f) part 1 replaces five stubs with real content pages (no forms yet; contact, FAQ and the account pages are parts 2 and 3):

- **`/sizing-guide/`**: three illustrated measuring steps, the 0 to 9 size chart, a between-sizes tip and an "Add sizing kit" button that opens the bag. Data: `src/lib/sizing.ts`.
- **`/guide/apply-and-remove/`**: six apply and six remove steps, a video placeholder, the instruction card and links to care and tools. Data: `src/lib/guide.ts`.
- **`/about/`**: swan header, pull quotes, three values, a note from the atelier and a closing wax-seal band.
- **`/policies/`** and **`/policies/[slug]/`**: four policies with a contents list that jumps to each section. They are written in `src/lib/policies.ts` from the store config, so fees, windows and delivery times always match checkout; a test checks this. (`PLAN.md` suggested Markdown files; code was chosen so numbers cannot drift. Moving to Markdown later is straightforward.)
- `/404` and `/maintenance/` were already styled and are unchanged.
- **Draft copy for the business to confirm:** every step, value and policy sentence, the size widths in millimetres, and the note from the atelier. The privacy and terms pages also need a lawyer's review.

Milestone (e) adds the purchase flow (all mock data, nothing leaves the browser):

- **Search** (`/search/`): `?q=` and `?sort=` in the URL, 200 ms debounce, recent searches (max 5) and popular chips, empty state with collection suggestions. Matching is pure (`src/lib/search.ts`): every word must match by prefix, name matches rank first, "tips" finds "tip".
- **Bag drawer and `/cart/`**: shared 44 px quantity stepper, free-shipping bar, promo code, PIN delivery estimate, summary, "You may also like", empty states.
- **`/checkout/`** (focused layout): contact, address, standard/express shipping, UPI / card / wallet / COD, inline validation, processing state, failed payment with Retry (card ending **0002** is declined), collapsible mobile summary and sticky Place order bar. Card number, expiry and CVC live only in component state and are never stored; only the last four digits reach the order.
- **`/order-confirmation/`**: reads the last order from storage; a direct visit shows an empty fallback.
- **Rules in one place:** `src/lib/pricing.ts` (pure, tested) covers promo codes (`VERAAH10`, `VELVET250`, paused `BRIDAL20`; data in `src/data/discounts.ts`), shipping (₹79 under ₹1,499, free above, express ₹149, gift cards ship free), the ₹50 COD fee and totals. `createOrder` (`src/lib/api/orders.ts`) recomputes totals from the items, numbers orders from VRH-2049 and saves them to `veraah:mock-db:v1`.
- Orders are priced from the catalog, not from the saved bag: a changed price asks the shopper to review the new total, and sold-out lines are refused. The confirmation page shows an order for one hour, and dates use India time.
- Not built yet: gift-card and bundle lines (only variant lines can be added today), order history and tracking (milestone f/h), real "Sign in" on checkout.

Milestone (f) part 2 adds the contact form and the FAQ:

- **`/contact/`**: `ContactForm` checks name, email, an optional order number (`VRH-2048` form) and a message, with an error beside each field, focus on the first mistake, and a "Note received" card. It is a mock: nothing is sent or stored (`submitContactForm`). Side panel: support email, Instagram and quick links.
- **`/faq/`**: `FaqExplorer` with search, five category chips (Sizing, Application, Shipping, Returns, Care) and native accordions. Category and search live in the URL (`/faq/?category=returns`), so a filtered view can be shared. Questions are in `src/lib/faq.ts`; fees, times and windows are written from the store config and a test checks them. (`PLAN.md` suggested Markdown files; code was chosen so numbers cannot drift.)
- **Draft copy to confirm:** all 20 answers, and the contact page wording.

Milestone (f) part 3 adds the account pages (mock sign-in, nothing leaves the browser):

- `/account/login/` signs in, creates an account or resets a password (`?mode=signin|signup|reset`). Any valid email with a password of 8+ characters works and no password is stored. After signing in you go to `?redirect=` when it is a plain path on this site (`src/lib/redirect.ts` rejects `//host`, `https://…`, `javascript:` and the sign-in page itself), otherwise `/account/`.
- `/account/` and `/account/orders/` send signed-out visitors to sign in and bring them back. Order history shows only orders placed with the signed-in email, with delivery address, payment, progress, a downloadable receipt (an HTML file built in the browser, with every typed value escaped; it is not a GST tax invoice, which needs the business's GSTIN), Reorder (current prices and stock) and a return link.
- Saved sizes, address book and the return form (`/account/saved/`, `/account/returns/`) arrive with milestone (h); until then "Request a return" goes to the contact form.

Milestone (d) adds the catalogue pages:

- **`/shop/`** (+ `?category=tools`) uses the `CatalogExplorer` island: shape, length, colour, finish and price filters, sort, load more, a sticky desktop filter rail and a mobile bottom sheet. Filters, sort and category live in the URL query so reload and shared links restore them. Filtering is pure (`src/lib/catalog-filter.ts`) and tested.
- **`/collections/`** and **`/collections/[slug]/`** (3 collections): banner, the same explorer limited to that collection, and a craftsmanship note.
- **`/products/[slug]/`** (10 products): shape / length / size chips, quantity, Add to bag (opens the drawer + toast), wishlist, Notify me for sold-out variants, a mobile sticky Add to bag bar, four accordions, Complete the look (tools), You may also like, breadcrumbs and Product JSON-LD. Tools get a simplified panel (groups with one option are hidden).
- Not built yet: a multi-image gallery (each product has one placeholder image), the reviews block (reviews arrive with milestone h) and loading skeletons (data is synchronous).

Milestone (c) adds the full Home page (`src/pages/index.astro`) with the 12 sections in order: announcement bar, navbar, split hero, 3 collection tiles, 4 bestsellers, Oxblood brand-story band, Blush apply strip, sizing teaser, testimonials, 6-tile Instagram grid, newsletter band and footer. Sections live in `src/components/sections/`. Data: `src/data/products.ts` (6 sets + 4 tools; variants generated from shapes × lengths × sizes), `collections.ts`, `testimonials.ts`, `instagram.ts`, served through `getProducts`, `getCollections`, `getTestimonials` and `getInstagramTiles` in `src/lib/api`. Product and collection art are generated SVG placeholders in `public/images/`; hero, sizing and Instagram imagery use the brand PNGs through `astro:assets`. Copy flagged as draft still needs business confirmation: the 10% newsletter offer, the Atelier Keepsake made-to-order dispatch wording, and the sizing-kit "credited back" offer (left out of the sizing teaser until confirmed).

Milestone (i) is complete: a **demo admin** at `/admin/`.

- Dashboard: takings, orders and average order for the last 7 or 30 days, a daily chart, low stock, recent orders and best sellers.
- Products: search, "New set" drafts, and an editor for name, description, price, collection, publishing, search-engine fields and per-variant prices.
- Inventory: every variant with − / + stock, a low-stock filter and a change log.
- Orders: status tabs with counts, search, a date filter, status, tracking (with a demo label), refund after a confirmation, and internal notes.
- Limits: the passphrase gate is printed on screen (`veraah-demo`) and keeps nobody out. Edits are saved in this browser only (`veraah:admin:v1`) and never reach the shop. It shows 8 demo orders plus orders placed in this browser. Stock is catalogue stock less units sold in this browser, plus the admin's changes.
- Part 2: **Customers** (built from orders: spend, sizes ordered, team notes), **Discounts** (pause or resume, create a code with checks), **Custom orders** (read a request, send a quote), **Reviews** (publish, hide, reply; filter by status, rating and product), and a phone "More" menu.
- Part 2 limits: custom requests and waiting reviews are demo records, because the shop's forms store nothing. Codes created or paused here don't change checkout.
- **Bundles:** set each bundle's price, kept under its parts bought alone; the saving is worked out again. Like every admin edit it stays in this browser, and the shop charges `src/data/bundles.ts` until a backend exists, which is also when new bundles can be added.
- Part 3: **Content** and **Settings** are read-only. They show the journal posts, FAQ counts, the announcement, and the store's shipping, payment, tax, return and order settings, each with the file to edit, because these live in the code and a browser-only editor would change nothing. Team accounts and emails wait for a backend, as do saved sizes and addresses.

## Requirements

- Node.js **≥ 22.23.4** (see `.nvmrc`; developed on v26.15.0)
- npm ≥ 9.6.5 (developed on 11.21.3)

## Run it

```bash
npm install          # installs pinned dependencies from package-lock.json
cp .env.example .env # optional — indexing defaults to off; set PUBLIC_SITE_URL if needed
npm run dev          # Astro dev server (http://localhost:4321)
npm run build        # static production build into dist/
npm run preview      # serve the production build locally
```

Open `http://localhost:4321/styleguide/` for the design-system specimen page.

### Scripts

| Script                 | What it does                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Start the Astro dev server                                                                                                  |
| `npm run build`        | Static production build → `dist/`                                                                                           |
| `npm run preview`      | Preview the built `dist/`                                                                                                   |
| `npm run check`        | `astro check` (TypeScript + Astro diagnostics)                                                                              |
| `npm run lint`         | ESLint over the repository (includes custom guardrails)                                                                     |
| `npm run format`       | Prettier write across the repository                                                                                        |
| `npm run format:check` | Prettier check only                                                                                                         |
| `npm test`             | Vitest unit tests (single run)                                                                                              |
| `npm run test:e2e`     | Playwright browser tests against the built site (run `npm run build` first; `PW_CHANNEL=chrome` uses your installed Chrome) |
| `npm run verify`       | `check` → `lint` → `format:check` → `test` → `build` in sequence                                                            |

## Environment

| Variable                | Default             | Used for                                                                                         |
| ----------------------- | ------------------- | ------------------------------------------------------------------------------------------------ |
| `PUBLIC_SITE_URL`       | `https://veraah.in` | `site` in `astro.config.mjs` (canonical URLs, Open Graph URLs, sitemap).                         |
| `PUBLIC_ALLOW_INDEXING` | `false`             | Master search-engine switch. `false` → noindex everywhere + `Disallow: /`; `true` → public site. |

`astro.config.mjs` reads `.env` when present. If you change the production domain, also update the `start_url`/scope assumptions in `public/site.webmanifest` as needed; `robots.txt` reads `PUBLIC_SITE_URL` automatically at build time.

### Indexing flag (`PUBLIC_ALLOW_INDEXING`)

- **Default (`false` or unset):** every page (including Home, Shop, About, styleguide) emits `<meta name="robots" content="noindex, nofollow">`, the generated `/robots.txt` is exactly `User-agent: *` + `Disallow: /`, and the sitemap filter drops every URL (so no `sitemap-index.xml` is emitted).
- **`true`:** public pages omit the robots meta and are indexable; private/transactional paths listed in `PRIVATE_PATHS` (`src/lib/config.ts`, kept in sync with `astro.config.mjs`) stay `noindex`, are excluded from the sitemap, and `/robots.txt` allows `/`, disallows those paths and advertises `/sitemap-index.xml`.
- **Where it applies:** `astro.config.mjs` (sitemap filter), `src/lib/config.ts` (`allowIndexing`), `src/layouts/BaseLayout.astro` (robots meta) and `src/pages/robots.txt.ts` (endpoint). Rebuild after changing the flag — it is read at build time.

## Tech notes and pinning decisions

- **TypeScript is pinned to 6.0.3, not 7.x.** `@astrojs/check@0.9.12` declares a peer range of `^5.0.0 || ^6.0.0` and `typescript-eslint@8.76.0` declares `>=4.8.4 <6.1.0`; neither accepts TypeScript 7. 6.0.3 is the latest stable 6.x and works with `astro check`, ESLint and Prettier together.
- **`eslint-plugin-jsx-a11y-x@0.2.1`** is used in place of `eslint-plugin-jsx-a11y`, whose latest release (6.10.2) only supports ESLint ≤ 9; `jsx-a11y-x` supports ESLint 9 and 10.
- **One Zod install:** `zod@4.6.7` is a single direct dependency and is deduped across Astro and the sitemap integration. `astro/zod` re-exports the same Zod 4 API from Astro's deduped copy; application code should import from `zod` directly.
- **Tailwind v4 source scoping:** `global.css` uses `@import 'tailwindcss' source(none)` with explicit `@source` entries for `src/pages`, `src/layouts`, `src/components`, `src/lib` and `src/stores`, so `./veraah` is never scanned.
- **Fonts:** the Fontsource packages only supply the `.woff2` files. Astro's Fonts API (`fonts` in `astro.config.mjs`, `<Font>` in `BaseLayout`) serves them, preloads Jost 400 and Cormorant 500, and generates fallback fonts sized to match, so text doesn't move when the real font arrives.
- **Icons:** Lucide (`lucide-react@1.93.0`, the current release at setup; newer than the plan's 1.92.0) is imported only through `src/lib/icons.ts`. No Instagram glyph is exported by Lucide — brand glyphs are custom SVG in components.
- **Colour literals:** raw colours exist only in `src/styles/global.css` (and static assets such as `public/illustrations/*.svg`, `public/favicon.svg`, `public/site.webmanifest`). The styleguide shows token names and utilities, never raw hex values.

## Palette & tokens reference

Hex values below mirror `src/styles/global.css` for quick reference; edit tokens there, not here.

| Token                    | Value     | Role                                                 |
| ------------------------ | --------- | ---------------------------------------------------- |
| `--color-deep-oxblood`   | `#3F070C` | Hero, brand story, footer surfaces                   |
| `--color-burgundy`       | `#6E1B2B` | Logo, headings, primary actions, prices, focus rings |
| `--color-rose-wax`       | `#8E2F36` | Sale badges, hover, wax-seal fills                   |
| `--color-parchment`      | `#F6EEE2` | Page background, inverse text                        |
| `--color-ivory`          | `#FCF8F1` | Cards, inputs, light surfaces                        |
| `--color-blush-mauve`    | `#D8C2CA` | Borders, muted text on dark, soft accents            |
| `--color-lavender-mist`  | `#B9AACB` | New badges, focus halos, accents                     |
| `--color-champagne-gold` | `#C4A672` | Hairlines, ornaments, labels/links on dark only      |
| `--color-charcoal`       | `#2B2627` | Body text                                            |
| `--color-charcoal-muted` | `#5E5758` | Hints and muted metadata                             |
| `--color-success`        | `#4F6B4A` | In-stock and success states                          |
| `--color-error`          | `#A3262F` | Invalid fields and failure states                    |

Semantic aliases (`bg`, `surface`, `surface-soft`, `surface-dark`, `text`, `text-muted`, `text-on-dark`, `text-muted-on-dark`, `primary`, `primary-hover`, `on-primary`, `accent-soft`, `hairline`, `border`, `sale`) are also defined in `@theme` and demonstrated on `/styleguide/`.

Fonts: **Cormorant Garamond** for display/headings/wordmark, **Jost** for body and labels. Type scale includes mobile base values and `sm:` desktop values for display, h1, h2 and h3.

## Central configuration — `src/data/store-config.ts`

Edit these in one place:

- **Brand placeholders:** `Veraah Atelier`, `@veraahh`, `care@veraah.in`, currency `INR`, locale `en-IN`.
- **Site:** default title/description, OG image `/og-default.jpg`, URL from `PUBLIC_SITE_URL` (fallback `https://veraah.in`).
- **Shipping policy:** free-shipping threshold **₹1,499**, standard fee **₹79**, express fee **₹149**, COD fee **₹50**, dispatch window **48 hours**, standard ETA **3–5 business days**, express ETA **1–2 business days**.
- **Returns policy:** return/exchange window **7 days**, damaged-in-transit report window **48 hours**, refund timeline, pickup window.
- **Taxes:** GST **18%**, prices GST-inclusive; no tax line at checkout.
- **Order references:** prefixes `VRH`, `RET`, `CUS`, `INV`, max line quantity 10.

These are working policy placeholders for the mock storefront and need business/legal sign-off before launch.

## Placeholder assets

Reusable brand assets copied unchanged from the export (read-only source) into `src/assets/brand/`:

| File                     | Source                                       | Notes                              |
| ------------------------ | -------------------------------------------- | ---------------------------------- |
| `ve-monogram.png`        | `veraah_2cab66.png`                          | VE monogram reference              |
| `editorial-wax-seal.png` | `v_e_r_a_a_h_32170d.png`                     | Editorial wax seal + wordmark card |
| `floral-frame.png`       | `gemini_generated_image_nbvm…420c8d.png`     | Floral frame ornament              |
| `swan-painting.png`      | `gemini_generated_image_w6te…68be3b.png`     | Swan painting art                  |
| `instruction-card.png`   | `veraah_application_instructions…aeaefd.png` | Application instructions card      |

Derived/generated assets (all local, no remote Stitch image URLs):

- `public/favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` — VE monogram app icon based on the export monogram.
- `public/og-default.jpg` — 1200×630 crop of the editorial wax-seal photo.
- `public/illustrations/wax-seal-rose.svg`, `floral-flourish.svg`, `apply/step-01…06`, `remove/step-01…06`, `sizing/step-01…03`, `care/*`, `empty/*` — original line-illustration placeholders in the brand palette.

The two milestone (b) specimen sets in `src/data/sample-products.ts` re-use these local placeholder illustrations. The swap checklist for real product photography arrives with the catalogue milestone (d).

## Static hosting

The build is static (`dist/`), ready for Cloudflare Pages or any static host:

- Cloudflare Pages: build command `npm run build`, output directory `dist`. `public/_redirects` provides `/guide` → `/guide/apply-and-remove/` (301); `public/_headers` sets security headers and long-lived caching for `/_astro/*`.
- Vercel: same build command/output directory; translate `_redirects`/`_headers` into `vercel.json` if deploying there.

Sitemap: `/sitemap-index.xml` is generated by `@astrojs/sitemap` only when `PUBLIC_ALLOW_INDEXING=true`; private, transactional and utility routes are filtered out in `astro.config.mjs`. `/robots.txt` is generated at build time by `src/pages/robots.txt.ts` from `src/lib/robots.ts` (no longer a static file in `public/`).

## Mock-only boundary

The backend in [`backend/`](./backend/README.md) is real, but the pages don't use it yet. On the pages everything transactional is still front-end mock data: no real payments (UPI/Card/Wallet/COD are UI-only), no emails, no auth backend, no server secrets. Cart, wishlist, account, orders and admin edits will live in browser storage once those milestones land. Checkout will carry the label **“Demo checkout — no real payment is taken.”**

# Veraah
