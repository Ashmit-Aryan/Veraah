# Veraah

Veraah is a premium, reusable press-on nail brand. This repository holds the storefront, built with **Astro 7 + React islands + Tailwind CSS v4**, and its backend in [`backend/`](./backend/README.md). The pages show what the backend has, and orders, accounts and forms are saved there.

The milestone notes below were written while the shop still ran on mock data. Where they differ from this, the running code is right.

> **Approved plan:** [`PLAN.md`](./PLAN.md) (milestones a–g, then Phase 2 h, then the admin i).  
> **Read-only reference:** `./veraah` contains the original 41 Stitch HTML exports and 5 brand PNGs. It is never modified, formatted, linted or scanned by Tailwind. No Stitch HTML is copied as-is.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to `main`: `npm run verify` (type check, lint, Prettier, unit tests, build) and then the Playwright browser tests in `e2e/` (buy a set on desktop and a 390 px phone, declined card and retry, custom finger sizes, search, empty states). A failed run uploads the Playwright report and traces as an artifact. To make it block merging, turn on branch protection for `main` and require the **CI / Verify and browser tests** check.

## Current state — milestone (h) complete: catalogue views, gift cards, bundles, journal, care guide, lookbook, reviews, custom orders, order tracking, wishlist and returns

Milestone (a) foundations are complete and committed (`1cf8ada`): Astro 7 + React + Tailwind v4, full token layer in `src/styles/global.css`, local Fontsource imports, strict TS/ESLint/Prettier/`astro check`/Vitest, Zod schemas, storage helpers and local placeholder brand assets.

Milestone (b) is implemented on top:

- **Indexing flag (follow-up 1):** `PUBLIC_ALLOW_INDEXING` defaults to `false`. While it is `false`, **every page** emits `<meta name="robots" content="noindex, nofollow">`, `robots.txt` responds with `User-agent: *` / `Disallow: /` and the sitemap is left empty. Set `PUBLIC_ALLOW_INDEXING=true` to behave as the milestone (a) setup: public pages are indexable, private/utility routes (`PRIVATE_PATHS` in `src/lib/private-paths.mjs`) stay `noindex`, are excluded from the sitemap, and `robots.txt` lists the private disallows plus the sitemap URL. See [Indexing flag](#indexing-flag-public_allow_indexing).
- **Layouts:** `BaseLayout` (document shell, SEO/canonical/OG, skip link, scroll reveal, robots computation, global `ToastHost`), `StorefrontLayout` (AnnouncementBar + Navbar + `<main id="main">` + Footer + CartDrawer), `FocusedLayout` (MinimalHeader + minimal footer for checkout/confirmation/auth/maintenance), `AdminLayout` (Oxblood desktop sidebar, mobile top bar + bottom nav, noindex).
- **Shell components:** `AnnouncementBar.astro` (Oxblood, `text-announce`), `Navbar.astro` (sticky Parchment + Gold hairline, exact five links **Shop · Collections · Sizing guide · Journal · About** with active underline), `MinimalHeader.astro`, `Footer.astro` (full Oxblood footer with four link columns, newsletter mini-form, gold Instagram glyph, `@veraahh`, payment marks and legal row; minimal variant for focused flows) and `ProductCard.astro`.
- **Islands (`src/components/islands/`):** `HeaderActions.tsx` (`client:load`; search/account/wishlist links + bag button with live count badge), `MobileMenu.tsx` (`client:load`; focus-trapped full-height Oxblood dialog, Escape, scroll lock, focus return), `CartDrawer.tsx` (`client:load`; 420px right slide-in / full-width mobile, free-shipping progress, line items with 44px steppers, empty state, subtotal + Checkout/View bag), `ToastHost.tsx` (`client:load`; polite live region, 3.5s auto-dismiss, hydrates persisted stores), `NewsletterForm.tsx` (`client:visible`; validated email, loading/success/error), `Modal.tsx`, `ProductCard.tsx` + `AddToBagButton.tsx` + `WishlistButton.tsx` parity controls.
- **Dialog contract (`useDialog.ts`):** focus moved into the panel, Tab trapped, Escape closes, body scroll locked (ref-counted), focus returned to the trigger; shared by MobileMenu, CartDrawer and Modal.
- **UI primitives (`src/components/ui/`, Astro, zero JS):** `Button`, `Price`, `RatingStars`, `Eyebrow`, `SectionHeading`, `Hairline`, `Logo`, `WaxSeal`, `Breadcrumbs`, `StepNumber`, `TrustLine`, `AccordionItem`, `Prose`, `InstagramIcon` (custom brand glyph) and `PaymentMarks`.
- **Stores (`src/stores/`):** `persist.ts` (`persistedAtom` + `hydrateStores`; late-loaded store modules hydrate themselves instead of overwriting persisted data), `cart.ts` (line items, count, subtotal, add/setQty/remove/clear), `wishlist.ts` (persisted slugs, toggle, count), `ui.ts` (drawers, mobile menu, toast).
- **API boundary (`src/lib/api/`):** the only place that talks to the backend; every answer is checked with its Zod schema. `src/lib/config.ts` holds the brand, navigation, footer columns, private paths and the indexing flag.
- **Phase 1 routing stubs:** `/shop/`, `/collections/`, `/collections/[slug]/` (3 collections), `/products/[slug]/` (10 catalogue products), `/search/`, `/sizing-guide/`, `/guide/apply-and-remove/`, `/about/`, `/contact/`, `/faq/`, `/cart/`, `/checkout/` (FocusedLayout), `/order-confirmation/`, `/account/login/`, `/account/`, `/account/orders/`, `/policies/`, `/policies/[slug]/` (4 policies), `/wishlist/`, `/track-order/`, `/journal/`, `/bundles/`, `/gift-cards/`, `/lookbook/`, `/maintenance/`, `/404`, `/admin/` + `/admin/products/`, `/admin/inventory/`, `/admin/orders/` (AdminLayout; working demo screens since milestone i).
- **Tests:** 76 Vitest tests across 13 files (pricing and promo rules, order creation and the declined card, search, format helpers, Zod schemas, robots/route helpers, URL-safe storage, cart/wishlist/UI stores incl. stock caps and persisted-store hydration ordering, product card helpers, catalogue data + `getProducts`, and a jsdom test that dialogs keep focus across re-renders).

Milestone (h) part 4 adds the after-purchase pages:

- **Order tracking** (`/track-order/`): order number plus the email used, then the order's status, expected arrival, progress steps and items. The number alone is not enough. The confirmation page links here with the number filled in; the email is never put in the URL. It works from any device.
- **Wishlist** (`/wishlist/`): the saved sets at today's catalogue prices and badges, using the same product card as the shop. The heart removes a set, and Add to bag works as everywhere else. Empty state links to the shop.
- **Cancel or report a problem** (`/returns/`): order number, email, which item, and what happened (cancel, damaged, wrong item, never arrived). It confirms with a `#RET-…` reference and, for a damaged or wrong item, where to email the video and photos. The details are typed in rather than picked from this browser's orders, so it works from any device. The account order page opens it with the number filled in. The backend checks the time limits from the settings. There are no returns or exchanges.
- **Not built:** saved sizes and addresses in the account (the backend can keep them already). A separate "Move to bag" button is also left out: Add to bag on the wishlist card does the job, and the set stays saved.
- Tests: `tests/account.test.ts` (lookup needs the right email; problem form messages) and `e2e/tracking-wishlist-returns.spec.ts`.

Milestone (h) part 3 adds reviews and custom orders:

- **Ratings come only from review records.** The invented `rating` and `reviewCount` fields are gone from the products. Stars on product pages, the `/reviews/` summary, Home's "Worn & loved" quotes and the product's search-engine rating (`aggregateRating`) are all computed from `getReviews()` in `src/lib/api/reviews.ts`. A product or page with no reviews claims no rating.
- **Seeded reviews are demo content.** The six reviews in `src/data/reviews.ts` only reach the shop when you run `npm run task demo` in `backend/`. Never do that on the live shop.
- `/reviews/`: rating summary and distribution, every review, and a "Write a review" form. A sent review waits in the admin until it is published.
- `/custom-order/`: a one-page request form covering sizes, design, budget (a slider, from ₹500 to ₹50,000), an optional event date (today or later, in India's time zone), name, email and WhatsApp number. It confirms with a `#CUS-…` reference. Photos can go along. The confirmation links to the request's private page, `/my-custom-order/#<token>`: the conversation, the price, paying and the progress. See "Custom orders" in `backend/API.md`.
- Footer links to both pages. The privacy policy lists what the two forms collect.
- Trimmed from the plan, on purpose: review filters (by rating, photos or product) and photo uploads with a review, and the four-step custom-order wizard.
- Tests: `tests/reviews.test.ts` (the launch gate, the empty summary, `aggregateRating`, the custom-order parser) and `e2e/reviews-custom-order.spec.ts`.

Milestone (h) part 2 adds the editorial pages:

- **Journal:** posts come from the admin. `/journal/` shows the newest post large, then the rest. `/journal/[slug]/` has the post, its read time, its products, two "Read next" posts and Article structured data. The text is plain text with a few marks (`src/lib/post-text.ts`), which `PostText.tsx` turns into elements, never HTML. Without a published post, both pages answer 404 and no link leads there.
- **Care guide** (`/care-guide/`): four illustrated care steps from `CARE_STEPS` in `src/lib/guide.ts`, linked from the application guide.
- **Lookbook** (`/lookbook/`): the photos the admin chose, each linking to its set. A look leaves the page while its set isn't on sale, and an empty lookbook is hidden like the Journal.
- Trimmed from the plan, on purpose: the lookbook pop-up (each look links to its product page instead), the Journal category chips and a second newsletter form on articles (the footer already has one on every page).
- Tests: `e2e/journal-lookbook-care.spec.ts`, and the Article structured-data check in `e2e/seo.spec.ts`.

Milestone (h) part 1 starts the Phase 2 storefront:

- **`/new-arrivals/`, `/bestsellers/`, `/sale/`:** the shop grid with only that view's sets (filters and sort still work). Chips link the views and Shop together; the current one is marked.
- **`/gift-cards/`** (hidden until gift card codes are built, except with `PAYMENTS=demo`): `GiftCardForm` with ₹500, ₹1,000, ₹2,000, ₹3,500 or a custom whole amount up to ₹10,000, recipient, a note and a delivery date from today in India, with a live preview. Each card is its own bag line. Gift cards ship free, and promo codes neither discount them nor count them towards a minimum order (before this, VERAAH10 would have taken ₹1,000 off a ₹10,000 card). Rules in `src/lib/gift-card.ts`.
- **`/bundles/` and `/bundles/[slug]/`:** The Bridal Trio, Evening Duo and Soft Atelier Duo (`src/data/bundles.ts`). They are made-up samples for tests; the live shop starts without any. The crossed-out price and "You save" are worked out from the current set prices. A bundle is one bag line; checkout prices it from the catalogue and counts every set inside it against the same stock as single sets, so bundles can't oversell a set.
- Tests: `tests/gift-card.test.ts`, bundle and stock cases in `tests/orders.test.ts`, and `e2e/gifts-bundles.spec.ts` (a custom gift card and a bundle bought end to end, the three catalogue views).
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
- **Loading:** a bar at the top shows from the moment a link is tapped (`PROGRESS_SCRIPT`). What loads in the browser (the bag, checkout, account, private pages and every admin screen) first shows grey shapes in the size and place of what is coming (`Skeleton.tsx`, `AdminSkeleton.tsx`), and a pressed button shows a ring while it works (`whileBusy`). `e2e/loading.spec.ts` checks them.
- With "reduce motion" switched on, every section shows at once and nothing animates; otherwise sections below the first screen fade in just before they scroll into view, and product images zoom gently on hover. No movement you wait for takes longer than 200 ms (the tokens are in `src/styles/global.css`).
- `e2e/performance.spec.ts`: the bag opens at once with its pictures, also when it is tapped before the page's scripts have loaded; `/cart/` and `/checkout/` show the bag without waiting for the backend, and nothing jumps when it answers.

Milestone (g) part 1 adds search-engine data and security hardening (details in [SECURITY.md](SECURITY.md)):

- **Structured data** from `src/lib/seo.ts`: Organization and WebSite (with search box) on the home page, Product on product pages, BreadcrumbList wherever breadcrumbs show, FAQPage on `/faq/`. ItemList on the pages that list products, collections, bundles or posts, and Article on posts. The same file writes the title (at most 60 characters) and description (70 to 155) of products, bundles, collections and posts from what the owner typed, and describes photos nobody described: the admin has no SEO fields. `e2e/seo.spec.ts` checks every page for these, a canonical link, one main heading, a share image and valid JSON-LD.
- **Addresses** (`addressFor` in `backend/src/catalogue.ts`): made from the name, never one that is or was another record's. An address follows the name until the page is first public (`published_at`), then it stays.
- **Content Security Policy** on every page: scripts and styles only from this site or by exact hash, no `eval`, no plugins. The inline layout scripts live in `src/lib/inline-scripts.mjs` so their hashes are computed, not copied. `e2e/security.spec.ts` opens every built page and fails on any blocked script. `src/middleware.ts` adds HSTS, `frame-ancestors 'none'` and the other headers.
- **Scanning:** CodeQL on every pull request, `npm audit` (high and critical) in CI, Dependabot for npm and Actions with a 7-day cooldown, and `/.well-known/security.txt` for reporting problems.
- **Privacy:** signing out now leaves nothing about the shopper in the browser.

Milestone (f) part 1 replaces five stubs with real content pages (no forms yet; contact, FAQ and the account pages are parts 2 and 3):

- **`/sizing-guide/`**: three illustrated measuring steps, the sizes 0 to 9 and sets XS to L for the chosen tip shape and length (`SizeCharts.tsx`; a product's Size guide link opens at its own), a between-sizes tip and an "Add sizing kit" button that opens the bag. The numbers are edited in Admin → Size guide; `src/lib/sizing.ts` holds the ones a new shop starts with.
- **`/guide/apply-and-remove/`**: six apply and six remove steps, each with its own picture cut out of the instruction card, the whole card to save, and links to care and the shop. Data: `src/lib/guide.ts`.
- **`/about/`**: swan header, pull quotes, three values, a note from the atelier and a closing wax-seal band.
- **`/policies/`** and **`/policies/[slug]/`**: four policies with a contents list that jumps to each section. They are written in `src/lib/policies.ts` from the settings, so fees, windows and delivery times always match checkout; a test checks this. (`PLAN.md` suggested Markdown files; code was chosen so numbers cannot drift. Moving to Markdown later is straightforward.)
- `/404` and `/maintenance/` were already styled and are unchanged.
- **Draft copy for the business to confirm:** every step, value and policy sentence, the size widths in millimetres, and the note from the atelier. The privacy and terms pages also need a lawyer's review.

Milestone (e) adds the purchase flow:

- **Search** (`/search/`): `?q=` and `?sort=` in the URL, 200 ms debounce, recent searches (max 5) and popular chips, empty state with collection suggestions. Matching is pure (`src/lib/search.ts`): every word must match by prefix, name matches rank first, "tips" finds "tip".
- **Bag drawer and `/cart/`**: shared 44 px quantity stepper, free-shipping bar, promo code, PIN delivery estimate, summary, "You may also like", empty states.
- **`/pay/`** (with `PAYMENTS=upi`): where an order is paid by hand, at `/pay/#<billToken>`. QR code, UPI app button, UPI ID to copy, and the form for the UTR. The owner confirms the payment in the admin.
- **`/checkout/`** (focused layout): contact, address (the PIN code fills in the city and state from India Post's directory, `backend/src/pins.json`, and says whether we deliver), UPI / card / wallet, inline validation, processing state, failed payment with Retry (card ending **0002** is declined), collapsible mobile summary and sticky Place order bar. While online payment is off (`PAYMENTS`), the page says the shop takes no orders yet. Card number, expiry and CVC live only in component state and are never stored; only the last four digits reach the order.
- **`/order-confirmation/`**: reads the last order from storage; a direct visit shows an empty fallback.
- **Rules in one place:** `src/lib/pricing.ts` (pure, tested) covers promo codes (each works once per customer, and the real `VERAAH10` only for a first order; the others in `src/data/discounts.ts` are for tests), shipping and totals. `src/lib/same-person.ts` says who counts as the same customer. The backend uses the same file. The page shows its own sum at once, without the promo code, and then the backend's, which wins.
- Orders are priced from the catalog, not from the saved bag: a changed price asks the shopper to review the new total, and sold-out lines are refused. The confirmation page shows an order for one hour, and dates use India time.
- One order holds up to 10 items, gift cards not counted. The shop and the backend read the same number.

Milestone (f) part 2 adds the contact form and the FAQ:

- **`/contact/`**: `ContactForm` checks name, email, an optional order number (`VRH-2048` form) and a message, with an error beside each field, focus on the first mistake, and a "Note received" card. The note is saved and emailed to the shop. Side panel: support email, Instagram and quick links.
- **`/faq/`**: `FaqExplorer` with search, five category chips (Sizing, Application, Shipping, Cancelling and refunds, Care) and native accordions. Category and search live in the URL (`/faq/?category=returns`), so a filtered view can be shared. Questions are in `src/lib/faq.ts`; fees, times and windows are written from the settings and a test checks them. (`PLAN.md` suggested Markdown files; code was chosen so numbers cannot drift.)

Milestone (f) part 3 adds the account pages:

- `/account/login/` signs in, creates an account or resets a password (`?mode=signin|signup|reset`). A password has 8 characters or more. The email for a forgotten one links to `/account/reset/`. After signing in you go to `?redirect=` when it is a plain path on this site (`src/lib/redirect.ts` rejects `//host`, `https://…`, `javascript:` and the sign-in page itself), otherwise `/account/`.
- `/bill/#<token>` shows the bill of one order and prints it or saves it as a PDF. Each order has its own secret token, so guests can open theirs from the order email. It is a cash memo, not a tax invoice. The owner uploads the signature in Admin → Settings; only the admin and people with a bill get it.
- `/account/` and `/account/orders/` send signed-out visitors to sign in and bring them back. Order history shows every order and custom request sent with the account's email address. Those placed while signed in come with the delivery address and a link to the bill; the others don't, because nobody confirmed the address. Each has its payment, progress, Reorder (current prices and stock) and a link to cancel or report a problem.

Milestone (d) adds the catalogue pages:

- **`/shop/`** (+ `?category=tools`) uses the `CatalogExplorer` island: shape, length, colour and finish filters, a price slider from ₹0 to ₹50,000 (`src/lib/price-scale.ts`; at the top end nothing is too dear), sort, load more, a sticky desktop filter rail and a mobile bottom sheet. Filters, sort and category live in the URL query so reload and shared links restore them. Filtering is pure (`src/lib/catalog-filter.ts`) and tested.
- **`/collections/`** and **`/collections/[slug]/`** (3 collections): banner, the same explorer limited to that collection, and a craftsmanship note.
- **`/products/[slug]/`** (10 products): shape / length / size chips, quantity, Add to bag (opens the drawer + toast), wishlist, Notify me for sold-out variants, a mobile sticky Add to bag bar, four accordions, Complete the look (tools), You may also like, breadcrumbs and Product JSON-LD. Tools get a simplified panel (groups with one option are hidden).
- Not built yet: a multi-image gallery (each product has one placeholder image) and the reviews block (reviews arrive with milestone h).

Milestone (c) adds the full Home page (`src/pages/index.astro`) with the 12 sections in order: announcement bar, navbar, split hero, hot drops (the three products put on sale last and a tile to the shop, hidden while nothing is on sale), 3 collection tiles, 4 bestsellers, Oxblood brand-story band, Blush apply strip, sizing teaser, testimonials, Instagram grid (hidden while empty), newsletter band and footer. Sections live in `src/components/sections/`. Data: `src/data/products.ts` (6 sets + 4 tools; variants generated from shapes × lengths × sizes), `collections.ts`, `testimonials.ts`, served through `getProducts`, `getCollections`, `getTestimonials` and `getInstagramTiles` in `src/lib/api`. Product and collection art are generated SVG placeholders in `public/images/`; hero, sizing and Instagram imagery use the brand PNGs through `astro:assets`. Copy flagged as draft still needs business confirmation: the 10% newsletter offer, the Atelier Keepsake made-to-order dispatch wording, and the sizing-kit "credited back" offer (left out of the sizing teaser until confirmed).

The **admin** at `/admin/` reads and saves through the backend. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`; what you save shows in the shop on the next visit (a shared cache in front of it may keep a page for 30 seconds).

- **Dashboard:** what is waiting for you, takings for the last 7 or 30 days, low stock, recent orders and best sellers.
- **Products:** name, texts, price, photo, colour, finish, collection, search-engine fields, per-variant prices, and Published, Sold out or Draft. A new set starts as a draft, in XS, S, M, L and Custom. Sets are made to order: they have no count. Variants can be added and deleted one at a time, and so can the colours, finishes and shapes to choose from (not one a product or variant still uses; a shop starts with almond, coffin, oval, square, squoval and stiletto). Deleting a product takes its variants and reviews with it; past orders keep their own copy. Lengths and sizes are fixed lists in `src/lib/schemas.ts`.
- **Inventory:** the count of every tool, a low-stock filter and a change log. Change any number of counts, then save them with one button. A count that a sale changed in between is refused, and the new count shown.
- **Collections:** add, edit and delete them. The products of a deleted one stay on sale.
- **Bundles:** build one from at least two products, kept under the price of its parts, as a draft or on sale. A product or variant in a bundle can't be deleted before the bundle is changed.
- **Size guide:** the width of sizes 0 to 9 and the sizes in XS to L, for each shape and length of tip. Copy one chart to every length of its shape, or add and remove charts.
- **Orders:** status, tracking, refunds after a confirmation, and private notes. Customers are emailed. With Delhivery connected, a paid order books its own parcel, and "Packed" asks for the pickup. `backend/tests/delivery-journey.test.ts` follows orders from the shopper to "shipped" on every change, against a pretend Delhivery.
- **Reviews:** a review a shopper sends waits here. It shows in the shop once you publish it, with your reply under it.
- **Discounts, Custom orders, Customers, Messages** (contact form, reported problems), **Newsletter** (write one, send it to everyone who signed up) and **Settings** (fees, delivery times, returns, contact, and the announcement bar, which takes turns with as many as ten announcements and has a pause button).
- **Journal:** write, preview, publish, hide and delete posts, with photos in the text and products under it.
- **Settings → News by WhatsApp:** connect a spare number by scanning a code, and customers get the news about their orders there as well as by email. Type your own number once to get the shop's news to you there too. It isn't an official way in, so WhatsApp can block the number. The email always goes, so nobody misses anything when a message can't.
- **Lookbook:** the photos of the lookbook, and up to 6 Instagram posts for Home.
- **Content** is read-only: the FAQ answers live in the code.
- Nothing private is in the pages themselves: every screen asks the backend from the browser, and the backend checks the sign-in each time.
- **Photos** of products and collections: upload a file, or paste a Google Drive link (`src/lib/drive-photo.ts`). The browser makes an upload a JPG of at most 1200 px (`src/lib/shrink-photo.ts`), which also drops its hidden details, such as where it was taken. The backend makes it a WebP, about half the size, and keeps it in the database. The shop shows it at `/photos/<id>.webp`.
- Not in the admin yet: more than one photo per product, a picture of a bundle's own (it takes its first item's), "was" prices, tags, and the "What's in the box" texts.
- Browser tests: `e2e/admin.spec.ts` only reads; `e2e/admin-changes.spec.ts` changes something and checks the shop as another visitor.

## Requirements

- Node.js **≥ 22.23.4** (see `.nvmrc`; developed on v26.15.0)
- npm ≥ 9.6.5 (developed on 11.21.3)

## Run it

`./start.sh` starts the backend and the shop together, and installs their packages the first time. Ctrl+C stops both. For the admin sign-in, fill in `backend/.env` first ([how](./backend/README.md#run-it)). It is for your own computer, not for the live server.

One at a time:

```bash
npm install          # installs pinned dependencies from package-lock.json
cp .env.example .env # optional — indexing defaults to off; set PUBLIC_SITE_URL if needed
npm run dev          # Astro dev server (http://localhost:4321)
npm run build        # production build into dist/
npm start            # serve the production build (HOST and PORT set the address)
```

**Start the backend first** ([how](./backend/README.md)): without it every page shows "Something went wrong". Open the shop on `localhost`, not `127.0.0.1`, or you won't stay signed in.

### Scripts

| Script                 | What it does                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Start the Astro dev server                                                                                                                         |
| `npm run build`        | Production build → `dist/`                                                                                                                         |
| `npm start`            | Serve the built `dist/`                                                                                                                            |
| `npm run check`        | `astro check` (TypeScript + Astro diagnostics)                                                                                                     |
| `npm run lint`         | ESLint over the repository (includes custom guardrails)                                                                                            |
| `npm run format`       | Prettier write across the repository                                                                                                               |
| `npm run format:check` | Prettier check only                                                                                                                                |
| `npm test`             | Vitest unit tests (single run)                                                                                                                     |
| `npm run test:e2e`     | Playwright browser tests. They build the shop and start it with a fresh test backend, never yours (`PW_CHANNEL=chrome` uses your installed Chrome) |
| `npm run verify`       | `check` → `lint` → `format:check` → `test` → `build` in sequence                                                                                   |

## Environment

| Variable                | Default                 | Used for                                                                                          |
| ----------------------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`       | `https://veraah.in`     | `site` in `astro.config.mjs` (canonical URLs, Open Graph URLs, sitemap).                          |
| `PUBLIC_ALLOW_INDEXING` | `false`                 | Master search-engine switch. `false` → noindex everywhere + `Disallow: /`; `true` → public site.  |
| `PUBLIC_API_URL`        | `http://localhost:4500` | Where the backend is. Built into the pages and their security policy. Needed when indexing is on. |

`astro.config.mjs` reads `.env` when present. If you change the production domain, also update the `start_url`/scope assumptions in `public/site.webmanifest` as needed; `robots.txt` reads `PUBLIC_SITE_URL` automatically at build time.

### Indexing flag (`PUBLIC_ALLOW_INDEXING`)

- **Default (`false` or unset):** every page (including Home, Shop, About) emits `<meta name="robots" content="noindex, nofollow">`, the generated `/robots.txt` is exactly `User-agent: *` + `Disallow: /`, and there is no sitemap.
- **`true`:** public pages omit the robots meta and are indexable; private/transactional paths listed in `PRIVATE_PATHS` (`src/lib/private-paths.mjs`) stay `noindex`, are excluded from the sitemap (as are pages with nothing to show yet; those and filtered views, like `/shop/?shape=almond`, are `noindex` too), and `/robots.txt` allows `/`, disallows those paths and advertises `/sitemap-index.xml`.
- **Where it applies:** `src/pages/sitemap-index.xml.ts`, `src/lib/config.ts` (`allowIndexing`), `src/lib/robots.ts` (robots meta) and `src/pages/robots.txt.ts` (endpoint). Rebuild after changing the flag — it is read at build time.

## Tech notes and pinning decisions

- **TypeScript is pinned to 6.0.3, not 7.x.** `@astrojs/check@0.9.12` declares a peer range of `^5.0.0 || ^6.0.0` and `typescript-eslint@8.76.0` declares `>=4.8.4 <6.1.0`; neither accepts TypeScript 7. 6.0.3 is the latest stable 6.x and works with `astro check`, ESLint and Prettier together.
- **`eslint-plugin-jsx-a11y-x@0.2.1`** is used in place of `eslint-plugin-jsx-a11y`, whose latest release (6.10.2) only supports ESLint ≤ 9; `jsx-a11y-x` supports ESLint 9 and 10.
- **One Zod install:** `zod@4.6.7` is a single direct dependency and is deduped across Astro and the sitemap integration. `astro/zod` re-exports the same Zod 4 API from Astro's deduped copy; application code should import from `zod` directly.
- **Tailwind v4 source scoping:** `global.css` uses `@import 'tailwindcss' source(none)` with explicit `@source` entries for `src/pages`, `src/layouts`, `src/components`, `src/lib` and `src/stores`, so `./veraah` is never scanned.
- **Fonts:** the Fontsource packages only supply the `.woff2` files. Astro's Fonts API (`fonts` in `astro.config.mjs`, `<Font>` in `BaseLayout`) serves them, preloads Jost 400 and Cormorant 500, and generates fallback fonts sized to match, so text doesn't move when the real font arrives.
- **Icons:** Lucide (`lucide-react@1.93.0`, the current release at setup; newer than the plan's 1.92.0) is imported only through `src/lib/icons.ts`. No Instagram glyph is exported by Lucide — brand glyphs are custom SVG in components.
- **Colour literals:** raw colours exist only in `src/styles/global.css` (and static assets such as `public/illustrations/*.svg`, `public/favicon.svg`, `public/site.webmanifest`).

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

Semantic aliases (`bg`, `surface`, `surface-soft`, `surface-dark`, `text`, `text-muted`, `text-on-dark`, `text-muted-on-dark`, `primary`, `primary-hover`, `on-primary`, `accent-soft`, `hairline`, `border`, `sale`) are also defined in `@theme`.

Fonts: **Cormorant Garamond** for display/headings/wordmark, **Jost** for body and labels. Type scale includes mobile base values and `sm:` desktop values for display, h1, h2 and h3.

## Central configuration — `src/data/store-config.ts`

The brand and site lines are edited here. The shipping, returns and contact values only fill a **new** database: after that the backend's settings count, and the admin changes them.

- **Brand placeholders:** `Veraah`, `@veraahh`, `care@veraah.in`, currency `INR`, locale `en-IN`.
- **Site:** default title/description, OG image `/og-default.jpg`, URL from `PUBLIC_SITE_URL` (fallback `https://veraah.in`).
- **Shipping policy:** free-shipping threshold **₹1,499**, delivery fee **₹100**, made in **3–5 business days**, then **3–5 business days** on the way.
- **Cancelling and refunds:** cancel within **24 hours**, report damage within **48 hours**, refund timeline. No returns.
- **Order references:** prefixes `VRH`, `RET`, `CUS`, `INV`.

These are working placeholders and need business/legal sign-off before launch.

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

- `src/assets/brand/*-<width>.webp` — the sizes the pages show, made from the PNG next to them, because the server would otherwise make them again for every visitor. After replacing a PNG, make its sizes again: `node -e "require('sharp')('src/assets/brand/swan-painting.png').resize(640).webp().toFile('src/assets/brand/swan-painting-640.webp')"`.
- `public/favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` — VE monogram app icon based on the export monogram.
- `public/og-default.jpg` — 1200×630 crop of the editorial wax-seal photo.
- `public/illustrations/wax-seal-rose.svg`, `floral-flourish.svg`, `sizing/step-01…03`, `care/*`, `empty/*` — original line-illustration placeholders in the brand palette.
- `public/illustrations/apply/step-1…6` and `remove/step-1…6` (WebP, 800×640) — the 12 pictures of `instruction-card.png`, cut out, enlarged and with see-through paper, so the step card’s own colour shows behind them.

The checklist for replacing them is in [`PLACEHOLDERS.md`](./PLACEHOLDERS.md).

## Hosting

The shop is a small Node server: run `npm run build`, then `npm start`, behind a proxy with HTTPS. It can share a server with the backend, which has [its own steps](./backend/README.md#putting-it-online). [`deploy/`](./deploy/README.md) does all of it on one server, and puts every new version of `main` live by itself. A host for static files only (such as Cloudflare Pages) can't run it.

- `PUBLIC_SITE_URL`, `PUBLIC_API_URL` and `PUBLIC_ALLOW_INDEXING` are read when you build. Build again after changing one.
- The server sends the security headers and a short cache time itself (`src/middleware.ts`): public pages may be kept for 30 seconds, private pages never. The `/guide` redirect is in `astro.config.mjs`.
- `/sitemap-index.xml` lists what is on sale right now, without the private pages. It only exists when `PUBLIC_ALLOW_INDEXING=true`. `/robots.txt` is made when you build.

## What is still pretend

Online payment, stock, prices, photos and most of the wording: [`PLACEHOLDERS.md`](./PLACEHOLDERS.md) lists all of it, for a final review before launch.
