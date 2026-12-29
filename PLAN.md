# Veraah — Frontend Build Plan

> Status: **Approved (16 Dec 2026) with decisions — see below** · Written 16 Dec 2026
> Source of truth: `/home/ashmitaryan/Downloads/DESIGN.md`, `/home/ashmitaryan/Downloads/SCREEN.md`, `/home/ashmitaryan/Veraah/veraah` (41 Stitch HTML exports, 5 PNGs, `veraah_design_system.md`; in-export copies of DESIGN.md/SCREEN.md are byte-identical to Downloads).
> The `veraah` export is treated as **read-only** and is never modified. No Stitch HTML is copied as-is; every screen is rebuilt as clean Astro + React islands styled with Tailwind tokens (no inline hex outside `src/styles/global.css`).
>
> **Location:** this is now the project plan at `/home/ashmitaryan/Veraah/PLAN.md`. Project root is `/home/ashmitaryan/Veraah` (ignore the older `/home/ashmitaryan/OpenHands` references in §11 R-13 and §12 Q1 below; they are superseded).

### Approval decisions (16 Dec 2026)

1. **Package manager:** npm (`package-lock.json`).
2. **Admin screens:** deferred. Keep the admin plan and milestone (i) documented, but do **not** build admin in this pass. Build milestones **a → g**, then Phase 2 storefront (milestone **h**). Milestone (i) is not started without a separate go-ahead.
3. **Images:** local designed placeholders + the 5 brand PNGs copied from the export. No remote Stitch image URLs anywhere.
4. **Copy:** reuse cleaned Stitch copy as baseline; write missing copy in Veraah's voice and mark new copy as draft for review.
5. **Payments:** keep UPI (GPay/PhonePe/Paytm), Card, Wallet and COD (+₹50) as UI-only options with mock processing, simulated failure/retry, and the "Demo checkout — no real payment is taken" label.
6. **Site URL & brand placeholders:** site URL comes from `PUBLIC_SITE_URL` (default `https://veraah.in`); `care@veraah.in`, `@veraahh` etc. live as placeholders in one config file (`src/data/store-config.ts`). Admin screens not built in this pass.
7. **Catalogue:** 6 nail sets + 4 tools at the plan's placeholder prices, kept in one data file (`src/data/products.ts`) for easy editing. Champagne Silk stays full price; only Rose Wax French is on sale. "Showing 6 of 18" is replaced by computed real counts everywhere.
8. **Wishlist:** page `/wishlist/` ships in Phase 1 (milestone f).
9. **Toolchain check (a):** confirm TypeScript, `astro check`, ESLint and Prettier work together. If TypeScript 7 causes problems, pin latest stable 5.x/6.x and report — TypeScript is pinned to **6.0.3** because `@astrojs/check@0.9.12` (peer `^5 || ^6`) and `typescript-eslint@8.76.0` (peer `<6.1.0`) do not accept TS 7.
10. **Single Zod install:** use one direct `zod` dependency (4.6.7) everywhere possible; content collections use the same `zod` (not a second bundled copy) unless Astro requires `astro/zod` (verified in (a)).
11. **Policy config:** shipping fee, free-shipping threshold, return window, dispatch window, COD fee, GST, ETA and contact details live in `src/data/store-config.ts` so they can be changed in one place.
12. **Pacing:** after (a), stop and report for approval. Each later milestone also pauses for review (at minimum after g and after h).

---

## 1. Understanding Summary

**Brand.** Veraah (@veraahh) is a premium, reusable press-on nail brand for women 18–35 in India, discovered mostly on Instagram/Pinterest and mostly shopping on mobile. Personality: romantic, quiet-luxury — "handwritten love letter, wax seal, pearl jewellery, oil-painted swans". Currency is **₹ INR**. Tagline territory: *"Salon artistry, kept in a jewel box"*, *"Unhurried beauty, sealed for keeps"*.

**Visual system (DESIGN.md wins on every conflict).**
- **Core colours:** Parchment `#F6EEE2` page canvas · Ivory `#FCF8F1` cards/inputs/modals · Deep Oxblood `#3F070C` announcement bar, hero panel, brand-story band, footer, admin sidebar · Burgundy `#6E1B2B` wordmark/headings/primary buttons/prices/links · Rose Wax `#8E2F36` hover/sale tags/wax seal · Blush Mauve `#D8C2CA` soft bands/borders/placeholders · Lavender Mist `#B9AACB` hero art/new badges · Champagne Gold `#C4A672` hairlines, ornaments, small icons/links on dark only · Charcoal `#2B2627` body · muted `#5E5758` · success `#4F6B4A` · error `#A3262F`. No pure white/black, no gradients (one optional parchment→ivory hero fade allowed), no heavy shadows.
- **Typography:** Cormorant Garamond (display/headings/wordmark, weight 500, italic for quotes) + Jost (body/UI, 400/500). Display 56/36 px, H1 44/32, H2 32/26, H3 24/20, eyebrow 12 px uppercase `0.3em`, Body L 18/1.7, Body 16/1.7, Small 14/1.5, Button 13 px uppercase `0.12em`, wordmark 18 px `0.35em`. Sentence-case headings; max 65ch body; nothing under 12 px.
- **Layout:** 1200 px max width; 24 px side padding mobile, 48 px desktop; section padding 64 px mobile / 112 px desktop; 8 px spacing base (4, 8, 12, 16, 24, 32, 48, 64, 96, 128); breakpoints mobile `<640`, tablet `640–1023`, desktop `≥1024`; product grid 2 / 3 / 4 columns, 24 px gap; 1 px gold hairlines between major sections, blush hairlines inside cards.
- **Shape & elevation:** radius 2 px buttons/inputs, 4 px cards, 6 px modals, 2 px badges, round avatars/step circles; 1 px Blush border on cards/inputs; one shadow only: `0 8px 24px rgba(63, 7, 12, 0.12)` for drawer/dropdowns/modals.
- **Components:** buttons 48 px mobile / 52 px desktop, 28 px x-padding, primary Burgundy→Rose Wax hover, on-dark Parchment→Ivory, secondary outlined, disabled Blush/40 % text; Parchment navbar with gold hairline, centred wordmark on mobile / left on desktop, hamburger → full-height Oxblood drawer, icons search/account/wishlist/bag with Burgundy count badge; Oxblood footer with Shop/Help/Brand/Legal columns, newsletter mini-form, gold social icons, @veraahh, payment icons, legal row; cart drawer 420 px right slide; inputs Ivory 48 px with Burgundy border + 3 px Lavender focus ring and error helper text; toast Ivory with 1 px gold border, bottom-centre; loader wax-seal rose; 4:5 product images; sale tag Rose Wax/Ivory, new badge Lavender/Oxblood.
- **Motion:** micro 200 ms, state change 300 ms, section reveal 500 ms, page reveal 600 ms, all `cubic-bezier(0.22, 1, 0.36, 1)`; fade-up 12 px, hover image zoom 4 %, drawer slide, accordion height; disabled under `prefers-reduced-motion`.
- **Accessibility:** 4.5:1 text contrast, gold never body text on light, visible focus ring everywhere, ≥44×44 px targets, selected chips use fill + border + check mark, descriptive alt text, labelled icons.
- **Assets:** 5 brand/art PNGs exist (VE monogram `veraah_2cab66.png/screen.png`, editorial wax-seal photo `v_e_r_a_a_h_32170d.png/screen.png`, floral flourish frame `gemini_generated_image_nbvm9vnbvm9vnbvm_420c8d.png/screen.png`, swan painting `gemini_generated_image_w6te4tw6te4tw6te_68be3b.png/screen.png`, illustrated instruction card `veraah_application_instructions_10x12cm_aeaefd.png/screen.png`). **All product photography is remote Google AIDA URLs inside Stitch and is not part of the export** — placeholders needed (see §2 and §11).

**SCREEN.md scope.** 41 screens across 7 groups, split into Phase 1 (launch: Home, Shop, Collection, Product, Search, Sizing, Apply/Remove, About, Contact, FAQ, Cart drawer, Cart, Checkout, Confirmation, Login/Signup/Forgot, Account dashboard, Order history/detail, Policies ×4, 404/Maintenance, Admin dashboard/products/inventory/orders) and Phase 2 (New arrivals/Bestsellers/Sale, Gift cards, Bundles, Custom order, Lookbook, Journal list+article, Reviews, Order tracking, Wishlist, Saved sizes/addresses, Returns/exchanges, Care guide, Admin customers/discounts/custom orders/reviews/content/settings). Global rules: page shell announcement + navbar + footer; admin shell Oxblood sidebar (bottom nav/drawer on mobile) on Parchment with Ivory cards; default/loading (Blush skeleton)/empty/error/success states where relevant; one primary button per section; navbar links **Shop · Collections · Sizing guide · Journal · About**; navbar icons **search, account, wishlist, bag (count)**; footer columns **Shop / Help (Shipping, Returns, FAQ, Contact) / Brand (About, Journal) / Legal (Privacy, Terms)** + @veraahh + newsletter + payment icons.

**Technical stack (verified against official sources on 16 Dec 2026).**

| Concern | Choice (latest stable) | Verified note |
|---|---|---|
| Framework | **Astro 7.5.2** (static output, Node ≥ 22.23.4) | docs.astro.build / npm; local Node v26.15.0 OK |
| React islands | **@astrojs/react 7.1.10**, react/react-dom 19.3.1, @types/react 19.3.4, @types/react-dom 19.3.0 | `npx astro add react`; `jsx: react-jsx`; `client:*` directives |
| Styling | **Tailwind CSS 4.3.5** + **@tailwindcss/vite 4.3.5**, @tailwindcss/typography 0.5.20 | CSS-first `@theme` in `src/styles/global.css`; Vite plugin in `astro.config.mjs`; **no** `@astrojs/tailwind`, no `tailwind.config.js` |
| Content | Astro content collections: `src/content.config.ts`, `defineCollection`, `glob()` from `astro/loaders`, `z` from `astro/zod` (Zod 4 re-export) | Build-time collections for Journal, FAQ, Policies |
| Validation | **zod 4.6.7** (direct dependency for islands/forms/mock data) + `astro/zod` in content config | |
| State | **nanostores 1.5.5** + **@nanostores/react 2.0.1** | cart/wishlist/UI persisted to localStorage |
| Icons | **lucide-react 1.92.0** (replaces Material Symbols from Stitch) | thin 1.5px line icons, 20–24 px |
| Fonts | **@fontsource/cormorant-garamond 5.3.1**, **@fontsource/jost 5.3.1** (self-hosted woff2, latin subsets, swap) | replaces Google Fonts CDN from Stitch |
| SEO | **@astrojs/sitemap 3.7.8**, JSON-LD, canonical, OG/Twitter, `robots.txt` | admin/checkout/account excluded |
| Type/lint | TypeScript strict (`astro/tsconfigs/strict`), **@astrojs/check 0.9.12**, **typescript 6.0.3 (pinned)**, ESLint 10.17.0 + eslint-plugin-astro 3.2.3 + typescript-eslint 8.76.0 + eslint-plugin-jsx-a11y-x 0.2.1, Prettier 3.10.3 + prettier-plugin-astro 1.1.2 + prettier-plugin-tailwindcss 0.8.1 | npm `latest` is TypeScript 7.0.2, outside `@astrojs/check` (`^5 \|\| ^6`) and `typescript-eslint` (`<6.1.0`) peer ranges — stay on 6.0.x. scripts: `check`, `lint`, `format`, `build` |
| Tests | **vitest 5.1.2** (unit tests only; no browser runner by default) | `tests/` for pricing, `createOrder`, `searchProducts`, variant availability, discount/shipping rules |
| Hosting | Static — **Cloudflare Pages** recommended (`dist/`, `public/_redirects`, `public/_headers`), Vercel-compatible | no adapter/server code |

**Constraints honoured:** frontend only; no backend, API keys or real payments; login/checkout/forms are UI with mock handlers calling `lib/api`; all catalogue data read only through typed `lib/api`; `./veraah` untouched; placeholders used where photos are missing and listed explicitly.

---

## 2. Stitch Export Inventory

All 41 exports are single self-contained `code.html` files (Tailwind CDN + shared config, Google Fonts, Material Symbols, remote images). Every export contains **both mobile and desktop layouts in one responsive file** — there are no separate mobile/desktop HTML files. Stitch renders are design references only, not code to copy.

**Legend — completeness:** `High` = covers nearly all SCREEN.md elements, minor polish gaps; `Med` = core layout present but key elements/states or behaviour missing; `Low` = substantial SCREEN.md content missing. "Both" = mobile 390 px + desktop 1440 px layouts exist in the file.

| # | Stitch export (file) | Matches SCREEN.md | M / D | Completeness & notable gaps |
|---|---|---|---|---|
| 1 | `home/code.html` | #1 Home (P1) | Both | **High** — all 12 sections; story band uses `spa` icon not wax seal; apply/sizing CTAs link to product detail; footer lacks newsletter mini-form/social icons; nav fully populated |
| 2 | `shop/code.html` | #2 Shop (P1) | Both | **Med** — 6 cards, static "Showing 6 of 18 sets"; filters only shape/length/finish (no colour, price range); mobile sheet only shape; no sort/filter/load-more logic, no skeletons/empty-state logic; grid 2→3 cols only |
| 3 | `collection/code.html` | #3 Collection page (P1) | Both | **Med** — only "Evening Oxblood" exists; 4-col grid, chips All/Almond/Coffin; no working filter/sort; editorial note after grid (not mid-grid); minimal footer; nav missing account/wishlist |
| 4 | `product_detail/code.html` | #4 Product detail (P1) | Both | **Med** — gallery 3 thumbs, shape/length/size chips, qty, add-to-bag, wishlist, trust line, 3 `<details>` accordions, sticky mobile bar; **missing** reviews section (link `#reviews` dangling), "Complete the look", "You may also like", separate How-to-remove accordion, out-of-stock Notify-me, unavailable-variant state, drawer-open confirmation; thumbnail JS uses broken `../../images/...` paths; nav has no account/wishlist |
| 5 | `search_results/code.html` | #5 Search results (P1) | Both | **Med** — prefilled "oxblood", 3 results, sort select, hidden empty state, dev button "Preview empty state"; missing filters, popular collections, recent-searches dropdown; stub JS only |
| 6 | `sizing_guide/code.html` | #6 Sizing guide (P1) | Both | **Med** — 3 measure steps (text only, no illustrations), size chart 0–9 with mm + finger columns, between-size tip, ₹199 kit callout, FAQ link; minimal footer; buttons static |
| 7 | `application_removal_guide/code.html` | #7 Application & removal guide (P1) | Both | **Med** — CTA, base64 preview of instruction card, 6 apply + 6 remove text cards (32 px numbered circles); **no per-step illustrations** (exist only inside the raster card), no video placeholder, no Care-guide link; minimal footer |
| 8 | `about_veraah/code.html` | #8 About / brand story (P1) | Both | **Med–High** — swan hero, values row, Oxblood founder band with photo + note; missing display-font brand-story pull quotes, standalone Oxblood band with wax-seal mark; minimal footer |
| 9 | `contact/code.html` | #9 Contact (P1) | Both | **High** — info panel (care@veraah.in, @veraahh, FAQ/sizing links) + form + hidden success card; missing field-level error states and shipping link; button has no handler |
| 10 | `faq/code.html` | #10 FAQ (P1) | Both | **Low–Med** — only 4 Q&As in 4 `<details>`, 5 chips but **Returns missing**, search/chips non-functional, "Still need help?" card present |
| 11 | `new_arrivals_sale/code.html` | #11 New arrivals / Bestsellers / Sale (P2) | Both | **Med** — one page combining chips All/New Arrivals/Bestsellers/Sale, 4 static cards with sale strikethrough; missing real routes/filtering/load-more; nav/footer minimal |
| 12 | `gift_cards/code.html` | #12 Gift cards (P2) | Both | **Med** — preview card, amount chips ₹500/₹1,000/₹2,000/₹3,500, recipient fields, note; **missing custom amount & delivery date**; JS only swaps preview amount; add-to-bag is a link |
| 13 | `bundles_gift_sets/code.html` | #13 Bundles / gift sets (P2) | Both | **Med** — 3 bundle cards with save badges; **no bundle detail page** ("set detail variant of Product page"); static add links; minimal footer |
| 14 | `custom_order_request/code.html` | #14 Custom order request (P2) | Both | **Med** — progress labels 1–4 but single stacked form; **no reference/photo upload areas**, no true step flow; success panel present; stub JS |
| 15 | `lookbook_gallery/code.html` | #15 Lookbook / gallery (P2) | Both | **Med–High** — 6-image grid + "Shop this look" modal (`openLook` uses broken `../../images/...`); not masonry; minimal footer |
| 16 | `journal/code.html` | #16 Journal list + article (P2) | Both | **Low–Med** — list only (featured story links to application guide, 2-card grid); 3 articles; **no article template**, no category chips; minimal footer |
| 17 | `reviews_photos/code.html` | #17 Reviews & customer photos (P2) | Both | **Med** — 4.9/184 summary + 5/4/3-star bars (166/14/4), 3 review cards with photos; no rating/photo filters, "Write a review" is static; minimal footer |
| 18 | `cart_drawer/code.html` | #18 Cart drawer (P1) | Both (panel) | **High** — 420 px panel, progress bar, 2 items, empty state, subtotal/footer; gaps: 36 px qty buttons, `shadow-lg`, `min-h-[884px]` artifact, empty state lacks bestseller suggestions, no "View bag" link; standalone (no shell) |
| 19 | `cart_page/code.html` | #19 Cart page (P1) | Both | **Med** — 2 items, 40 px qty steppers, summary with promo + prefilled PIN 400050 static estimate, "Complete the ritual" 2 cards; **no empty state**, all static; nav bag icon only; minimal footer |
| 20 | `checkout/code.html` | #20 Checkout (P1) | Both | **Med** — focused header, collapsible mobile summary, contact/address/payment (UPI apps, Card, COD +₹50), sticky desktop summary, promo, mobile sticky place-order button outside form; **missing shipping method, wallets, validation errors, processing, failed/retry, handlers**; account link `home#account`; minimal footer |
| 21 | `order_confirmation/code.html` | #21 Order confirmation (P1) | Both | **Med–High** — check mark, #VRH-2048, address, ETA, summary paid via UPI, 3 next steps, Track/Continue CTAs; **missing guest create-account prompt, suggested products**; minimal header/footer |
| 22 | `order_tracking/code.html` | #22 Order tracking (P2) | Both | **High** — prefilled lookup (#VRH-2046), 5-step timeline with timestamps, courier link, parcel items; form stub only; full footer with 4 columns |
| 23 | `wishlist/code.html` | #23 Wishlist (P2) | Both | **Med–High** — 3 cards, remove hearts, "Move to bag", hidden empty state; **prices disagree with catalogue** (₹1,399/₹1,499/₹1,299); static; full footer |
| 24 | `sign_in_register/code.html` | #24 Login / sign up / forgot (P1) | Both | **Med–High** — minimal header, lavender swan art panel, 3 tabs (sign in / create / reset), Google button, guest link; reset has no confirmation state; inputs static; no validation |
| 25 | `account_dashboard/code.html` | #25 Account dashboard (P1) | Both | **High** — desktop sidebar, greeting, 4 quick-link cards, latest order card; links wrong (saved sizes→sizing guide, addresses→checkout, wishlist→shop, sign out→auth); minimal footer; nav uses "How to apply" instead of "Journal" |
| 26 | `order_history/code.html` | #26 Order history & detail (P1) | Both | **Med–High** — 2 orders list + detail panel with 4-step timeline, items, Reorder/Request return; **missing delivery address, payment summary, invoice download**; minimal footer |
| 27 | `saved_sizes_addresses/code.html` | #27 Saved sizes & addresses (P2) | Both | **High** — left/right hand finger-size cards (L 2-5-4-5-8 / R 2-5-4-6-8), address book with default/edit/set-default; static buttons; full footer |
| 28 | `return_exchange_request/code.html` | #28 Return / exchange request (P2) | Both | **High** — order+item select, resolution radios, reason select, photo upload label, submit → hidden success #RET-412; stub JS; full footer |
| 29 | `shipping_policies/code.html` | #29 Policy pages ×4 (P1) | Both | **Med** — one combined page (shipping, returns, privacy, terms) with sticky desktop TOC and "Last updated: December 1, 2026"; SCREEN.md requires **4 pages** on one template; minimal footer |
| 30 | `care_reuse_guide/code.html` | #30 Care & reuse guide (P2) | Both | **Med** — 2×2 cards (Cleaning, Storage, Reapplying, Daily Care), CTA; **no illustrations**; custom minimal nav; full-ish footer |
| 31 | `404_maintenance/code.html` | #31 404 + maintenance (P1) | Both | **Med** — Oxblood full page with both views combined behind dev toggle "Preview maintenance mode"; wax-seal-like icon, 404 CTAs, maintenance email input (no handler); must be split into two pages and toggle removed |
| 32 | `admin_dashboard/code.html` | #32 Admin dashboard (P1) | Both | **Med–High** — Oxblood sidebar (Dashboard/Products/Inventory/Orders), mobile top header + bottom nav, 4 metric cards, 7-day CSS bar chart with 7D/30D buttons, low stock list, recent orders table; **missing top products**, chart not interactive |
| 33 | `admin_products_variants/code.html` | #33 Products & variants (P1) | Both | **Med** — searchable list + editor (title, base price, 4-row variant table SKUs/stock, Save); **missing description, image drag-reorder, collection, per-variant price, SEO fields, publish toggle, New set action** |
| 34 | `admin_inventory/code.html` | #34 Inventory (P1) | Both | **Med** — 3-row table with −/+ stock JS, low-stock badge, adjustment history; filters non-functional, no inline edit validation |
| 35 | `admin_orders/code.html` | #35 Orders (P1) | Both | **Med** — status tabs All(14)/New(4)/Packed(3)/Shipped(7), 2 orders list, fulfilment panel (status select, address, items, tracking field, label, refund, mark shipped); **missing search, date filter, cancelled/refunded tabs, payment status, internal notes** |
| 36 | `admin_customers/code.html` | #36 Customers (P2) | Both | **Med–High** — search, 3-row table, detail card (VIP, spend, saved sizes, notes); static; sidebar shows subset of nav items |
| 37 | `admin_discounts/code.html` | #37 Discounts (P2) | Both | **Med–High** — 3 codes table, create form (code, %/₹, value, min order, limit, dates); no status toggle, stub submit |
| 38 | `admin_custom_orders/code.html` | #38 Custom order requests (P2) | Both | **Med–High** — 2 requests, detail panel with reference photo, measurements/notes, quote form; select/status static |
| 39 | `admin_reviews/code.html` | #39 Reviews moderation (P2) | Both | **Med** — 2 moderation cards with Approve/Reply/Hide, rating & product filter selects; static, no Pending/Published filter behaviour |
| 40 | `admin_content_manager/code.html` | #40 Content manager (P2) | Both | **Med** — Journal post editor (title, schedule, cover, toolbar buttons, body), Save draft/Schedule publish; **FAQ items & Banners tabs are dead buttons**, toolbar non-functional |
| 41 | `admin_settings/code.html` | #41 Settings (P2) | Both | **Med** — store details, free-shipping threshold, GST 18 %, payment gateways (Razorpay Live, COD Enabled), team roles; **missing shipping zones/rates, email templates, payment keys, role editing**; static Save |

**Missing SCREEN.md screens / sub-views in the export.**
- No SCREEN.md screen is missing an export: all 41 rows have one `code.html`.
- **Sub-views required by SCREEN.md that have no Stitch layout:**
  1. Journal **article page** (`journal/code.html` is list-only, SCREEN.md #16) → build `journal/[slug].astro`.
  2. **Bundle set detail** variant of Product page (SCREEN.md #13) → build `bundles/[slug].astro`.
  3. **Four separate policy pages** (SCREEN.md #29) → build `policies/[slug].astro` ×4 from content collection (layout mirrors the combined export's sticky-TOC template).
  4. **Standalone maintenance page** (SCREEN.md #31) separated from 404.
  5. **Collections index** — implied by the navbar "Collections" link and three home collection tiles, no export exists → add a small `/collections/` hub reusing collection tiles.
  6. **Mobile filter bottom sheet** for the full filter set (colour, price range, finish) — only a partial sheet exists.
  7. **Product reviews block with customer photos**, "Complete the look", "You may also like" on product detail (SCREEN.md #4) — present only on the standalone `reviews_photos` export; rebuild as shared components.
  8. **Order confirmation guest create-account prompt & suggestions** (SCREEN.md #21).
  9. **Order detail** delivery address / payment summary / invoice download (SCREEN.md #26) — list+panel are combined in `order_history/code.html`.
  10. **Checkout shipping-method, wallet, processing, failed/retry states** (SCREEN.md #20).
  11. **Admin product editor fields** (description, images reorder, collection, per-variant price, SEO, publish toggle) and **Settings** zones/email templates/payment keys/role editing; **Content manager** FAQ & Banners editors; **Dashboard** top products.
- **Images:** 5 local PNGs exist (listed below); every product/collection/Instagram/lookbook/journal/review photo in the exports is a remote `lh3.googleusercontent.com/aida/...` URL, not a local asset. Placeholders required — see §11 for the full list.

**Local brand assets available to copy (from `./veraah/*/screen.png`, read-only source):**
| File | Dimensions | Use |
|---|---|---|
| `veraah_2cab66.png/screen.png` | 1080×1080 | VE monogram reference → favicon/apple-touch icon/small mark (recreate as crisp SVG) |
| `v_e_r_a_a_h_32170d.png/screen.png` | 1181×1417 | Editorial wax-seal/letter photo → hero/brand-story/founder/OG fallback |
| `gemini_generated_image_nbvm9vnbvm9vnbvm_420c8d.png/screen.png` | 1600×900 | Parchment floral flourish VE frame → ornamental hero/story corners |
| `gemini_generated_image_w6te4tw6te4tw6te_68be3b.png/screen.png` | 1600×900 | Oil-painted swans (lavender/blush/cream) → hero art, About header, auth art panel, journal cover |
| `veraah_application_instructions_10x12cm_aeaefd.png/screen.png` | 929×1115 | "How to apply / How to remove" 6+6 illustrated card → guide preview + reference for step illustrations |

---

## 3. Conflicts, Gaps & Resolutions

Default rule: **DESIGN.md wins** for visuals/tokens/components; **SCREEN.md wins** for required elements/states/routes. Stitch exports are treated as layout references only. `P1` = resolve in Phase 1, `P2` = Phase 2, `All` = affects every phase.

### 3.1 Design-system & shell conflicts

| ID | Where seen | Conflict / gap | Resolution |
|---|---|---|---|
| C-01 | home, shop, wishlist, order_tracking vs collection, guides, about, contact, faq, cart, account, order_history (All) | Navbar varies per screen: some have hamburger + 5 links + search/account/wishlist/bag; others show a mobile back arrow and only search+bag or bag alone; some swap "Journal" for "How to apply" | One `Navbar.astro` + `MobileMenu`/`HeaderActions` islands on every storefront page: 5 links **Shop · Collections · Sizing guide · Journal · About**; icons **search, account, wishlist, bag+count**; mobile hamburger opens full-height Oxblood drawer. Focused flows use `MinimalHeader` (checkout: "Back to bag", wordmark, secure lock; auth: "Back to store" + wordmark; confirmation: wordmark only; 404/maintenance: none). |
| C-02 | home, shop, order_tracking, wishlist, saved_sizes, returns vs most other exports (All) | Footer is full 4-column on some pages, single-line wordmark+© on most, absent on cart drawer/checkout/confirmation/404, "custom" on guides | DESIGN.md full Oxblood footer (Shop / Help / Brand / Legal, newsletter mini-form, gold social icons, @veraahh, payment icons, legal row) on every storefront page except focused flows: checkout/confirmation/auth use minimal footer (wordmark + © + legal links); cart drawer has none; 404/maintenance have handle only. |
| C-03 | home announcement bar vs design_84013d.md §6 | Stitch uses `label-sm` (0.15em); DESIGN.md table says announcement 12px uppercase tracking 0.15em while eyebrow is 0.3em | Announcement bar token = 12px Jost 500, uppercase, tracking `0.15em`, Oxblood bg, Parchment text. Standard copy: *"Complimentary shipping across India above ₹1,499"*; drop-specific copy allowed on campaign pages via prop. |
| C-04 | home apply strip / sizing teaser; sizing_guide; faq; wishlist | Buttons and chips use Stitch Tailwind tokens like `font-body text-headline-sm` on prices/CTAs; Material Symbols icons; inline/arbitrary colours | Rebuild with Veraah utilities (`font-display`, `text-h1`, `text-price`, `font-label`), **lucide-react** icons only, colours only from `@theme` tokens; `no-restricted-syntax`/grep check for hex outside `global.css`. |
| C-05 | shop, collection, home, new_arrivals | Product grid: Shop uses 2→3 cols (`md:grid-cols-3`), no 4-col desktop; gap differs | `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-lg` (24 px) per DESIGN.md on all listing surfaces. |
| C-06 | product card in Stitch | Missing second-image hover, 12 px inner padding, 4:5 ratio variations, quick-add behaviour | `ProductCard` per DESIGN: Ivory, 1 px Blush border, radius 4 px, 12 px padding, 4:5 image (Blush placeholder), name 15 px Jost Charcoal, price Burgundy, meta muted, hover second image + 4 % zoom, sale/new badges, full-width Add to bag (desktop) / quick-add icon (mobile) — ≥44 px. |
| C-07 | product_detail chips, faq chips, filters | Selected state relies on fill only in places; chip sizes sometimes <44 px | Selected = Burgundy fill + Parchment text + `Check` icon + `aria-pressed`; unselected = Ivory, 1 px Blush border, Charcoal; min-height 44 px, min-width 44 px. |
| C-08 | cart_drawer, cart_page | Qty steppers 36 px / 40 px; drawer `shadow-lg`; drawer `min-h-[884px]`; backdrop `bg-deep-oxblood/40` | Stepper buttons 44×44 px (icons `Minus`/`Plus`, `aria-label`); drawer `shadow-popover` = `0 8px 24px rgba(63,7,12,0.12)`; full-height `h-dvh` flex column with sticky footer; backdrop `bg-deep-oxblood/40` (allowed opacity token). |
| C-09 | all exports | Stitch `data-stitch-*`, `data-design-text-token`, `Preview empty state` (search), `Preview maintenance mode` (404), prefilled demo values (search "oxblood", PIN 400050, tracking #VRH-2046, email tara.kapoor@…) | No Stitch attributes or debug controls in new code. Inputs start empty unless a state fixture is explicitly requested (`/search?q=oxblood` only via URL, `/track-order` empty with helper example). Empty/error/loading/success states are real app states. |
| C-10 | typography rules | Stitch uses Cormorant for some prices/body fragments; long paragraphs occasionally in display font | Display font only for headings/quotes/wordmark/numerals in step circles; body, UI labels, prices (Jost 500 Burgundy), forms = Jost. |
| C-11 | icons/imagery | Stitch uses Material Symbols (`spa`, `favorite`, `shopping_bag`, `arrow_back`, `dashboard`, etc.) and no wax-seal mark (uses `spa` in brand story and 404) | Lucide equivalents (`Search`, `User`, `Heart`, `ShoppingBag`, `Menu`, `ArrowLeft`, `Check`, `Minus`, `Plus`, `X`, `ChevronDown`, `Star`, etc.); create a custom **wax-seal rose SVG mark** (`public/illustrations/wax-seal-rose.svg`) used in brand-story band, loader, 404, "made with love" badge; VE monogram SVG for favicon. |

### 3.2 Functional & state gaps (SCREEN.md vs exports)

| ID | Screen | Gap in Stitch | Resolution |
|---|---|---|---|
| C-12 | Shop (#2) | Missing colour filter, price-range filter, working sort (featured/newest/price asc/desc), "Load more", loading skeletons, real no-results state with "Clear filters"; mobile sheet only Shape | `CatalogExplorer` island: filters **Shape, Length, Colour, Finish, Price range** (dual preset buckets or min/max), sort select 4 options, URL query sync (`?shape=&length=&colour=&finish=&min=&max=&sort=`), "Load more" (6 per page from 10 sets+tools or full sets), Blush skeleton while simulating hydration (300 ms), empty state + Clear filters; mobile bottom sheet with all filters, Reset/Apply; desktop sticky filter column ≥1024 px. |
| C-13 | Collection (#3) | Only one collection; chips hardcoded; no mid-grid editorial; no sort/filter logic | `getStaticPaths` for `evening-oxblood`, `swan-lake-pearl`, `french-atelier` from content/data; banner + shared `CatalogExplorer` preset by collection; optional editorial block after first 4 cards (only when products > 4); "Craftsmanship Note" retained. |
| C-14 | Product detail (#4) | Dangling `#reviews`; no reviews/photos block; no "Complete the look"; no "You may also like"; how-to-apply/remove merged; no Notify me field; no unavailable-variant state; add-to-bag doesn't open drawer; broken `../../images/...` thumbnail swap | Rebuild as static product route + `ProductPurchasePanel` island: chained selectors Shape → Length → Size set (plus 24-Nail Full Set), unavailable combos disabled with "Sold out in this shade/size" message, dynamic price/SKU/stock, qty stepper (44 px), Add to bag → updates store + **opens cart drawer + toast**, wishlist toggle, Notify me email field when variant stock = 0 (mock success). Below: **4 accordions** (What's in the box, How to apply, How to remove, Shipping & returns) as native `<details>` with gold hairlines + smooth height, **Reviews** block with rating summary and customer photo cards (`ReviewSummary`, `ReviewCard` shared with `/reviews/`), **Complete the look** (tools: adhesive tabs, brush-on glue, cuticle pusher via `getRelatedProducts` category tools), **You may also like** (4 products). Mobile sticky bottom bar (price + Add to bag). `ProductGallery` island: vertical thumbnails ≥1024 px, horizontal swipe/scroll + dots on mobile. |
| C-15 | Search (#5) | Prefilled "oxblood"; no filters; no suggested collections; no recent-searches dropdown; stub JS; dev button | `SearchExperience` island (`/search/?q=`): empty state with popular searches (Oxblood, Swan Lake Pearl, French Tips, Sizing Kit, Bridal) + suggested collection cards; while typing, recent searches dropdown (localStorage, max 5, clearable); results with count, filter chips (Shape, Length, Colour) + sort (Relevance, Price low→high, high→low); no-results state with suggestions + "Show all results". Debounced client search over `searchProducts()` (fuzzy over name, collection, colour, tags, shape, finish). |
| C-16 | Sizing guide (#6) | No illustrations for 3 steps; kit button dead; minimal nav/footer | 3 step cards with SVG line illustrations (measure tape, compare chart, choose size; Burgundy/cream style); full 0–9 chart retained; between-sizes tip; Oxblood sizing-kit callout wired to `addItem('sizing-kit')` + cart drawer; link to FAQ (`/faq/?category=sizing`); standard navbar/footer. |
| C-17 | Apply & remove (#7) | Only reference raster card; 6+6 steps are text cards; no video placeholder; no care-guide link; minimal nav/footer | Two sections (How to apply / How to remove) of 6 illustrated steps each in 3-col grid (2 tablet, 1 mobile), SVG illustrations matching the instruction card, numbered Oxblood circles; keep instruction-card image as printable reference (`<Image>`); video placeholder card ("Video walkthrough coming soon" with `Play` icon, no fake player); link to `/care-guide/`; "Shop adhesive & tools" → `/shop/?category=tools`; standard navbar/footer. |
| C-18 | About (#8) | Missing display pull quotes & standalone Oxblood wax-seal band; minimal footer | Keep swan header + values + founder note; add display-font pull-quote block(s), Oxblood band with wax-seal mark + gold hairlines (DESIGN.md §6/§9), CTA "Shop the collection" → `/collections/`; standard navbar/footer. |
| C-19 | Contact (#9) | No field-level errors; no shipping link; submit does nothing | `ContactForm` island with Zod validation (name ≥2, valid email, optional order number pattern `^#?VRH-\d{4}$`, message ≥10), error text + `aria-describedby`, success card "Note received" (`role="status"`), quick links FAQ / Sizing guide / Shipping policy; mock `submitContactForm`. |
| C-20 | FAQ (#10) | Only 4 Q&As, no Returns category, chips/search dead | Content collection `faq` (~20–24 Markdown entries across Sizing, Application, Shipping, Returns, Care) seeded from the 4 Stitch answers + copy written in Veraah voice (flag for review); `FaqExplorer` island: search (question+answer), category chips incl. Returns, accordion with gold hairlines, URL `?category=`; "Still need help?" contact card. |
| C-21 | Policies (#29) | One combined page; SCREEN.md requires 4 pages on one reusable template | Content collection `policies` with 4 Markdown files (shipping-policy, returns-policy, privacy-policy, terms-of-service), frontmatter `title, description, lastUpdated, order, summary`; `/policies/[slug]/` one template: eyebrow, display H1, "Last updated", sticky desktop TOC (`render()` headings) + mobile collapsible TOC, readable 65ch column; `/policies/` index lists all four (we keep the combined legal second half from `shipping_policies/code.html` as source copy, split by section). |
| C-22 | 404 & maintenance (#31) | Both states in one file behind dev toggle; maintenance form dead | `src/pages/404.astro` (noindex, Oxblood, wax-seal mark, "This page has slipped away", Return home + Shop all sets) and `src/pages/maintenance.astro` ("Atelier Refresh / We'll be back soon", email notify form → mock success toast). No toggle. |
| C-23 | Cart drawer (#18) | Empty state lacks bestseller suggestions; no "View bag" link; qty <44 px; height artifact | Full drawer states: items with free-shipping progress bar (remaining amount to ₹1,499 or "You've unlocked complimentary shipping"), line items (thumb, name, options, qty stepper 44 px, Remove), sticky footer subtotal + "Proceed to checkout" + "View bag" link; empty state with "Continue shopping" + 2 bestseller suggestions (`ProductCard` compact); focus trap, ESC, scroll lock, `role="dialog"` `aria-modal`, focus return. |
| C-24 | Cart page (#19) | No empty state; all static; PIN estimate static; no logic | `CartPage` island: items list, promo code form with `validateDiscount` (VERAAH10 / VELVET250; error for invalid/expired/below minimum), PIN code estimate (`estimateDelivery`: 6-digit validation, mock ETA 2–4 days, serviceable message), summary (subtotal, discount, shipping: Complimentary ≥₹1,499 else ₹79, total), "Proceed to checkout", "You may also like" row, empty state. |
| C-25 | Checkout (#20) | Missing shipping method, wallets, validation errors, processing, failed/retry; promo static; mobile Place order button outside form with no handler; account link `home#account` | `CheckoutForm` island: contact (email + phone), delivery address (first/last, street, city, state select, PIN 6-digit), **shipping method** (Standard ₹79 / free ≥₹1,499, 2–4 business days; Express ₹149, 1–2 business days), payment radios: UPI apps (GPay/PhonePe/Paytm), Card (number/expiry/CVV, mock), Wallets (Paytm/PhonePe wallet, mock), COD (+₹50) — with helper note "Demo checkout — no real payment is taken"; Zod validation per field on blur/submit, error helpers, `aria-invalid`; simulated processing overlay (wax-seal loader, 1.2 s); deterministic failure path via documented test card ending `0002` (no visible dev controls) → payment failed banner with Retry; success → `createOrder()` → `orderStore` → navigate `/order-confirmation/`. Mobile: collapsible summary bar at top, sticky bottom Total + Place order inside form (`form="checkout-form"`). Sign in link → `/account/login/?redirect=/checkout/`. Promo in summary (same validator). Order includes shipping method, payment method, totals, address, email, items. |
| C-26 | Order confirmation (#21) | Missing guest create-account prompt, suggested products; static #VRH-2048 | `OrderConfirmation` island reads `orderStore` (persisted last order from `createOrder`; direct visit without order shows empty-state card with links to Shop/Home, not a fake order). Shows thank-you headline, order number, items+totals, delivery address & ETA, payment summary, "What happens next" 3 steps, "Create an account" prompt for guests, suggested products row (from `lib/api`), Track order (→ `/track-order/?order=…`), Continue shopping. Noindex. |
| C-27 | Order tracking (#22) | Static prefilled lookup; form stub | `OrderTracking` island: order number + email form (Zod), looks up mock orders via `trackOrder()`, error state for unknown, status timeline 5 steps (Placed, Packed, Shipped, Out for delivery, Delivered) with timestamps, courier link placeholder, parcel items; deep-link `?order=VRH-2046&email=`. |
| C-28 | Wishlist (#23) | Static; inconsistent prices; remove does nothing | `WishlistPage` island reading `wishlistStore` product slugs, products resolved live from `lib/api` (real prices/badges); heart remove; "Move to bag" adds default variant and opens cart drawer; count "N saved sets"; empty state with Shop now. Routed in Phase 1 (store + icon exist from Phase c) with full page delivered in Phase h per SCREEN.md phasing. |
| C-29 | Auth (#24) | Reset has no confirmation state; stubbed links; no validation | `AuthForms` island: tabs/links Sign in · Create account · Reset (URL `?mode=`), Zod validation (email, password ≥8, name, confirm password), show/hide password, "Continue with Google" mock toast, sign-in/create mock `signIn`/`signUp` → `authStore` → redirect `?redirect=` or `/account/`; reset → inline confirmation "Check your inbox" state; guest checkout link → `/checkout/`. |
| C-30 | Account dashboard (#25) | Wrong links (saved sizes → sizing guide, addresses → checkout, wishlist → shop, sign out → auth); nav mismatch | `AccountOverview` island with mock auth guard (if no `authStore.user`, redirect `/account/login/?redirect=/account/`); links → `/account/orders/`, `/account/saved/`, `/account/saved/#addresses`, `/wishlist/`; sign out clears mock auth → `/`; server-rendered shell but data from stores. |
| C-31 | Order history & detail (#26) | Detail missing delivery address, payment summary, invoice download; list/detail static | `AccountOrders` island: list from mock orders + orders created locally (`mock-db`), status chips, total, date; two-pane on desktop / stacked on mobile with `?order=` selection; detail adds delivery address, payment summary, 4-step timeline, items, **Download invoice** (generates a text/HTML invoice blob via `URL.createObjectURL`), Reorder (adds items and opens drawer), Request return (→ `/account/returns/?order=…`). Empty state for no orders. |
| C-32 | Saved sizes & addresses (#27) | Static buttons | `SavedSizesAddresses` island: left/right hand editor with 5 finger sizes (select 0–9), "Standard M" summary, save toast; address book add/edit/set-default/delete in local state persisted to `localStorage` (`veraah:account:v1`). |
| C-33 | Return / exchange request (#28) | Static; file input unstyled; stub JS | `ReturnRequestForm` island: order+item select (from mock orders), resolution radios (Size Exchange / Refund to Source), reason select, optional photo upload (client-side preview only; never uploaded), Zod validation, confirmation panel with request id `#RET-###` and instructions; empty/error states. |
| C-34 | Care & reuse guide (#30) | Text-only cards, no illustrations; custom minimal nav | Static page with 4 cards (Cleaning, Storage, Reapplying, Daily Care) each with SVG line illustration, "Shop adhesive & care tools" → `/shop/?category=tools`, link back to apply/remove guide; standard navbar/footer. |
| C-35 | New arrivals / Bestsellers / Sale (#11) | One merged export; static chips | Three routes `/new-arrivals/`, `/bestsellers/`, `/sale/` (+ optional query `?tab=` on a hub) sharing `CatalogExplorer` with preset (`tags` filter) and campaign banner: New arrivals (new), Bestsellers (bestseller + sorted), Sale (sale tag + struck compare-at price). Sale cards show Rose Wax "Sale" tag and original price struck through. |
| C-36 | Gift cards (#12) | No custom amount, no delivery date; stub JS | `GiftCardForm` island: live preview card (amount updates), amount chips ₹500 / ₹1,000 / ₹2,000 / ₹3,500 + **Custom amount** (₹500–₹10,000), recipient name/email, personal note, **delivery date picker** (min today), Zod validation, "Add gift card to bag" → `addItem` gift-card line → opens cart drawer. Gift card is a distinct cart line type (no shipping). |
| C-37 | Bundles (#13) | No bundle detail page; static add buttons | `/bundles/` static grid of 3 bundles with contents, save badge; `/bundles/[slug]/` detail template (gallery/illustration, contents list with product cards, "You save ₹X", Add bundle to bag → cart lines or bundle line with contents, sticky mobile bar); data in `bundles.ts`. |
| C-38 | Custom order (#14) | Single stacked form, no upload areas, fake progress | `CustomOrderForm` island: real 4-step flow with progress indicator (1 Sizing → 2 Design → 3 Timeline → 4 Contact), per-step Zod validation, text measurements or photo upload areas (drag/drop + click, client preview only), design notes/reference images, budget select + event date, contact name/email-or-WhatsApp; review step; submit → `submitCustomOrder()` → confirmation screen "Request received" + reference id `#CUS-…`. |
| C-39 | Lookbook (#15) | Broken image paths in JS; simple grid | `LookbookGallery` island: masonry-style CSS columns grid (2 mobile / 3 desktop) from `lookbook.ts`; click opens modal (focus trap, ESC, close button) with image, product name, meta, price, "Shop this set" → `/products/[slug]/`; placeholder images. |
| C-40 | Journal (#16) | No article template, no category chips, featured links to application guide | Content collection `journal` (3+ Markdown posts). `/journal/` list: featured story + category chips (Style Notes, Care & Reuse, Rituals, Behind the Atelier) + 2-col card grid. `/journal/[slug]/` article: hero image, display title, meta (category, read time), readable 65ch prose (`@tailwindcss/typography`), inline product card(s) from frontmatter `relatedProducts`, related articles, newsletter signup island, back-to-journal link. |
| C-41 | Reviews (#17) | No filters, static write-review; rating summary not linked to product reviews | `ReviewsExplorer` island: overall 4.9/184 summary with distribution bars (166/14/4) + filters (rating, with photos, product), review cards (name, city, rating, shape+size purchased, text, photo placeholder), "Write a review" opens modal form (name, product, rating, text, optional photo preview) → adds pending review to local state + toast; `/products/[slug]/` shows the same `RatingSummary`/`ReviewCard` components filtered to that product. |
| C-42 | Admin dashboard (#32) | Missing top products; chart static; 7D/30D buttons dead | `AdminDashboard` island: 4 metric cards, working 7D/30D chart toggle (SVG/CSS bars from mock series), low-stock alerts from inventory data, recent orders table, **top products** card added; date in header = current date. |
| C-43 | Admin products (#33) | Editor missing description/images/collection/SEO/publish toggle/New set | `AdminProducts` island: searchable product list (image, name, status, stock, price), "New set" action (adds draft), editor with title, description, base price, collection select, image list with up/down reorder (mock), variant builder table **Shape × Length × Size** with per-variant SKU, price, stock, publish toggle (the shop makes the slug, meta title and description itself), Save changes → toast + updates local mock db. |
| C-44 | Admin inventory (#34) | Filters dead, limited rows | `AdminInventory` island: full variant table from mock catalogue, All SKUs / Low stock (n) filter, search, −/+ inline stock adjust (44 px buttons, clamps ≥0, optimistic update + toast), adjustment history log appended on change. |
| C-45 | Admin orders (#35) | Missing search/date filter/cancelled/refunded/payment status/internal notes; sidebar subset | `AdminOrders` island: status tabs All/New/Packed/Shipped/Delivered/Cancelled/Refunded with counts, search by order/customer, date filter; detail panel: status select, customer & address, payment status (Paid via UPI / COD pending), items, tracking number + courier select + Generate label (mock), Mark as shipped, Issue refund (confirm dialog), internal notes textarea, Save → toast. |
| C-46 | Admin customers/discounts/custom orders/reviews/content/settings (#36–41) | Static lists/forms; missing status toggles, editors, settings sections; sidebar nav differs per export (Phase 2 exports hide Products/Inventory/Customers/Discounts) | Unified admin shell with all 10 sections; each screen gets mock-persistent React island: Customers (search, table, profile with orders/spend/sizes/notes), Discounts (list + status toggle + create form with validation), Custom orders (list with status, detail with photos/notes, quote field, Send quote → status Quote sent), Reviews (approve/hide/reply actions + rating/product/status filters), Content (working tabs Journal posts / FAQ items / Banners; post editor with formatting toolbar that wraps selection, cover image picker, Save draft / Schedule publish toast; FAQ list editor), Settings (store details, shipping rates & zones, taxes, payment keys shown masked, email templates, team & roles with editable roles, Save toast). |

### 3.3 Catalogue, copy & data conflicts

| ID | Where seen | Conflict / gap | Resolution |
|---|---|---|---|
| C-47 | home bestsellers vs new_arrivals_sale vs wishlist vs lookbook vs shop vs product_detail | Price/badge inconsistencies for the same product: **Champagne Silk** ₹1,399 (home, lookbook, shop) vs ₹1,199 sale (new_arrivals_sale, was ₹1,499); **Velvet Oxblood** ₹1,399 (wishlist) vs ₹1,299 (everywhere else); **Swan Lake Pearl** ₹1,499 (wishlist) vs ₹1,199 (everywhere else); **Rose Wax French** ₹1,099 sale (was ₹1,399) consistent; Wishlist shows no sale badges | **Single catalogue source of truth** (`src/data/products.ts`): Velvet Oxblood ₹1,299 (new, bestseller), Swan Lake Pearl ₹1,199 (bestseller), Rose Wax French ₹1,099 compare-at ₹1,399 (sale, bestseller), Champagne Silk ₹1,399 (bestseller, no sale), Lavender Mist ₹1,249 (new), Atelier Keepsake ₹2,499. Wishlist/lookbook/search/cart all read the same record; badges & prices derived, never duplicated in copy. Sale page then features Rose Wax French (and other `sale`-tagged items). Flag for user: keep Champagne Silk as full-price bestseller (default) or move to sale at ₹1,199. |
| C-48 | shop ("Showing 6 of 18 sets"), lookbook (6), home (4 bestsellers, 3 collections), admin inventory/product counts | Only 6 nail sets exist in Stitch, no tools/sizing-kit product records although "Add sizing kit", "Shop adhesive & tools", "Complete the look" and "24-pack jelly tabs / brush-on glue / extra adhesive kit" are referenced; "18 sets" is static copy; admin says Velvet Oxblood 12 variants, Swan Lake 8, Rose Wax 8 | Seed **6 nail sets + 4 tools = 10 products**: `velvet-oxblood`, `swan-lake-pearl`, `rose-wax-french`, `champagne-silk`, `lavender-mist`, `atelier-keepsake`; tools `sizing-kit` ₹199 (10-tip, sizes 0–9), `adhesive-tabs-24` ₹149, `brush-on-glue` ₹199, `cuticle-pusher` ₹99 (placeholder prices — open question). Catalog counts are computed ("Showing 6 of 6 sets"), never hard-coded. Variants are generated from declared shapes×lengths×sizes per product so admin counts always match; Stitch's "12/8/8 variants" is treated as illustrative. Option to expand to 18 sets later without code changes. |
| C-49 | product_detail ("Autumn Velvet Collection" eyebrow) vs home ("Autumn Velvet Drop") vs collection ("Evening Oxblood", "Collection 01") | Product eyebrow names a collection that doesn't exist in the 3 collections row; seasonal copy varies | Collections = **Evening Oxblood** (Collection 01: Velvet Oxblood, Rose Wax French, Champagne Silk, Atelier Keepsake), **Swan Lake Pearl** (Collection 02: Swan Lake Pearl, Lavender Mist), **French Atelier** (Collection 03: Rose Wax French, Champagne Silk) — membership is many-to-many (`collectionSlugs[]`, first entry = primary, drives product eyebrow/breadcrumb; Velvet Oxblood eyebrow becomes "Evening Oxblood Collection"). "Autumn Velvet Drop" is kept only as the home hero campaign eyebrow (editable copy). |
| C-50 | home story band, 404, about, brand story | Uses `spa` icon instead of wax-seal rose mark; DESIGN requires wax-seal motif in brand-story band, loader, favicon, "made with love" badge | Custom `WaxSeal` SVG mark (rose/wax-seal line art in Rose Wax/Burgundy) used in brand-story band, About Oxblood band, loader, 404/maintenance, "made with love" badge; VE monogram → favicon/apple-touch/small spaces. |
| C-51 | Stitch dates, orders, customers ("Dec 15, 2026", "#VRH-2048", "Tuesday, Dec 15, 2026") | Fixed fixture dates | Mock data keeps the Stitch fixture values in `src/data/*` (orders, customers, reviews) as demo content; dynamic UI (account header, admin dashboard header, order ETA) computes from runtime date; clearly demo data. |
| C-52 | Copy tone/claims | Claims to verify before launch: "reusable up to 15 times", "stay 1–3 days with tabs / 7–14 days with glue", "zero nail damage", "flat ₹79 below ₹1,499", "dispatch within 48 h from Mumbai atelier", "7-day returns on unopened sets", "Last updated: December 1, 2026", "₹199 Sizing Kit credited back" (home) vs no credit mention elsewhere | Keep Stitch copy as the working copy baseline, but mark legal/shipping/returns/claims copy and "sizing kit credited back" as **needs business confirmation**; centralise policy constants (shipping threshold 1499, flat rate 79, express 149, COD fee 50, return window 7 days) in `store-config.ts` and policy Markdown. |
| C-53 | FAQ vs Shipping policies vs checkout | FAQ has 4 questions; policies say unopened + wax seal intact within 7 days, damaged reported within 48 h; no returns category in FAQ | Single FAQ content collection covering Sizing, Application, Shipping, Returns, Care; policy pages remain the legal source; FAQ answers link to policy pages where relevant. |
| C-54 | Sizing kit description | Admin low-stock line says "Sizing Kit · Almond · 10-tip pack", sizing guide implies a sizing kit with sizes 0–9; product page offers "24-Nail Full Set" chip | Sizing kit = "Reusable sizing kit (sizes 0–9, 10 tips)" at ₹199, single-variant tool product; `24-Nail Full Set` = size-set option on nail sets covering 24 nails (2 hands) with custom sizing request. |
| C-55 | Navbar/footer links in Stitch (`Policies.html`, `FAQ.html`, `AccountDashboard.html`, `home#sizing`, `home#account`) | Dead/relative Stitch paths | Replace with Astro routes (see §6); footer Help links: Shipping → `/policies/shipping-policy/`, Returns → `/policies/returns-policy/`, FAQ → `/faq/`, Contact → `/contact/`; Brand: About → `/about/`, Journal → `/journal/`; Legal: Privacy → `/policies/privacy-policy/`, Terms → `/policies/terms-of-service/`. |
| C-56 | Home story copy / "12-step guide" | Home apply strip says "See full 12-step guide" but guide has 6 apply + 6 remove = 12 steps; link points to product detail | Link to `/guide/apply-and-remove/`; copy retained. Home sizing CTA "Open sizing guide" → `/sizing-guide/`. |
| C-57 | All admin exports | Admin sidebar differs between Phase 1 and Phase 2 exports; mobile bottom nav only 4 items | One `AdminShell`: sidebar groups (Overview: Dashboard; Catalogue: Products, Inventory; Sales: Orders, Discounts, Custom orders; Customers; Content: Reviews, Content; Settings) with icons; mobile bottom nav shows Dashboard, Orders, Products, Inventory, More (drawer with remaining items); top mobile header VERAAH Admin; "View storefront" link. |
| C-58 | Global states | Stitch shows mostly default state; loading/error/success often hidden or absent | Every data surface implements default, loading skeleton (Blush Mauve blocks), empty state (display headline + line + primary button), error state (message + Retry), success (toast/inline panel) per SCREEN.md global rules. |

---

## 4. Design Token Mapping → Tailwind v4

Tailwind v4 is CSS-first: all tokens live in `@theme` inside `src/styles/global.css` (no `tailwind.config.js`; Vite plugin `tailwindcss()` registered in `astro.config.mjs`). Use `--color-*: initial; --font-*: initial; --radius-*: initial; --shadow-*: initial;` inside `@theme` to **drop Tailwind's default palette/shadows** so only Veraah tokens are reachable (re-add `--color-transparent: transparent; --color-current: currentColor; --color-inherit: inherit;`). No hex values anywhere outside this file.

### 4.1 Colour tokens (`--color-*` → `bg-*`, `text-*`, `border-*`, `ring-*`, `fill-*`, `divide-*`, `outline-*`)

| DESIGN.md name / semantic token | CSS variable (in `@theme`) | Hex | Typical utilities |
|---|---|---|---|
| Deep Oxblood | `--color-deep-oxblood` | `#3F070C` | `bg-deep-oxblood`, `text-parchment` |
| Burgundy | `--color-burgundy` | `#6E1B2B` | `bg-burgundy`, `text-burgundy`, `border-burgundy` |
| Rose Wax | `--color-rose-wax` | `#8E2F36` | `hover:bg-rose-wax`, `bg-rose-wax` (sale tag) |
| Parchment | `--color-parchment` | `#F6EEE2` | `bg-parchment`, `text-parchment` |
| Ivory | `--color-ivory` | `#FCF8F1` | `bg-ivory`, `text-ivory` |
| Blush Mauve | `--color-blush-mauve` | `#D8C2CA` | `bg-blush-mauve`, `border-blush-mauve`, text on dark |
| Lavender Mist | `--color-lavender-mist` | `#B9AACB` | `bg-lavender-mist` (badges, art), `ring-lavender-mist/…` |
| Champagne Gold | `--color-champagne-gold` | `#C4A672` | `border-champagne-gold` (hairlines), `text-champagne-gold` **on dark only** |
| Charcoal | `--color-charcoal` | `#2B2627` | `text-charcoal` |
| Charcoal muted (`--color-text-muted`) | `--color-charcoal-muted` | `#5E5758` | `text-charcoal-muted` |
| Success | `--color-success` | `#4F6B4A` | `text-success`, `bg-success/10` |
| Error | `--color-error` | `#A3262F` | `text-error`, `border-error` |
| Transparent helpers | `--color-transparent`, `--color-current`, `--color-inherit` | — | stock utilities |

**Semantic aliases (also in `@theme`, matching DESIGN.md names):** `--color-bg: var(--color-parchment)`, `--color-surface: var(--color-ivory)`, `--color-surface-soft: var(--color-blush-mauve)`, `--color-surface-dark: var(--color-deep-oxblood)`, `--color-text: var(--color-charcoal)`, `--color-text-muted: var(--color-charcoal-muted)`, `--color-text-on-dark: var(--color-parchment)`, `--color-text-muted-on-dark: var(--color-blush-mauve)`, `--color-primary: var(--color-burgundy)`, `--color-primary-hover: var(--color-rose-wax)`, `--color-on-primary: var(--color-parchment)`, `--color-accent-soft: var(--color-lavender-mist)`, `--color-hairline: var(--color-champagne-gold)`, `--color-border: var(--color-blush-mauve)`, `--color-sale: var(--color-rose-wax)` → utilities `bg-bg`, `bg-surface`, `text-text`, `border-hairline`, `bg-primary`, etc. Prefer the core names in markup; semantic vars exist for CSS/`@apply`/future theming. Dark-surface inverse tokens (`light.*`/`dark.*` from the YAML) are represented by component variants (`Button` `tone="on-dark"`, etc.) rather than a dark-mode switch.

### 4.2 Typography tokens (`--font-*`, `--text-*`, `--tracking-*`)

Fonts: imported once in `BaseLayout.astro` frontmatter from Fontsource (`@fontsource/cormorant-garamond/latin-500.css`, `latin-500-italic.css`, `latin-600.css`, `@fontsource/jost/latin-400.css`, `latin-500.css`).

```css
@theme {
  --font-display: "Cormorant Garamond", Georgia, serif;
  --font-body: "Jost", system-ui, sans-serif;

  /* desktop values (>=640px via sm:) */
  --text-display: 3.5rem;        --text-display--line-height: 1.1;  --text-display--font-weight: 500; --text-display--letter-spacing: -0.03125rem;
  --text-h1: 2.75rem;            --text-h1--line-height: 1.15;      --text-h1--font-weight: 500;
  --text-h2: 2rem;               --text-h2--line-height: 1.2;       --text-h2--font-weight: 500;
  --text-h3: 1.5rem;             --text-h3--line-height: 1.25;      --text-h3--font-weight: 500;
  --text-title: 1.25rem;         --text-title--line-height: 1.3;    --text-title--font-weight: 500;
  /* mobile values (base) */
  --text-display-mobile: 2.25rem; --text-display-mobile--line-height: 1.1;  --text-display-mobile--font-weight: 500;
  --text-h1-mobile: 2rem;         --text-h1-mobile--line-height: 1.15;      --text-h1-mobile--font-weight: 500;
  --text-h2-mobile: 1.625rem;     --text-h2-mobile--line-height: 1.2;       --text-h2-mobile--font-weight: 500;
  --text-h3-mobile: 1.25rem;      --text-h3-mobile--line-height: 1.25;      --text-h3-mobile--font-weight: 500;
  /* shared */
  --text-body-lg: 1.125rem;   --text-body-lg--line-height: 1.7;
  --text-body: 1rem;          --text-body--line-height: 1.7;
  --text-small: 0.875rem;     --text-small--line-height: 1.5;
  --text-eyebrow: 0.75rem;    --text-eyebrow--line-height: 1.2; --text-eyebrow--font-weight: 500; --text-eyebrow--letter-spacing: 0.3em;
  --text-button: 0.8125rem;   --text-button--line-height: 1;   --text-button--font-weight: 500;  --text-button--letter-spacing: 0.12em;
  --text-wordmark: 1.125rem;  --text-wordmark--line-height: 1.2; --text-wordmark--font-weight: 500; --text-wordmark--letter-spacing: 0.35em;
  --text-announce: 0.75rem;   --text-announce--line-height: 1.2; --text-announce--font-weight: 500; --text-announce--letter-spacing: 0.15em;

  --tracking-eyebrow: 0.3em;
  --tracking-button: 0.12em;
  --tracking-wordmark: 0.35em;
  --tracking-announce: 0.15em;
}
```

Usage pattern: `class="font-display text-h1-mobile sm:text-h1"` (encapsulated in `<Heading level="h1">` / `SectionHeading`), eyebrows `font-body text-eyebrow uppercase tracking-eyebrow text-burgundy` (or `text-champagne-gold` on Oxblood), buttons `font-body text-button uppercase tracking-button`, body `text-body text-charcoal`, prose `max-w-prose` (`65ch`). Price style = `font-body text-base font-medium text-burgundy` (not display font).

### 4.3 Spacing, layout, radius, shadow, motion tokens

```css
@theme {
  /* spacing scale (8px base) — named utilities p-xs, p-sm, p-md, p-base, p-lg, p-xl, p-2xl, p-3xl, p-4xl, py-section-mobile, py-section-desktop, px-page-margin-mobile, px-page-margin-desktop */
  --spacing-xs: 0.25rem;   --spacing-sm: 0.5rem;   --spacing-md: 0.75rem;  --spacing-base: 1rem;
  --spacing-lg: 1.5rem;    --spacing-xl: 2rem;     --spacing-2xl: 3rem;    --spacing-3xl: 6rem;   --spacing-4xl: 8rem;
  --spacing-section-mobile: 4rem;   --spacing-section-desktop: 7rem;
  --spacing-page-margin-mobile: 1.5rem; --spacing-page-margin-desktop: 3rem;

  /* container + breakpoints (tablet starts at 640 = sm; desktop at 1024 = lg) */
  --container-page: 75rem;   /* max-w-page = 1200px */
  --container-prose: 65ch;   /* max-w-prose */
  --breakpoint-sm: 40rem; --breakpoint-md: 48rem; --breakpoint-lg: 64rem; --breakpoint-xl: 80rem;

  /* radius */
  --radius-xs: 2px; --radius-sm: 2px; --radius-md: 4px; --radius-lg: 6px; --radius-full: 9999px;

  /* single brand shadow */
  --shadow-popover: 0 8px 24px rgb(63 7 12 / 0.12);

  /* ease + keyframes */
  --ease-brand: cubic-bezier(0.22, 1, 0.36, 1);
  --animate-fade-up: fade-up 500ms var(--ease-brand) both;
  --animate-fade-in: fade-in 600ms var(--ease-brand) both;
  --animate-slide-in-right: slide-in-right 300ms var(--ease-brand) both;
  --animate-zoom-subtle: zoom-subtle 300ms var(--ease-brand) both;
  @keyframes fade-up { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes slide-in-right { from { transform: translateX(100%); } to { transform: none; } }
  @keyframes zoom-subtle { from { transform: scale(1); } to { transform: scale(1.04); } }
}

:root { /* motion durations from DESIGN.md YAML */
  --motion-micro: 200ms; --motion-state: 300ms; --motion-reveal: 500ms; --motion-page: 600ms;
}
```

- **Layout utilities:** section wrapper `.container-page` = `max-w-page mx-auto px-page-margin-mobile lg:px-page-margin-desktop`; section vertical rhythm `py-section-mobile lg:py-section-desktop`; grid `grid grid-cols-2 gap-lg sm:grid-cols-3 lg:grid-cols-4`.
- **Breakpoint usage:** base = mobile ≤639 px; `sm:` = tablet 640–1023 px; `lg:` = desktop ≥1024 px. **Do not use `md:` for layout switches** (Tailwind's 768 px default is not a DESIGN.md breakpoint); an ESLint/`grep` check flags `md:` usage.
- **Motion classes:** `.reveal` (`animation: fade-up 500ms var(--ease-brand) both` triggered by IntersectionObserver `data-reveal` script in `BaseLayout`, one shared inline script, not React); hover zoom `group-hover:scale-[1.04] transition-transform duration-300 ease-brand`; under `@media (prefers-reduced-motion: reduce)` disable all animations/transitions/smooth scroll and set reveal opacity 1.
- **Base layer (`@layer base`):** `html { scroll-behavior: smooth }`, `body { @apply bg-parchment text-charcoal font-body text-body antialiased; }`, `h1..h6 { @apply font-display text-burgundy }`, `::selection { background: var(--color-blush-mauve) }`, focus-visible global ring `outline-none ring-3 ring-lavender-mist border-burgundy` on inputs and `focus-visible:ring-2 focus-visible:ring-lavender-mist focus-visible:ring-offset-2` on interactive elements, `img { max-width: 100%; height: auto }`, tabular numerals for prices (`.tabular-nums`).
- **Prose:** `@plugin "@tailwindcss/typography";` with a `.prose-veraah` customisation (65ch, Jost body, Cormorant H2/H3, Burgundy links, gold `hr`).
- **Guardrails:** `src/styles/global.css` is the only file allowed to contain hex / `rgb()` literals. Lint script `lint:hex` fails the build if `#[0-9a-fA-F]{3,8}` appears in `src/**/*.{astro,tsx,ts}` outside `src/styles`.

---

## 5. Project Structure Tree

```
Veraah/                               # project root (PLAN.md lives here at approval; ./veraah stays untouched, read-only reference)
├── PLAN.md
├── README.md                         # setup, scripts, deployment, mock-data notes
├── package.json
├── package-lock.json                 # or pnpm-lock.yaml / bun.lockb (see open question 1)
├── astro.config.mjs                  # static output, react(), tailwindcss() vite plugin, sitemap(), site, prefetch
├── tsconfig.json                     # extends astro/tsconfigs/strict, jsx react-jsx, paths @/*
├── eslint.config.js                  # flat config: js, ts, astro, react-hooks; no-hex/no-md rules
├── prettier.config.mjs               # prettier-plugin-astro, prettier-plugin-tailwindcss
├── .prettierignore
├── .editorconfig
├── .gitignore
├── .nvmrc                            # >=22.23.4
├── public/
│   ├── favicon.svg                   # VE monogram (from veraah_2cab66 reference)
│   ├── favicon-32x32.png
│   ├── apple-touch-icon.png
│   ├── og-default.jpg                # 1200×630 from editorial wax-seal photo
│   ├── robots.txt                    # allow all, disallow /admin, sitemap link
│   ├── _redirects                    # Cloudflare Pages: /guide /guide/apply-and-remove/ 301
│   ├── _headers                      # security headers, cache headers for /_astro/*
│   └── illustrations/
│       ├── wax-seal-rose.svg         # recurring brand mark (loader, brand band, 404, badges)
│       ├── floral-flourish.svg       # low-opacity Burgundy corner ornament (from floral frame ref)
│       ├── apply/step-1-buff.webp … step-6-press.webp            # 6 pictures cut out of the instruction card
│       ├── remove/step-1-soak.webp … step-6-store.webp           # 6 pictures cut out of the instruction card
│       ├── sizing/step-01-measure.svg, step-02-compare.svg, step-03-fit.svg
│       ├── care/clean.svg, store.svg, reapply.svg, daily.svg
│       └── empty/empty-bag.svg, empty-search.svg, empty-wishlist.svg
├── src/
│   ├── env.d.ts
│   ├── assets/                       # processed by astro:assets (hashed, resized, AVIF/WebP)
│   │   ├── brand/
│   │   │   ├── ve-monogram.png       # copied from ./veraah/veraah_2cab66.png/screen.png
│   │   │   ├── editorial-wax-seal.jpg# v_e_r_a_a_h_32170d
│   │   │   ├── floral-frame.jpg      # gemini …420c8d
│   │   │   ├── swan-painting.jpg     # gemini …68be3b
│   │   │   └── instruction-card.jpg  # veraah_application_instructions_10x12cm_aeaefd
│   │   ├── products/                 # PLACEHOLDERS until real photography arrives (4:5, 1200×1500)
│   │   │   ├── velvet-oxblood-01…04.webp, swan-lake-pearl-01…04.webp, rose-wax-french-01…04.webp,
│   │   │   ├── champagne-silk-01…04.webp, lavender-mist-01…04.webp, atelier-keepsake-01…04.webp
│   │   │   └── tools/ sizing-kit.webp, adhesive-tabs.webp, brush-on-glue.webp, cuticle-pusher.webp
│   │   ├── collections/ evening-oxblood.webp, swan-lake-pearl.webp, french-atelier.webp
│   │   ├── lookbook/ look-01…06.webp
│   │   ├── journal/ lasting-14-days.webp, almond-vs-oval.webp, keepsake-box.webp
│   │   └── reviews/ review-ananya.webp, review-rhea.webp, review-tara.webp (+ 3–6 more)
│   ├── styles/
│   │   └── global.css                # @import "tailwindcss"; @plugin typography; @theme tokens; base; utilities; motion; prose-veraah
│   ├── content.config.ts             # collections: journal, faq, policies (glob loader + zod schemas)
│   ├── content/
│   │   ├── journal/
│   │   │   ├── how-to-make-press-on-manicure-last-14-days.md
│   │   │   ├── almond-vs-oval-silhouette-guide.md
│   │   │   └── storing-sets-keepsake-box-15-wears.md
│   │   ├── faq/
│   │   │   ├── sizing-how-measure.md, sizing-between-sizes.md, sizing-sizing-kit.md, sizing-full-set.md,
│   │   │   ├── application-tabs-vs-glue.md, application-how-long.md, application-prep.md, application-removal.md,
│   │   │   ├── shipping-thresholds.md, shipping-dispatch-eta.md, shipping-tracking.md,
│   │   │   ├── returns-policy.md, returns-damaged.md, returns-exchange.md,
│   │   │   └── care-reuse-15-wears.md, care-storage.md, care-oil-water.md, … (~20–24 files)
│   │   └── policies/
│   │       ├── shipping-policy.md
│   │       ├── returns-policy.md
│   │       ├── privacy-policy.md
│   │       └── terms-of-service.md
│   ├── data/                         # typed mock content; validated with Zod at import time
│   │   ├── products.ts               # 6 nail sets + 4 tools; variant generator (shape × length × size)
│   │   ├── collections.ts            # 3 collections
│   │   ├── bundles.ts                # The Bridal Trio, Evening Duo, Soft Atelier Duo
│   │   ├── discounts.ts              # VERAAH10, VELVET250, BRIDAL20
│   │   ├── reviews.ts                # 6–8 published reviews + rating distribution
│   │   ├── orders.ts                 # mock order history (#VRH-2048, 2047, 2046, 1892)
│   │   ├── lookbook.ts               # 6 looks → product slug mapping
│   │   ├── testimonials.ts           # 3 home testimonials
│   │   ├── instagram.ts              # 6 grid items
│   │   ├── store-config.ts           # shipping threshold 1499, flat 79, express 149, codFee 50, freeShipMsg, email care@veraah.in, IG @veraahh
│   │   └── admin.ts                  # admin customers, custom requests, inventory adjustments, team, content drafts, chart series
│   ├── lib/
│   │   ├── schemas.ts                # Zod: Product, Variant, Collection, Bundle, CartItem, Order, CheckoutInput, Address, Review, CustomOrderInput, ReturnRequestInput, ContactInput, sizes/shapes/lengths/finishes enums
│   │   ├── api/
│   │   │   ├── index.ts              # re-exports the public API surface
│   │   │   ├── products.ts           # getProducts, getProduct, getRelatedProducts, getCompleteTheLook
│   │   │   ├── collections.ts        # getCollections, getCollection, getCollectionProducts
│   │   │   ├── bundles.ts            # getBundles, getBundle
│   │   │   ├── search.ts             # searchProducts
│   │   │   ├── cart.ts               # validateDiscount, estimateDelivery, calculateTotals
│   │   │   ├── orders.ts             # createOrder, getOrders, getOrder, trackOrder, submitReturnRequest
│   │   │   ├── forms.ts              # submitContactForm, subscribeNewsletter, submitCustomOrder, submitReview, notifyMe
│   │   │   ├── reviews.ts            # getReviews, getReviewSummary
│   │   │   └── account.ts            # signIn, signUp, requestPasswordReset (mock)
│   │   ├── format.ts                 # formatINR (Intl.NumberFormat en-IN, ₹, no decimals), formatDate, readingTime, cn
│   │   ├── pricing.ts                # pure cart math: subtotal, discount, shipping, cod fee, total, freeShippingRemaining
│   │   ├── seo.ts                    # buildTitle, meta tags, JSON-LD builders (Organization, WebSite, Product, BreadcrumbList, Article, FAQPage)
│   │   ├── storage.ts                # safe localStorage adapter (SSR guard, JSON, versioned keys, storage event sync)
│   │   ├── mock-db.ts                # localStorage-backed mock collections for orders/custom requests/reviews/admin edits
│   │   └── icons.ts                  # named lucide-react icon re-exports + sizing map (UI icons consistent stroke 1.5)
│   ├── stores/
│   │   ├── persist.ts                # atom + localStorage persistence helper (onSet/subscribe, cross-tab sync, version)
│   │   ├── cart.ts                   # cartStore, cartItems, cartCount, cartSubtotal, freeShippingRemaining; addItem, removeItem, setQty, clearCart, applyDiscount, addBundle, addGiftCard
│   │   ├── wishlist.ts               # wishlistStore + toggleWishlist, isWishlisted
│   │   ├── ui.ts                     # cartDrawerOpen, mobileMenuOpen, toast, sizeGuideOpen; openCartDrawer/closeCartDrawer/showToast
│   │   ├── orders.ts                 # lastOrderStore (persisted for /order-confirmation/), ordersStore (mock account orders)
│   │   ├── search.ts                 # recentSearchesStore (max 5, persisted)
│   │   └── auth.ts                   # authStore (mock user), signInMock, signOutMock
│   ├── layouts/
│   │   ├── BaseLayout.astro          # <html>, <head> SEO/OG/canonical/fonts/global.css, skip link, JSON-LD slot, reveal script, ToastHost
│   │   ├── StorefrontLayout.astro    # AnnouncementBar + Navbar + MobileMenu + CartDrawer + <main><slot/></main> + Footer + ToastHost
│   │   ├── FocusedLayout.astro       # minimal header (props: backHref/label, wordmark, secure/lock) + slot + minimal footer
│   │   └── AdminLayout.astro         # AdminShell (sidebar desktop / bottom-nav + drawer mobile), noindex meta
│   ├── components/
│   │   ├── ui/                       # Astro, zero-JS primitives
│   │   │   ├── Button.astro          # variant: primary | on-dark | secondary | secondary-dark | text; size sm/md; href or button
│   │   │   ├── IconButton.astro, Badge.astro, Tag.astro, Price.astro, RatingStars.astro
│   │   │   ├── Input.astro, Textarea.astro, Select.astro, Field.astro (label/error/helper), Checkbox.astro, Radio.astro
│   │   │   ├── SectionHeading.astro, Eyebrow.astro, Container.astro, Divider.astro, Hairline.astro
│   │   │   ├── Logo.astro (VERAAH wordmark), WaxSeal.astro, Skeleton.astro, EmptyState.astro
│   │   │   ├── Breadcrumbs.astro, Pagination.astro, StepNumber.astro, TrustLine.astro, AccordionItem.astro (native details)
│   │   │   └── Prose.astro
│   │   ├── sections/                 # Astro, page-level static sections
│   │   │   ├── AnnouncementBar.astro, Navbar.astro, Footer.astro, MinimalHeader.astro
│   │   │   ├── Hero.astro, CollectionsRow.astro, BrandStoryBand.astro, ApplyStrip.astro, SizingTeaser.astro,
│   │   │   │   Testimonials.astro, InstagramGrid.astro, NewsletterBand.astro, TrustBar.astro
│   │   │   ├── ProductCard.astro (with nested AddToBagButton/WishlistButton islands), ProductGrid.astro
│   │   │   ├── CollectionBanner.astro, ProductDetailsStatic.astro, ProductAccordions.astro,
│   │   │   │   ProductReviews.astro, CompleteTheLook.astro, RelatedProducts.astro, ReviewSummary.astro, ReviewCard.astro
│   │   │   ├── JournalCard.astro, BundleCard.astro, ValueProps.astro, FounderNote.astro, PageHeader.astro
│   │   │   ├── ContactInfoPanel.astro, PolicyToc.astro, AccountSidebar.astro, AuthArtPanel.astro, StepIllustration.astro
│   │   │   └── AdminStatCard.astro (static pieces; interactive admin lives in components/admin/)
│   │   ├── islands/                  # React .tsx — hydrated interactivity
│   │   │   ├── CartDrawer.tsx (client:load), HeaderActions.tsx (client:load), MobileMenu.tsx (client:load), ToastHost.tsx (client:load)
│   │   │   ├── AddToBagButton.tsx (client:idle|visible), WishlistButton.tsx (client:idle|visible)
│   │   │   ├── ProductCard.tsx (used inside client catalog grids), ProductGallery.tsx (client:load),
│   │   │   │   ProductPurchasePanel.tsx (client:load), StickyAddToBag.tsx (client:load)
│   │   │   ├── CatalogExplorer.tsx (client:load) — Shop / Collection / New arrivals / Bestsellers / Sale
│   │   │   ├── SearchExperience.tsx (client:load), CartPage.tsx (client:load), CheckoutForm.tsx (client:load)
│   │   │   ├── OrderConfirmation.tsx (client:load), OrderSummary.tsx (shared by Cart/Checkout)
│   │   │   ├── NewsletterForm.tsx (client:visible), ContactForm.tsx (client:visible), FaqExplorer.tsx (client:visible)
│   │   │   ├── AuthForms.tsx (client:load), AccountOverview.tsx (client:load), AccountOrders.tsx (client:load),
│   │   │   │   SavedSizesAddresses.tsx (client:load), ReturnRequestForm.tsx (client:load)
│   │   │   ├── WishlistPage.tsx (client:load), OrderTracking.tsx (client:load), ReviewsExplorer.tsx (client:load),
│   │   │   │   WriteReviewModal.tsx, LookbookGallery.tsx (client:load), GiftCardForm.tsx (client:load),
│   │   │   │   CustomOrderForm.tsx (client:load), SizeKitAddButton.tsx (client:visible), NotifyMeForm.tsx
│   │   │   ├── JournalCategoryChips.tsx (client:idle|visible) — optional small filter
│   │   │   └── forms/: FormField.tsx, FormError.tsx, QuantityStepper.tsx, PromoCodeForm.tsx, Modal.tsx, Drawer.tsx
│   │   └── admin/                    # React .tsx — private admin app (all client:load)
│   │       ├── AdminShell.tsx (mobile nav, mock passphrase gate), AdminTable.tsx, StatusChip.tsx, AdminToolbar.tsx
│   │       ├── AdminDashboard.tsx, AdminProducts.tsx, AdminInventory.tsx, AdminOrders.tsx, AdminCustomers.tsx,
│   │       ├── AdminDiscounts.tsx, AdminCustomOrders.tsx, AdminReviews.tsx, AdminContent.tsx, AdminSettings.tsx
│   └── pages/
│       ├── index.astro
│       ├── shop/index.astro
│       ├── collections/index.astro, collections/[slug].astro
│       ├── products/[slug].astro
│       ├── search.astro
│       ├── sizing-guide.astro
│       ├── guide/apply-and-remove.astro
│       ├── about.astro, contact.astro, faq.astro
│       ├── cart.astro, checkout.astro, order-confirmation.astro
│       ├── new-arrivals.astro, bestsellers.astro, sale.astro
│       ├── gift-cards.astro, bundles/index.astro, bundles/[slug].astro
│       ├── custom-order.astro, lookbook.astro
│       ├── journal/index.astro, journal/[slug].astro
│       ├── reviews.astro, wishlist.astro, track-order.astro, care-guide.astro
│       ├── account/login.astro, account/index.astro, account/orders.astro, account/saved.astro, account/returns.astro
│       ├── policies/index.astro, policies/[slug].astro
│       ├── maintenance.astro, 404.astro
│       └── admin/index.astro, admin/products.astro, admin/inventory.astro, admin/orders.astro,
│           admin/customers.astro, admin/discounts.astro, admin/custom-orders.astro, admin/reviews.astro,
│           admin/content.astro, admin/settings.astro
```

**Conventions:** `.astro` by default; React only inside `components/islands/` and `components/admin/`. `src/lib/api` is the only module importing `src/data/*` (pages/islands import types + API functions only). `src/data/store-config.ts` is the single home for policy numbers (shipping threshold, fees, contact details). Images imported from `src/assets/**` into `.astro` and passed to islands as serialized image props (`src`, `srcSet` strings from `getImage()`) so islands don't need Astro-only imports.

---

## 6. Routing Map

Astro static output (`output: 'static'` default) with `build.format: 'directory'` → pages are emitted as `<route>/index.html`; **all internal links and canonicals use trailing slashes** (`/shop/`). `trailingSlash: 'ignore'` so dev links without slash resolve; `public/_redirects` handles `/guide` → `/guide/apply-and-remove/` and `/collections/evening-oxblood` aliases if needed. Dynamic routes are pre-rendered at build via `getStaticPaths()`; client-rendered data (cart, account, admin, search results, confirmation) hydrates from nanostores/mock API inside islands. No SSR adapter, no API routes.

| Route | File | Rendering | Notes / data source |
|---|---|---|---|
| `/` | `pages/index.astro` | Static (SSG) | Announcement, hero, 3 collections tiles, 4 bestsellers, brand-story Oxblood band, apply strip, sizing teaser, 3 testimonials, 6 Instagram tiles, newsletter, footer. Islands: HeaderActions `load`, MobileMenu `load`, CartDrawer `load`, ToastHost `load`, NewsletterForm `visible`, AddToBagButton on cards `idle` |
| `/shop/` | `pages/shop/index.astro` | Static shell + client island | `CatalogExplorer` `client:load`; data from `getProducts()` serialized at build; URL params `shape,length,colour,finish,min,max,sort,page`; supports `?category=tools` |
| `/collections/` | `pages/collections/index.astro` | Static | Hub of 3 collection tiles (new small page; fills navbar link) |
| `/collections/[slug]/` | `pages/collections/[slug].astro` | `getStaticPaths()` from `getCollections()` | `evening-oxblood`, `swan-lake-pearl`, `french-atelier`; banner + story + editorial block + `CatalogExplorer` preset to collection |
| `/products/[slug]/` | `pages/products/[slug].astro` | `getStaticPaths()` from `getProducts({ category: 'sets' })` | `velvet-oxblood`, `swan-lake-pearl`, `rose-wax-french`, `champagne-silk`, `lavender-mist`, `atelier-keepsake`; static SEO/JSON-LD + `ProductGallery`, `ProductPurchasePanel`, `StickyAddToBag` (`load`); accordions, `ProductReviews`, `CompleteTheLook`, `RelatedProducts` static; 404 via `Astro.rewrite`/not found when slug unknown (filtered by getStaticPaths) |
| `/products/sizing-kit/` (optional tool detail) | generated only if `getStaticPaths` includes tools | Static | Default: tools are purchasable only via Add buttons/cards; if included, same template with single variant |
| `/search/` | `pages/search.astro` | Static shell + client island | `SearchExperience` `load`; `?q=` initial query; `searchProducts()` client-side over serialized catalogue; recent searches from `recentSearchesStore`; noindex |
| `/sizing-guide/` | `pages/sizing-guide.astro` | Static | 3 illustrated steps, 0–9 chart table, between-size tip, kit callout (`SizeKitAddButton` `visible`), FAQ link |
| `/guide/apply-and-remove/` | `pages/guide/apply-and-remove.astro` | Static | 6+6 illustrated steps, instruction-card preview (`<Image>`), video placeholder, care-guide link, shop-tools CTA |
| `/about/` | `pages/about.astro` | Static | Swan hero, story pull quotes, values, founder note, Oxblood wax-seal band, CTA |
| `/contact/` | `pages/contact.astro` | Static + island | Info panel + `ContactForm` `client:visible` |
| `/faq/` | `pages/faq.astro` | Static shell + island | Content collection `faq` → `FaqExplorer` `client:visible`; supports `?category=sizing|application|shipping|returns|care`; FAQPage JSON-LD |
| `/cart/` | `pages/cart.astro` | Static shell + client island | `CartPage` `client:load`; noindex |
| `/checkout/` | `pages/checkout.astro` | FocusedLayout + client island | `CheckoutForm` `client:load`; redirects to `/cart/` when cart empty; noindex; mock payment |
| `/order-confirmation/` | `pages/order-confirmation.astro` | FocusedLayout + client island | `OrderConfirmation` `client:load` reads `ordersStore`/`lastOrderStore`; noindex |
| `/new-arrivals/` | `pages/new-arrivals.astro` | Static shell + island | Reuses `CatalogExplorer` preset `tag=new` + campaign banner (P2) |
| `/bestsellers/` | `pages/bestsellers.astro` | Static shell + island | Preset `tag=bestseller`, default sort featured (P2) |
| `/sale/` | `pages/sale.astro` | Static shell + island | Preset `tag=sale` + promo banner (P2) |
| `/gift-cards/` | `pages/gift-cards.astro` | Static + island | `GiftCardForm` `client:load` (P2) |
| `/bundles/` | `pages/bundles/index.astro` | Static | 3 bundle cards from `getBundles()`; add buttons `idle` |
| `/bundles/[slug]/` | `pages/bundles/[slug].astro` | `getStaticPaths()` from `getBundles()` | `bridal-trio`, `evening-duo`, `soft-atelier-duo`; detail variant of product template (P2) |
| `/custom-order/` | `pages/custom-order.astro` | Static + island | `CustomOrderForm` `client:load`, 4 steps (P2) |
| `/lookbook/` | `pages/lookbook.astro` | Static + island | `LookbookGallery` `client:load` + shop-the-look modal (P2) |
| `/journal/` | `pages/journal/index.astro` | Static | Content collection `journal`; featured + category chips (`?category=`) + 2-col grid (P2) |
| `/journal/[slug]/` | `pages/journal/[slug].astro` | `getStaticPaths()` from `journal` collection | 3 posts at launch; prose, inline related product card(s), related articles, newsletter island; Article JSON-LD (P2) |
| `/reviews/` | `pages/reviews.astro` | Static + island | `ReviewsExplorer` `client:load`; summary + filters + write-review modal (P2) |
| `/wishlist/` | `pages/wishlist.astro` | Static shell + island | `WishlistPage` `client:load`; store exists from Phase c, page ships Phase h (P2) |
| `/track-order/` | `pages/track-order.astro` | Static + island | `OrderTracking` `client:load`; `?order=&email=` deep-link (P2) |
| `/care-guide/` | `pages/care-guide.astro` | Static | 4 illustrated care cards + shop tools CTA (P2) |
| `/account/login/` | `pages/account/login.astro` | FocusedLayout + island | `AuthForms` `client:load`; `?mode=signin|signup|forgot`, `?redirect=`; noindex |
| `/account/` | `pages/account/index.astro` | Static shell + island | `AccountOverview` `client:load`; mock auth guard; noindex |
| `/account/orders/` | `pages/account/orders.astro` | Static shell + island | `AccountOrders` `client:load`; list + detail panel, `?order=VRH-2048`; noindex |
| `/account/saved/` | `pages/account/saved.astro` | Static shell + island | `SavedSizesAddresses` `client:load`; `#addresses` anchor (P2) |
| `/account/returns/` | `pages/account/returns.astro` | Static shell + island | `ReturnRequestForm` `client:load`; `?order=` preselect (P2) |
| `/policies/` | `pages/policies/index.astro` | Static | Index of 4 policies |
| `/policies/[slug]/` | `pages/policies/[slug].astro` | `getStaticPaths()` from `policies` collection | `shipping-policy`, `returns-policy`, `privacy-policy`, `terms-of-service`; sticky desktop TOC from `render()` headings |
| `/maintenance/` | `pages/maintenance.astro` | FocusedLayout static + island | Oxblood "We'll be back soon" + notify email form (`NewsletterForm` variant); noindex |
| `/404` (served as `404.html`) | `pages/404.astro` | Static | Oxblood, wax-seal mark, Return home / Shop all sets; noindex |
| `/admin/` | `pages/admin/index.astro` | AdminLayout + island | `AdminDashboard` `client:load`; mock gate; noindex |
| `/admin/products/` | `pages/admin/products.astro` | AdminLayout + island | `AdminProducts` `client:load` (P1) |
| `/admin/inventory/` | `pages/admin/inventory.astro` | AdminLayout + island | `AdminInventory` `client:load` (P1) |
| `/admin/orders/` | `pages/admin/orders.astro` | AdminLayout + island | `AdminOrders` `client:load` (P1) |
| `/admin/customers/` | `pages/admin/customers.astro` | AdminLayout + island | `AdminCustomers` `client:load` (P2) |
| `/admin/discounts/` | `pages/admin/discounts.astro` | AdminLayout + island | `AdminDiscounts` `client:load` (P2) |
| `/admin/custom-orders/` | `pages/admin/custom-orders.astro` | AdminLayout + island | `AdminCustomOrders` `client:load` (P2) |
| `/admin/reviews/` | `pages/admin/reviews.astro` | AdminLayout + island | `AdminReviews` `client:load` (P2) |
| `/admin/content/` | `pages/admin/content.astro` | AdminLayout + island | `AdminContent` `client:load` (P2) |
| `/admin/settings/` | `pages/admin/settings.astro` | AdminLayout + island | `AdminSettings` `client:load` (P2) |
| `/robots.txt` | `public/robots.txt` | Static | Disallow `/admin/`, `/checkout/`, `/order-confirmation/`, `/account/`, `/cart/`, `/search/`, `/maintenance/`; sitemap URL |
| `/sitemap-index.xml` (+ `/sitemap-0.xml`) | `@astrojs/sitemap` | Build-time | `filter` excludes admin/checkout/confirmation/account/cart/search/maintenance/404/login; `site` from `astro.config.mjs` |
| `/guide` | `public/_redirects` | Host redirect | 301 → `/guide/apply-and-remove/` |

**Navigation map:** Navbar links: Shop `/shop/` · Collections `/collections/` · Sizing guide `/sizing-guide/` · Journal `/journal/` · About `/about/`; icons Search `/search/`, Account `/account/` (or `/account/login/?redirect=…` when logged out), Wishlist `/wishlist/` (heart with count), Bag button (opens `CartDrawer`). Mobile drawer adds Home, How to apply, FAQ, Contact, Track order, Account links. Footer: Shop → All sets `/shop/`, Collections `/collections/`, Sizing kit `/sizing-guide/#sizing-kit`, Bundles `/bundles/`, Gift cards `/gift-cards/`; Help → Shipping `/policies/shipping-policy/`, Returns `/policies/returns-policy/`, FAQ `/faq/`, Contact `/contact/`; Brand → About `/about/`, Journal `/journal/`, Lookbook `/lookbook/`; Legal → Privacy `/policies/privacy-policy/`, Terms `/policies/terms-of-service/`.

---

## 7. Component Inventory

**Rule:** Astro (`.astro`) by default for everything static; React (`.tsx`) only inside `components/islands/` and `components/admin/`. Hydration directives assigned per island: `client:load` = needed immediately/above-the-fold or core flow (cart drawer, header actions, purchase panel, catalogue, cart, checkout, search, account, admin); `client:idle` = small secondary controls that can wait for main thread idle (quick add buttons, category chips); `client:visible` = below-the-fold forms/widgets not needed until scrolled into view (FAQ, contact form, footer newsletter, review filters, size-kit button). Never `client:only` except the mock-gated admin shell (not needed — SSR shell renders static).

### 7.1 Layouts & shell

| Component | Type | Hydration | Used on / notes |
|---|---|---|---|
| `BaseLayout.astro` | Astro | — | Every page: head (title/description/canonical/OG/Twitter/theme-color), Fontsource imports, `global.css`, skip link, `data-reveal` script, JSON-LD slot, `ToastHost` |
| `StorefrontLayout.astro` | Astro | — | All customer pages: `AnnouncementBar` + `Navbar` (`HeaderActions` load, `MobileMenu` load) + `<main id="main">` + `Footer` + `CartDrawer` (load) + `ToastHost` (load) |
| `FocusedLayout.astro` | Astro | — | Checkout, order confirmation, auth, 404, maintenance: minimal header (`backHref`/`backLabel`/`showSecure`), minimal footer |
| `AdminLayout.astro` | Astro + `AdminShell.tsx` | `AdminShell` `client:load` | `/admin/*`: Oxblood sidebar desktop ≥1024, top bar + bottom nav mobile, "View storefront", mock passphrase gate, noindex |
| `AnnouncementBar.astro` | Astro | — | Oxblood bar, `text-announce`, prop `message` |
| `Navbar.astro` | Astro | — | Parchment, gold hairline, centred mobile wordmark / left desktop wordmark, 5 links, active underline; hosts `HeaderActions` + `MobileMenu` |
| `Footer.astro` | Astro | — | Oxblood: logo, blurb, @veraahh, gold social icons (Instagram), 4 link columns, newsletter mini-form (`NewsletterForm` `client:visible`), payment badges (UPI/Visa/Mastercard/RuPay as text/SVG marks), legal row |
| `MinimalHeader.astro` | Astro | — | Focused flows; `backHref`/`backLabel`, wordmark centre/left, lock note |
| `SkipLink`, `ToastHost.tsx` | Astro / React `client:load` | — | `aria-live="polite"` region, Ivory + 1px gold toast, bottom-centre mobile |

### 7.2 UI primitives (`src/components/ui/`, all Astro, zero JS)

`Button.astro` (variants primary / on-dark / secondary / secondary-dark / text; sizes 48 mobile, 52 desktop `lg:min-h-[52px]`, 28 px x-pad, focus ring, disabled Blush), `IconButton.astro` (44×44 min, required `aria-label`), `Badge.astro`, `Tag.astro` (New: Lavender/Oxblood; Sale: Rose Wax/Ivory), `Price.astro` (Jost 500 Burgundy, optional compare-at struck, `formatINR`), `RatingStars.astro` (lucide `Star`, `aria-label="4.9 out of 5"`), `Input.astro`, `Textarea.astro`, `Select.astro`, `Field.astro` (label above 13 px medium, error text, helper), `Checkbox.astro`, `Radio.astro`, `SectionHeading.astro` (eyebrow + H2 responsive pairs), `Eyebrow.astro`, `Container.astro`, `Divider.astro`/`Hairline.astro`, `Logo.astro`, `WaxSeal.astro`, `Skeleton.astro` (Blush Mauve `animate-pulse`), `EmptyState.astro`, `Breadcrumbs.astro` (JSON-LD-friendly), `Pagination.astro`, `StepNumber.astro` (Oxblood circle, Parchment numeral), `TrustLine.astro`, `AccordionItem.astro` (native `<details>` with gold hairline + animated chevron), `Prose.astro`.

### 7.3 Page sections (`src/components/sections/`, Astro)

| Component | Islands nested | Screens |
|---|---|---|
| `Hero.astro` | — | Home split hero (mobile image top, Oxblood panel below, full-width buttons) |
| `CollectionsRow.astro` | — | Home 3 collection tiles (hover zoom 4 %) |
| `BrandStoryBand.astro` | — | Oxblood band, wax-seal mark, gold hairlines, love-letter quote |
| `ApplyStrip.astro` | — | Blush Mauve band, 3 numbered steps, link to full guide |
| `SizingTeaser.astro`, `Testimonials.astro`, `InstagramGrid.astro`, `NewsletterBand.astro` | `NewsletterForm` visible | Home |
| `ProductCard.astro` | `AddToBagButton` idle, `WishlistButton` idle | Home bestsellers, related products, complete-the-look, cart "You may also like", wishlist fallback |
| `ProductGrid.astro` | — | Wraps cards, 2/3/4 grid |
| `CollectionBanner.astro`, `ProductDetailsStatic.astro`, `ProductAccordions.astro` | — | Collection / Product (static copy, trust lines, 4 `<details>`) |
| `ReviewSummary.astro`, `ReviewCard.astro` | — | Product detail + Reviews page share visuals |
| `CompleteTheLook.astro`, `RelatedProducts.astro` | nested cards | Product detail |
| `JournalCard.astro`, `BundleCard.astro`, `PageHeader.astro`, `ValueProps.astro`, `FounderNote.astro`, `ContactInfoPanel.astro`, `PolicyToc.astro`, `AccountSidebar.astro`, `AuthArtPanel.astro`, `StepIllustration.astro` | — / nested small islands | Journal, Bundles, About, Contact, Policies, Account, Auth, Guides |

### 7.4 React islands (`src/components/islands/`)

| Island | Hydration | Used on | Responsibility |
|---|---|---|---|
| `CartDrawer.tsx` | `client:load` | StorefrontLayout (all customer pages) | Slide-in 420 px panel, focus trap/ESC/scroll-lock, free-shipping progress bar, line items with 44 px `QuantityStepper`, remove, subtotal, Checkout + View bag, empty state with bestseller suggestions, loading/empty states |
| `HeaderActions.tsx` | `client:load` | Navbar | Search/Account/Wishlist links, bag button with live `cartCount` badge, opens drawer; wishlist count optional |
| `MobileMenu.tsx` | `client:load` | Navbar | Full-height Oxblood drawer, display-font links, account links, close, focus trap |
| `ToastHost.tsx` | `client:load` | Layouts | Renders `uiStore.toast`, auto-dismiss 3.5 s, `aria-live` |
| `AddToBagButton.tsx` | `client:idle` | ProductCard / bundle cards / size-kit | Adds default variant (or given variant), opens drawer, toast; loading + out-of-stock states |
| `WishlistButton.tsx` | `client:idle` | ProductCard, product detail, wishlist card | Heart toggle synced to `wishlistStore`, `aria-pressed`, toast |
| `ProductGallery.tsx` | `client:load` | Product detail, bundle detail | Main 4:5 image, vertical thumbnails desktop, horizontal scroll + dots mobile, keyboard arrows |
| `ProductPurchasePanel.tsx` | `client:load` | Product detail | Shape/Length/Size chips with unavailable states + check marks, qty stepper, Add to bag, wishlist, Notify me (email + success), price/SKU/stock updates, opens drawer |
| `StickyAddToBag.tsx` | `client:load` | Product detail (mobile), bundle detail | Sticky bottom bar price + Add to bag, safe-area padding, hidden when panel CTA visible (IntersectionObserver) |
| `ProductCard.tsx` | (child of client islands) | CatalogExplorer, Search, Wishlist | Client-side card render for filtered/rendered grids with 4:5 image, badges, price, quick add, heart |
| `CatalogExplorer.tsx` | `client:load` | Shop, Collection, New arrivals, Bestsellers, Sale | Filters (shape, length, colour, finish, price), sort, load-more, skeletons, empty + clear, mobile bottom sheet, URL query sync |
| `SearchExperience.tsx` | `client:load` | Search | Input, debounce, recent-searches dropdown, popular searches, suggested collections, filter chips, sort, results grid, empty/error |
| `CartPage.tsx` | `client:load` | Cart | Items, `QuantityStepper`, promo form, PIN estimate, summary, complete-the-ritual row, empty state |
| `CheckoutForm.tsx` | `client:load` | Checkout | Contact/address/shipping-method/payment, Zod validation, promo, summaries, processing + failed/retry, place order → `createOrder` → confirmation |
| `OrderSummary.tsx` | shared | Cart, Checkout | Totals breakdown, promo, free-shipping progress; collapsible variant on mobile |
| `OrderConfirmation.tsx` | `client:load` | Order confirmation | Reads last order, summary, address/ETA, next steps, guest account prompt, suggestions, empty fallback |
| `NewsletterForm.tsx` | `client:visible` | Home newsletter band, Footer mini-form, Maintenance, Journal article | Email validation, mock subscribe, inline success/error |
| `ContactForm.tsx` | `client:visible` | Contact | Zod validation, field errors, success card |
| `FaqExplorer.tsx` | `client:visible` | FAQ | Search, category chips incl. Returns, accordion, empty state |
| `SizeKitAddButton.tsx` | `client:visible` | Sizing guide | Adds `sizing-kit`, opens drawer |
| `AuthForms.tsx` | `client:load` | `/account/login/` | Sign in / Create account / Reset tabs, validation, confirmation state, mock auth, redirects |
| `AccountOverview.tsx` | `client:load` | `/account/` | Guard, greeting, quick links, latest order |
| `AccountOrders.tsx` | `client:load` | `/account/orders/` | Order list + detail panel, timeline, address, payment, invoice download, Reorder, Request return |
| `SavedSizesAddresses.tsx` | `client:load` | `/account/saved/` | Hand-size editor, address book CRUD, default address |
| `ReturnRequestForm.tsx` | `client:load` | `/account/returns/` | Order/item select, resolution, reason, photo preview, confirmation |
| `GiftCardForm.tsx` | `client:load` | Gift cards | Amount chips + custom, live preview, recipient fields, date, add-to-cart |
| `CustomOrderForm.tsx` | `client:load` | Custom order | 4-step wizard, progress, upload previews, validation, success |
| `LookbookGallery.tsx` | `client:load` | Lookbook | Masonry grid, shop-the-look modal |
| `ReviewsExplorer.tsx` | `client:load` | Reviews | Summary bars, rating/photo/product filters, cards, write-review modal |
| `WishlistPage.tsx` | `client:load` | Wishlist | Saved products grid, remove, move to bag, empty state |
| `OrderTracking.tsx` | `client:load` | Track order | Lookup form, timeline, courier link, error/not-found |
| `JournalCategoryChips.tsx` | `client:visible` | Journal list | Category filter chips (shows/hides cards or navigates `?category=`) |

### 7.5 Admin components (`src/components/admin/`, React, all `client:load` inside `AdminLayout`)

`AdminShell.tsx` (sidebar/bottom-nav/drawer + mock passphrase gate stored in sessionStorage — clearly labelled "Demo admin, not secure"), `AdminTable.tsx`, `StatusChip.tsx`, `AdminToolbar.tsx`, `AdminMetricCard.tsx`, and one island per screen: `AdminDashboard.tsx`, `AdminProducts.tsx`, `AdminInventory.tsx`, `AdminOrders.tsx`, `AdminCustomers.tsx`, `AdminDiscounts.tsx`, `AdminCustomOrders.tsx`, `AdminReviews.tsx`, `AdminContent.tsx`, `AdminSettings.tsx`. Admin icons via `lucide-react` (`LayoutDashboard`, `Package`, `ClipboardCheck`, `ReceiptText`, `Users`, `BadgePercent`, `Sparkles`/`Wand2`, `Star`, `FileText`, `Settings`, `ExternalLink`, `Plus`, `Minus`, `Search`, `ChevronDown`, `X`, `Check`, `Trash2`).

---

## 8. State & Data Design

### 8.1 Domain model (Zod schemas in `src/lib/schemas.ts`, types via `z.infer`)

```ts
export const SHAPES = ['almond', 'coffin', 'oval', 'square', 'squoval'] as const;
export const LENGTHS = ['short', 'medium', 'long'] as const;
export const FINISHES = ['glossy', 'pearl-glaze', 'cat-eye'] as const;
export const COLOR_FAMILIES = ['oxblood', 'rose', 'pearl', 'champagne', 'lavender', 'assorted'] as const;
export const SIZE_SETS = ['XS', 'S', 'M', 'L', '24-Nail Full Set', 'Custom'] as const;

export const variantSchema = z.object({
  id: z.string(),                 // `${productId}:${shape}:${length}:${sizeSet}`
  sku: z.string(),                // VRH-VO-AMM (product-shape-length/size initials), e.g. VRH-VO-AMS, VRH-VO-AM24
  shape: z.enum(SHAPES),
  length: z.enum(LENGTHS),
  sizeSet: z.enum(SIZE_SETS),
  price: z.number().int().positive(),         // whole rupees
  compareAtPrice: z.number().int().positive().optional(),
  stock: z.number().int().min(0),             // 0 → out of stock / Notify me
});

export const productSchema = z.object({
  id: z.string(), slug: z.string(), name: z.string(),
  category: z.enum(['sets', 'tools', 'gift-card']),
  collectionSlugs: z.array(z.enum(['evening-oxblood', 'swan-lake-pearl', 'french-atelier'])).min(1), // first = primary collection (eyebrow/breadcrumb)
  eyebrow: z.string().optional(),             // e.g. "Evening Oxblood Collection"
  shortDescription: z.string(), description: z.string(),
  price: z.number().int().positive(),         // from-price (min variant)
  compareAtPrice: z.number().int().positive().optional(),
  currency: z.literal('INR'),
  colorFamily: z.enum(COLOR_FAMILIES), finish: z.enum(FINISHES),
  shapes: z.array(z.enum(SHAPES)), lengths: z.array(z.enum(LENGTHS)), sizeSets: z.array(z.enum(SIZE_SETS)),
  images: z.array(z.object({ src: z.string(), alt: z.string() })).min(1),  // 4:5
  tags: z.array(z.enum(['new', 'bestseller', 'sale', 'bundle', 'tool'])),
  rating: z.number().min(0).max(5), reviewCount: z.number().int().min(0),
  details: z.object({ inTheBox: z.string(), howToApply: z.string(), howToRemove: z.string(), shipping: z.string() }),
  variants: z.array(variantSchema).min(1),
});

export const collectionSchema = z.object({
  slug: z.string(), title: z.string(), index: z.number().int(),        // "Collection 01"
  description: z.string(), story: z.string(), image: z.string(), accent: z.string(),
});

export const bundleSchema = z.object({
  slug: z.string(), name: z.string(), price: z.number().int(), savings: z.number().int(),
  contents: z.array(z.string()), description: z.string(), image: z.string(),
  items: z.array(z.object({ productSlug: z.string(), shape: z.enum(SHAPES), length: z.enum(LENGTHS), sizeSet: z.enum(SIZE_SETS), qty: z.number().int().default(1) })),
});

export const cartItemSchema = z.object({
  key: z.string(),                 // `${productSlug}:${variantId}` or `bundle:${slug}` or `giftcard:${id}`
  kind: z.enum(['variant', 'bundle', 'gift-card']),
  productSlug: z.string().optional(), variantId: z.string().optional(),
  name: z.string(), image: z.string(), optionsLabel: z.string().optional(),  // "Almond · Medium · Size M"
  sku: z.string().optional(), unitPrice: z.number().int(), compareAtPrice: z.number().int().optional(),
  qty: z.number().int().min(1).max(10),
  bundleItems: z.array(z.string()).optional(),
  giftCard: z.object({ amount: z.number().int().min(500).max(10000), recipientName: z.string(), recipientEmail: z.email(), note: z.string().optional(), deliveryDate: z.string() }).optional(),
});

export const addressSchema = z.object({
  firstName: z.string().min(2), lastName: z.string().min(2), street: z.string().min(4),
  city: z.string().min(2), state: z.string().min(2), pin: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
});

export const checkoutInputSchema = z.object({
  email: z.email(), phone: z.string().regex(/^[6-9]\d{9}$/),
  shippingAddress: addressSchema,
  shippingMethod: z.enum(['standard', 'express']),
  paymentMethod: z.enum(['upi', 'card', 'wallet', 'cod']),
  paymentDetail: z.string().optional(),        // "UPI · GPay", "Card ending 4242", "Wallet · Paytm", "COD"
  promoCode: z.string().optional(),
  items: z.array(cartItemSchema).min(1),
  notes: z.string().max(300).optional(),
});

export const orderSchema = z.object({
  id: z.string(),                              // VRH-2048 / new VRH-2xxx
  createdAt: z.string(), status: z.enum(['new', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded']),
  paymentStatus: z.enum(['paid', 'pending', 'refunded']),
  paymentLabel: z.string(),                    // "Paid via UPI"
  customer: z.object({ name: z.string(), email: z.string(), phone: z.string(), city: z.string() }),
  shippingAddress: addressSchema, shippingMethod: z.enum(['standard', 'express']),
  items: z.array(cartItemSchema), subtotal: z.number().int(), discount: z.number().int(),
  shipping: z.number().int(), codFee: z.number().int(), total: z.number().int(),
  promoCode: z.string().optional(), etaLabel: z.string(), tracking: z.object({ courier: z.string(), awb: z.string() }).optional(),
  timeline: z.array(z.object({ step: z.enum(['placed', 'packed', 'shipped', 'out_for_delivery', 'delivered']), label: z.string(), timestamp: z.string().optional(), done: z.boolean() })),
  invoiceNumber: z.string().optional(),
});
```

Additional schemas: `reviewSchema` (id, productSlug, author, city, rating, title?, body, shape, length, sizeSet, photo?), `contactInputSchema`, `newsletterInputSchema`, `customOrderInputSchema` (steps: measurements, designNotes, budget enum `₹1,800–₹2,500 | ₹2,500–₹3,500 | ₹3,500+ (Bridal)`, eventDate, name, contact), `returnRequestInputSchema` (orderId, itemKey, resolution, reason enum, photoName?), `discountSchema` (code, type percent|fixed, value, minOrder, usageLimit, used, status active|paused, startsAt, endsAt), `trackOrderInputSchema`, `authInputSchema` (signin/signup/reset), `admin` schemas.

**Size/price/variant generation rule:** for each nail set, `variants = shapes × lengths × sizeSets` (e.g. Velvet Oxblood 4 shapes × 3 lengths × 5 size sets = 60 variants; sets with fewer offered options have fewer variants). SKU computed deterministically from product code, shape, length, size (`VRH-{VO|SL|RW|CS|LM|AK}-{S|M|L|XL}{L|M|S|24|CU}` — documented in `lib/sku.ts` and shown in admin). Stock values are seeded deterministically (0 for a few variants to exercise Notify me / unavailable state, ≤5 for low-stock alerts, else 8–18). `product.price` is derived as `min(variant.price)`, `compareAtPrice` derived when all variants share a compare-at. Cart lines snapshot name/price/image/options for rendering, and `lib/pricing.ts` recomputes totals from prices at add-time (mock; no server revalidation).

### 8.2 Mock data plan (`src/data/`)

| Dataset | Records |
|---|---|
| **Products — nail sets** | `velvet-oxblood` Velvet Oxblood ₹1,299, Evening Oxblood, shapes almond/coffin/oval/square, lengths short/medium/long, finish glossy, colour oxblood, tags `new,bestseller`, rating 4.9/42, image alt seeds; `swan-lake-pearl` Swan Lake Pearl ₹1,199, Swan Lake Pearl, oval/squoval/almond, short/medium, pearl-glaze, pearl, tags `bestseller`, 4.9/38; `rose-wax-french` Rose Wax French ₹1,099 (compareAt ₹1,399), French Atelier, coffin/almond/oval, medium/long, glossy, rose, tags `sale,bestseller`, 4.9/36; `champagne-silk` Champagne Silk ₹1,399, French Atelier, almond/coffin/square, short/medium, cat-eye, champagne, tags `bestseller`, 4.8/28; `lavender-mist` Lavender Mist ₹1,249, Swan Lake Pearl, squoval/oval/almond, short/medium, pearl-glaze, lavender, tags `new`, 4.8/22; `atelier-keepsake` Atelier Keepsake ₹2,499, Evening Oxblood, almond/coffin, medium/long, size sets `24-Nail Full Set`,`Custom` (Custom price 2499; base other variants 2499), glossy, assorted, tags `new`, 5.0/18. Totals: 6 sets, 184 reviews, weighted 4.9 average (matches reviews page). |
| **Products — tools** | `sizing-kit` Sizing Kit ₹199 ("Reusable sizing kit · sizes 0–9, 10 tips", colour almond, finish glossy, single size `Custom`/one-size variant, stock 6 to match low-stock example); `adhesive-tabs-24` Adhesive Tabs (24-pack) ₹149; `brush-on-glue` Brush-On Nail Glue ₹199; `cuticle-pusher` Cuticle Pusher ₹99. Flagship for "Complete the look", "Shop adhesive & tools", bundles. **Placeholder prices pending confirmation.** |
| **Collections** | **Many-to-many** membership (matches Stitch grids): `evening-oxblood` "Collection 01 · Evening Oxblood" → Velvet Oxblood, Rose Wax French, Champagne Silk, Atelier Keepsake; `swan-lake-pearl` "Collection 02 · Swan Lake Pearl" → Swan Lake Pearl, Lavender Mist; `french-atelier` "Collection 03 · French Atelier" → Rose Wax French, Champagne Silk. Each product's first `collectionSlugs` entry is its primary collection (used for the product eyebrow, e.g. Velvet Oxblood → "Evening Oxblood Collection"). |
| **Bundles** | `bridal-trio` The Bridal Trio ₹3,299 (save ₹450; Velvet Oxblood + Swan Lake Pearl + Champagne Silk + extra adhesive kit); `evening-duo` Evening Duo ₹2,149 (save ₹250; Velvet Oxblood + Rose Wax French + 24-pack jelly tabs); `soft-atelier-duo` Soft Atelier Duo ₹2,249 (save ₹200; Swan Lake Pearl + Lavender Mist + brush-on glue). |
| **Discounts** | `VERAAH10` 10% off, min ₹999, 142/500, active; `VELVET250` ₹250 off, min ₹1,999, 38/100, active; `BRIDAL20` 20% off bundles, 0/200, paused. |
| **Mock orders** | `VRH-2048` Ananya Mehta, 15 Dec 2026, in transit, 2 items (Velvet Oxblood Almond·Med·M ₹1,299 + Swan Lake Pearl Oval·Short·S ₹1,199), subtotal ₹2,498, free shipping, total ₹2,498, paid via UPI, ETA Dec 19–21 2026, address 402 Rosebud Apartments, Pali Hill, Bandra West, Mumbai 400050; `VRH-2047` Rhea Sharma, packed, ₹1,199; `VRH-2046` Tara Kapoor, shipped, BlueDart AWB 78421093, ₹1,399, ETA Dec 17; `VRH-1892` delivered 28 Oct 2026, ₹1,399. New orders via `createOrder` get next id `VRH-2xxx` (max+1) and persist in `mock-db`. |
| **Reviews** | 6–8 reviews: Ananya M. (Mumbai, Velvet Oxblood, 5★, photo), Rhea S. (Bengaluru, Swan Lake Pearl, 5★, photo), Tara K. (New Delhi, Rose Wax French, 5★, photo), Kavya R. (Lavender Mist, 5★, pending), Meera N. (Swan Lake Pearl, 4★), Ishita B. (Champagne Silk, 5★), etc.; distribution 166/14/4 (5/4/3★) for overall 4.9/184. |
| **Journal (content collection)** | 3 Markdown posts: `how-to-make-press-on-manicure-last-14-days` (featured, Rituals, 4 min, swan cover, related `velvet-oxblood`,`brush-on-glue`), `almond-vs-oval-silhouette-guide` (Style Notes, 3 min, related `swan-lake-pearl`,`lavender-mist`), `storing-sets-keepsake-box-15-wears` (Care & Reuse, 5 min, related `atelier-keepsake`,`sizing-kit`). Frontmatter: `title, description, category, readTime, publishedAt, cover, coverAlt, featured, relatedProducts, relatedPosts`. |
| **FAQ (content collection)** | ~20–24 Markdown files with frontmatter `question, category (sizing|application|shipping|returns|care), order, answer summary`; seeded with the 4 Stitch answers (tabs 1–3 days vs glue 7–14 days; reusable up to 15 times; wrong size / 24-Nail Full Set & ₹199 sizing kit; shipping 48 h dispatch Mumbai, 3–5 days, free ≥₹1,499) + added Returns/Care/Shipping entries derived from policy copy. |
| **Policies (content collection)** | 4 Markdown files: `shipping-policy`, `returns-policy`, `privacy-policy`, `terms-of-service`; frontmatter `title, description, lastUpdated: 2026-12-01, order`. Copy split from `shipping_policies/code.html` (dispatch 48 h, free >₹1,499, flat ₹79 below; unopened + wax seal intact within 7 days, damaged photos to care@veraah.in within 48 h; privacy; terms). |
| **Other fixtures** | `testimonials.ts` (Ananya M. Mumbai, Rhea S. Bengaluru, Tara K. New Delhi quotes/ratings), `instagram.ts` (6 tiles → alt + link to instagram.com/veraahh), `lookbook.ts` (6 looks mapped to products with display meta), `admin.ts` (customers Ananya Mehta/Rhea Sharma/Tara Kapoor with spend/orders/sizes/notes; custom requests #CUS-108 Tara Kapoor "Bridal Pearl & Gold Foil French" needing quote & #CUS-107 Meera Nair "3D Velvet Cat-Eye Set" quote sent; team Roshni Verma Owner, Neha Joshi Fulfillment Lead; 7-day/30-day sales series; adjustment history; content drafts). |
| **Store config** | `storeName: "Veraah Atelier"`, support email `care@veraah.in`, instagram `@veraahh`, `freeShippingThreshold: 1499`, `flatShippingRate: 79`, `expressShippingRate: 149`, `codFee: 50`, `gstRate: 18` (prices GST-inclusive, display "Inclusive of all taxes"), `returnWindowDays: 7`, `currency: "INR"`, `maxQtyPerLine: 10`. |

### 8.3 `lib/api` signatures (all async `Promise`-returning so a real backend can replace mocks; only module importing `src/data` and content loaders)

```ts
// products.ts
getProducts(query?: ProductQuery): Promise<Product[]>
// ProductQuery: { collection?: string; category?: 'sets'|'tools'; tags?: ('new'|'bestseller'|'sale')[];
//   shapes?: Shape[]; lengths?: Length[]; colour?: ColorFamily[]; finishes?: Finish[];
//   minPrice?: number; maxPrice?: number; sort?: 'featured'|'newest'|'price-asc'|'price-desc'; limit?: number; offset?: number }
getProduct(slug: string): Promise<Product | null>
getRelatedProducts(slug: string, limit?: number): Promise<Product[]>            // same collection first, then bestsellers
getCompleteTheLook(productSlug: string): Promise<Product[]>                     // tools relevant to a set
// collections.ts
getCollections(): Promise<Collection[]>
getCollection(slug: string): Promise<Collection | null>
getCollectionProducts(slug: string, query?: Omit<ProductQuery,'collection'>): Promise<Product[]>
// bundles.ts
getBundles(): Promise<Bundle[]>
getBundle(slug: string): Promise<Bundle | null>
// search.ts
searchProducts(params: { q: string; shapes?: Shape[]; lengths?: Length[]; colour?: ColorFamily[];
  sort?: 'relevance'|'price-asc'|'price-desc'; limit?: number }): Promise<SearchResult>
// SearchResult: { query: string; total: number; products: Product[]; suggestedCollections: Collection[] }
// cart.ts (pure helpers + mock service)
validateDiscount(code: string, subtotal: number, items: CartItem[]): Promise<DiscountResult>
// DiscountResult: { ok: true; code: string; label: string; discount: number } | { ok: false; error: string }
estimateDelivery(pin: string): Promise<{ serviceable: boolean; etaLabel: string; codAvailable: boolean }>
calculateTotals(input: { items: CartItem[]; promoCode?: string; shippingMethod?: 'standard'|'express'; paymentMethod?: 'upi'|'card'|'wallet'|'cod' }): Totals
// Totals: { subtotal, discount, shipping, codFee, total, freeShippingRemaining, itemCount }
// orders.ts
createOrder(input: CheckoutInput): Promise<Order>              // validates with Zod, assigns id/eta/timeline, saves in mock-db, returns Order
getOrders(): Promise<Order[]>                                   // mock account history + local orders
getOrder(id: string): Promise<Order | null>
trackOrder(input: { orderNumber: string; email: string }): Promise<TrackResult>   // ok/error
submitReturnRequest(input: ReturnRequestInput): Promise<{ id: string; message: string }>
// forms.ts
submitContactForm(input: ContactInput): Promise<{ ok: true; message: string }>
subscribeNewsletter(input: { email: string }): Promise<{ ok: true; message: string }>
submitCustomOrder(input: CustomOrderInput): Promise<{ id: string; message: string }>
notifyMe(input: { productSlug: string; variantId: string; email: string }): Promise<{ ok: true }>
submitReview(input: ReviewInput): Promise<{ id: string; status: 'pending' }>
// reviews.ts
getReviews(query?: { productSlug?: string; rating?: number; withPhotos?: boolean }): Promise<Review[]>
getReviewSummary(productSlug?: string): Promise<{ average: number; total: number; distribution: { stars: number; count: number }[] }>
// account.ts (mock only)
signIn(input: { email: string; password: string }): Promise<AuthUser>
signUp(input: { name: string; email: string; password: string }): Promise<AuthUser>
requestPasswordReset(email: string): Promise<{ ok: true }>
```

`src/lib/format.ts`: `formatINR(n)` → `₹1,299` (`Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', maximumFractionDigits:0 })`), dates as `15 Dec 2026`. `src/lib/icons.ts` re-exports used lucide icons.

### 8.4 Nanostores (state shape, persistence, actions)

`src/stores/persist.ts` wraps `atom` so every mutation writes to `localStorage` (SSR-guarded: `typeof window !== 'undefined'`), listens to `storage` events for cross-tab sync, and validates restored JSON with Zod; keys are versioned (`veraah:cart:v1`). Hydration-safe pattern: initial atom value is the safe default; a `hydrateStores()` call in a tiny inline module (imported by `HeaderActions`/`CartDrawer` or a one-off `<script>` in `BaseLayout`) loads persisted values after mount to avoid SSR mismatches; islands read via `useStore()` from `@nanostores/react`.

```ts
// stores/cart.ts
export interface CartState { items: CartItem[]; promoCode: string | null; discountLabel: string | null; updatedAt: string }
export const cartStore = persistedAtom<CartState>('veraah:cart:v1', { items: [], promoCode: null, discountLabel: null, updatedAt: '' });

export const cartCount = computed(cartStore, (c) => c.items.reduce((n, i) => n + i.qty, 0));
export const cartSubtotal = computed(cartStore, (c) => c.items.reduce((s, i) => s + i.unitPrice * i.qty, 0));
export const freeShippingRemaining = computed(cartSubtotal, (s) => Math.max(0, FREE_SHIPPING_THRESHOLD - s));
export const cartIsEmpty = computed(cartStore, (c) => c.items.length === 0);
// derived totals via lib/pricing.calculateTotals(cartStore.get(), ...) in components (pure, sync)

// actions
addItem(input: { productSlug: string; variantId: string; qty?: number }): void           // resolves from lib/api at call site; stores snapshot; merges same key
addBundle(bundle: Bundle): void
addGiftCard(details: GiftCardDetails): void
setQty(key: string, qty: number): void        // qty <= 0 removes; clamps 1..10
removeItem(key: string): void
clearCart(): void
applyPromo(code: string): Promise<void>       // calls validateDiscount, stores promoCode/label, recomputes totals helper
removePromo(): void

// stores/wishlist.ts
export const wishlistStore = persistedAtom<string[]>('veraah:wishlist:v1', []);   // product slugs
toggleWishlist(slug: string): void; isWishlisted(slug: string): boolean

// stores/ui.ts  (not persisted)
export const cartDrawerOpen = atom(false); export const mobileMenuOpen = atom(false);
export const toastStore = atom<{ id: number; message: string; tone: 'default'|'success'|'error' } | null>(null);
openCartDrawer(), closeCartDrawer(), openMobileMenu(), closeMobileMenu(), showToast(message, tone?)

// stores/orders.ts
export const lastOrderStore = persistedAtom<Order | null>('veraah:last-order:v1', null); // set by Checkout on success; read by OrderConfirmation
export const ordersStore = atom<Order[]>([]);                                   // hydrated from mock-db + getOrders()

// stores/search.ts
export const recentSearchesStore = persistedAtom<string[]>('veraah:recent-searches:v1', []); // max 5, deduped, newest first

// stores/auth.ts (mock)
export const authStore = persistedAtom<{ user: { name: string; email: string } | null }>('veraah:auth:v1', { user: null });
signInMock(user), signOutMock()

// stores/account.ts (mock, persisted 'veraah:account:v1')
export const savedProfileStore = persistedAtom<SavedProfile>('veraah:account:v1', { hands: {...}, addresses: [...], defaultAddressId });
```

**Cart math (`lib/pricing.ts`, pure & unit-testable):** `subtotal = Σ unitPrice × qty`; `discount` = VERAAH10 → `min(round(subtotal*0.10), …)` when subtotal ≥ ₹999; VELVET250 → ₹250 when subtotal ≥ ₹1,999; BRIDAL20 → 20 % of bundle lines only (paused → error); `shipping`: standard is free when the merchandise subtotal (before discount, excluding gift cards) ≥ ₹1,499, else ₹79; express is a flat ₹149 in place of standard; gift-card-only carts ship free; `codFee` ₹50 when payment = `cod`; `total = subtotal − discount + shipping + codFee`. Free-shipping progress uses subtotal before discount (default; matches Stitch). No tax line (prices GST-inclusive).

**localStorage keys:** `veraah:cart:v1`, `veraah:wishlist:v1`, `veraah:last-order:v1`, `veraah:recent-searches:v1`, `veraah:auth:v1`, `veraah:account:v1`, `veraah:mock-db:v1` (mock orders/custom requests/admin edits/reviews), `veraah:admin-gate` (sessionStorage, demo passphrase). All wrapped in try/catch (private mode safe). No sensitive data is ever stored (it's all mock).

**Optimistic & latency model:** mock API calls resolve after a small `await sleep(150–300 ms)` in islands where loading states are required (catalog skeleton, checkout processing 1200 ms, search 200 ms debounce, form submits 400 ms) so skeleton/spinner/disabled states are demonstrable.

---

## 9. Phases & milestones

Milestones run in order; each ends with `npm run check && npm run lint && npm run test && npm run build` and a 390 px / 1440 px pass. Nothing is deployed; the site runs locally with `npm run dev` / `npm run preview`. Default pacing: pause after **(g)** for your review of the complete Phase 1 storefront before building Phase 2 and admin (open question 3).

| # | Milestone | Deliverables | Acceptance criteria | What you should check |
|---|---|---|---|---|
| **a** | **Setup + tokens** | Scaffold Astro 7.5.2 + React + Tailwind 4 project in the agreed root (manual files, exact pinned versions from §1, `package-lock.json`); `astro.config.mjs` (`output: 'static'`, `trailingSlash: 'always'`, `site`, `react()`, `tailwindcss()`, `sitemap()` filter, prefetch); `tsconfig.json` strict + `@/*` alias; ESLint flat config (astro, typescript-eslint, jsx-a11y-x, custom no-hex / no-`md:` / data-import rules), Prettier, `.gitignore`, `.nvmrc`, README; `src/styles/global.css` with **all §4 tokens** and base/client component layers; Fontsource imports in `BaseLayout`; `src/lib/{schemas,format,storage,icons}.ts`; `src/data/store-config.ts`; copy 5 brand PNGs into `src/assets/brand/`; generate placeholder art + favicon/OG; private `/styleguide/` specimen page. | `npm run dev` boots; `npm run build` passes; every token utility compiles (`bg-parchment`, `text-h1-mobile sm:text-h1`, `p-2xl`, `rounded-md`, `shadow-popover`, `ease-brand`, `animate-fade-up`); default Tailwind colours/shadows are unreachable; fonts load from local `/@fs` (no Google Fonts/Material Symbols requests); no hex in `src/**/*.{astro,tsx,ts}` outside `styles/global.css`. | `/styleguide/` at 390 and 1440: palette, type scale, buttons (all 5 variants), inputs/focus/error, chips, badges, radii, shadow, motion, icons. Confirm Cormorant Garamond/Jost render and the wordmark tracking looks right. |
| **b** | **Layout shell + shared** | `BaseLayout`, `StorefrontLayout`, `FocusedLayout`, `AdminLayout` placeholders; `AnnouncementBar`, `Navbar`, `MinimalHeader`, `Footer`; islands `HeaderActions`, `MobileMenu`, `CartDrawer` (empty shell working), `ToastHost`; UI primitives (`Button`, `IconButton`, `Field`/inputs, `Badge`, `Tag`, `Price`, `RatingStars`, `SectionHeading`, `Eyebrow`, `WaxSeal`, `Logo`, `Skeleton`, `EmptyState`, `Prose`); `ProductCard.astro` + `ProductCard.tsx` parity; `NewsletterForm`; `src/stores/{persist,cart,wishlist,ui}.ts` skeletons; initial routing stubs for Phase 1. | Header links exactly **Shop · Collections · Sizing guide · Journal · About** with active underline; icons search/account/wishlist/bag + live badge; mobile drawer is a focus-trapped Oxblood dialog (ESC, scroll lock, focus return); footer matches DESIGN §6 on every storefront page; skip link works; 44 px targets; no layout shift on hydration; `FocusedLayout` shows minimal header/footer on `/checkout/` stub; `AdminLayout` renders Oxblood sidebar + mobile nav. | Keyboard-only pass: tab through announcement → nav → mobile menu → footer; open/close drawer with mouse + ESC; zoom 200 %; check the Oxblood/Parchment rhythm and Gold hairlines on Home/Shop/About at 390 and 1440. |
| **c** | **Home** | Full `/` with all 12 sections in SCREEN.md/DESIGN.md order: announcement, nav, split hero (mobile image on top), 3 collection tiles, 4 bestsellers, Oxblood brand-story band with wax-seal + gold hairlines, Blush apply strip (3 numbered steps), sizing teaser ("Find your size" → `/sizing-guide/`), 3 testimonials, 6-tile Instagram grid → `@veraahh`, newsletter band, full footer. Data via `getProducts`/`getCollections` + `testimonials`/`instagram`; local hero/swan/editorial imagery; scroll reveals. | All 12 sections present in order; hero CTAs "Shop the set" → `/shop/`, "Find your size" → `/sizing-guide/`; collection tiles → `/collections/[slug]/`; product cards from catalogue (canonical prices); images have width/height + alt; no horizontal scroll at 390; `astro check` clean. | Hero split at 1440 vs stacked at 390; brand-story band contrast; apply strip numbering; hover states on cards/tiles; newsletter success/error; footer columns. |
| **d** | **Shop / Collection / PDP** | `CatalogExplorer` island (Shape, Length, Colour, Finish, Price buckets; sort; URL sync; Load more; skeletons; empty + Clear filters; mobile bottom sheet; sticky desktop sidebar); `/shop/` (+ `?category=tools`); `/collections/` and `/collections/[slug]/` (3 collections via `getStaticPaths`, editorial block mid-grid); `/products/[slug]/` (10 products via `getStaticPaths`): `ProductGallery`, `ProductPurchasePanel`, `StickyAddToBag`, 4 native-details accordions, reviews block, Complete the look (tools + `AddToBagButton`), You may also like, breadcrumbs, SEO meta + Product JSON-LD; Add to bag opens drawer + toast; wishlist toggle; Notify me for OOS variants. | Filter combinations return correct sets; "Showing N of M sets" is computed (default 6 nail sets); Load more appends until exhausted; filters/sort survive reload via URL; unavailable variant combos disabled with message; sold-out variant shows Notify me + email validation (mock success); tool products render simplified panel; bundle detail reuses the template; 404 for unknown slugs; mobile sticky bar mirrors selected price. | Shop at 390: filter bottom sheet (all filters, Reset/Apply, focus trap) and 2-col grid; at 1440: 4-col grid + sticky sidebar. PDP: chain Shape→Length→Size and watch price/stock/CTA; add to bag → drawer opens; sold-out combo; gallery swipe/keyboard; accordions; Checkout blocked when empty. |
| **e** | **Search / Cart / Checkout / Confirmation** | `SearchExperience` (`/search/`); full `CartDrawer` (View bag, free-shipping bar, empty state with suggestions, 44 px qty steppers, focus trap); `/cart/` (`CartPage`, promo codes, PIN estimate, summary, You may also like, empty state); `/checkout/` (`CheckoutForm`, FocusedLayout, shipping methods, UPI/Card/Wallet/COD, validation, processing, failure/retry via card ending `0002`, mobile summary + sticky Place order); `/order-confirmation/` (reads order store, guest create-account prompt, suggestions, empty fallback); pure `pricing.ts` + `createOrder` + unit tests. | End-to-end happy path: PDP → drawer → cart → checkout → confirmation works at 390 and 1440; totals identical in drawer/cart/checkout/confirmation; ₹1,499 threshold (free vs ₹79), Express ₹149, COD +₹50, VERAAH10/VELVET250 rules and paused BRIDAL20 verified in tests; cart/discount persists across reload; invalid PIN/discount show inline errors; checkout with empty cart shows a friendly empty prompt; card inputs never persisted; failed payment shows Retry; direct visit to confirmation shows empty state. | Run two purchases (below and above ₹1,499, one COD, one UPI/Card). Test promo invalid/minimum cases, test card `4000 0000 0000 0002` failure + retry, reload mid-flow, browser back from confirmation, mobile sticky bar and collapsible summary. |
| **f** | **Remaining Phase 1** | `/sizing-guide/` (illustrations, chart, kit button, FAQ link); `/guide/apply-and-remove/` (12 illustrated steps, video placeholder, care link, shop tools); `/about/` (swan header, pull quotes, values, founder note, wax-seal band); `/contact/` (validated form + success); `/faq/` (`FaqExplorer`, all 5 categories incl. Returns, content collection); `/account/login/` (`AuthForms` mock auth, reset confirmation); `/account/` dashboard; `/account/orders/` (history + detail, invoice blob, Reorder, Request return); `/policies/` + `/policies/[slug]/` (4 pages, sticky TOC); `/404` + `/maintenance/`; footer/header links all resolve; sitemap + robots. | Every Phase 1 screen route renders with real states; forms validate with Zod and announce errors (`aria-invalid`, `aria-describedby`); signed-out `/account/*` redirects to `/account/login/?redirect=…`; policy Markdown renders via `getStaticPaths` + `render(entry)` with working TOC; 404 returns styled page; no dead internal links (crawl check). | Sign in with any valid email/password, sign out, visit each account route signed out/in; reopen a past order, reorder, download invoice; submit contact/FAQ search; resize policy/article pages to check 65ch column + sticky TOC; view 404 at `/404` and `/does-not-exist/`. |
| **g** | **Polish: motion / SEO / a11y / perf** | Final pass over every Phase 1 page: scroll reveals + hover zoom + reduced-motion; SEO titles/descriptions/canonical/OG/Twitter/JSON-LD (Organization, WebSite, Product, BreadcrumbList, FAQPage); sitemap filter; `noindex` on private routes; a11y audit fixes (focus order, traps, live regions, 44 px targets, contrast, selected-state check icons); performance pass (image `getImage` srcsets, lazy/fetchpriority, font subsets, island hydration tuning, no unused JS); Vitest suite for `lib/pricing`, `createOrder`, `searchProducts`, variant availability, SEO builders; README. | `astro check` 0 errors; ESLint 0 errors; unit tests green; build clean; Lighthouse mobile on Home, Shop, PDP, Checkout: Performance ≥ 90 (target 95+), Accessibility 100, Best Practices 100, SEO 100; axe DevTools 0 critical/serious; all flows usable keyboard-only; `prefers-reduced-motion` removes non-essential motion; no console errors or hydration warnings; sitemap contains only indexable routes. | Review the Lighthouse/axe summary and spot-check Home, Shop, PDP, Checkout at 390/1440 with reduced motion enabled and keyboard only. Confirm placeholders/claims flagged in §11. **Pause point for Phase 1 sign-off.** |
| **h** | **Phase 2 storefront, account & utility** | `/new-arrivals/`, `/bestsellers/`, `/sale/` (preset catalog views + banners); `/gift-cards/` (`GiftCardForm` with custom amount + delivery date); `/bundles/` + `/bundles/[slug]/`; `/custom-order/` (4-step wizard, previews, confirmation); `/lookbook/` (masonry + modal + product tags); `/journal/` + `/journal/[slug]/` (content collection, chips, article with inline product cards, related, newsletter); `/reviews/` (`ReviewsExplorer` 5-bar summary, filters, write-review modal); `/track-order/`; `/wishlist/`; `/account/saved/`; `/account/returns/`; `/care-guide/`; extra content (Journal posts, FAQ entries, reviews, lookbook, care data). | Every Phase 2 SCREEN.md element and state present; journal articles build via `getStaticPaths`; wishlist persists and Move to bag works; reviews modal adds a pending review in demo state; custom-order wizard validates per step and uploads stay client-side; gift card adds correct line with metadata; all new routes linked from nav/footer where appropriate and included in sitemap (except wishlist/track/account). | Spot-check each Phase 2 route at 390 and 1440; complete a custom-order request and a return request; filter reviews and submit one; read a journal article end-to-end; check lookbook modal keyboard behaviour. |
| **i** | **Admin behind `/admin`** | `AdminShell` + gate/reset; Phase 1 admin: `/admin/` (`AdminDashboard` 7D/30D chart, low stock, top products, recent orders), `/admin/products/` (list, New set, full editor + variant builder), `/admin/inventory/` (filters, inline adjust, history), `/admin/orders/` (tabs, search/date, detail, tracking/label/refund/notes); Phase 2 admin: `/admin/customers/`, `/admin/discounts/`, `/admin/custom-orders/`, `/admin/reviews/`, `/admin/content/`, `/admin/settings/`; admin data seeds; `noindex`, unlinked from storefront, excluded from sitemap; cosmetic demo gate default. | All 10 admin routes build statically; sidebar/bottom nav works at 390 and 1440; mock edits persist in `veraah:admin:v1` across pages/reload and can be reset; no admin edits affect prerendered storefront content; admin pages carry `noindex`; gate is clearly labelled demo-only; `astro check`/lint/tests/build green. | Open `/admin/` (gate if enabled), adjust stock in Inventory → see the variant/product stock and adjustment log update after reload; change an order to Shipped; approve a review; create a discount; test mobile bottom nav + More drawer; Reset demo data. |

---

## 10. Quality plan

### 10.1 Responsive & layout

- Mobile-first base styles target **390 px** (no horizontal scroll down to 320 px); tablet at `sm:` (640 px); desktop at `lg:` (1024 px) with content capped at **1200 px** and 48 px side margins (`lg:px-page-margin-desktop`). Avoid `md:` layout switches (not a DESIGN breakpoint; ESLint/grep flag).
- Product grids 2 / 3 / 4 columns, 24 px gap (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-lg`). Sticky elements: shop filter sidebar ≥1024 px; PDP mobile Add-to-bag bar with `env(safe-area-inset-bottom)` padding; checkout summary bar collapses on mobile, sticky Place order inside the form; admin bottom nav on mobile.
- Zoom/reflow check at 200 % and 320 px width; tap targets ≥ 44×44 px with ≥ 8 px spacing; no text below 12 px.

### 10.2 Accessibility (WCAG 2.2 AA target)

- **Semantics & structure:** landmarks (`header`, `nav`, `main`, `footer`), one `h1` per page, ordered headings, skip link in `BaseLayout`, `aria-current="page"` on active nav/admin links, breadcrumbs on PDP/collections/articles.
- **Focus:** visible `focus-visible` ring everywhere (Burgundy border + 3 px Lavender Mist ring on inputs; 2 px ring + offset on controls; never `outline: none` without replacement). No positive `tabindex`.
- **Dialogs/drawers** (cart drawer, mobile menu, lookbook modal, review modal, admin More drawer): `role="dialog"`, `aria-modal="true"`, labelled by heading, focus trap, Escape to close, backdrop click, scroll lock, focus returned to trigger. Mobile filter sheet and TOC behave the same.
- **Forms:** labels above inputs (never placeholder-only), `aria-invalid`, `aria-describedby` pointing at error text, error summary with links at top of checkout on submit, `autocomplete` attributes, inline success with `role="status"`. Auth tabs use `role="tablist"` / `tab` / `tabpanel` with arrow keys.
- **Selection & state:** selected chips use Burgundy fill + border + `Check` icon + `aria-pressed` (never colour alone); wishlist heart `aria-pressed`; step progress uses text ("Step 2 of 4") plus visual; toasts in an `aria-live="polite"` region; cart/search result counts announced.
- **Colour & contrast:** verified pairs from DESIGN §11 (Charcoal/Parchment, Burgundy/Parchment, Parchment/Oxblood, Parchment/Burgundy, Blush Mauve/Oxblood); Gold never used for body copy/buttons on light — only hairlines, ornaments, icons and small labels/links on Oxblood; focus rings and error colours checked against adjacent surfaces.
- **Media & motion:** descriptive `alt` from data for every content image (decorative ornament SVG `aria-hidden="true"`); icon-only buttons have `aria-label`; video placeholder is a labelled static card (not a fake player); `prefers-reduced-motion: reduce` disables reveals/slide/zoom/smooth scroll and collapses transitions to near-zero; no autoplay/parallax.
- **Checks:** `eslint-plugin-jsx-a11y-x` rules, axe DevTools on every template, keyboard-only pass of the main purchase/account/FAQ/custom-order/lookbook flows, 200 % zoom.

### 10.3 SEO & metadata

- `BaseLayout` props: `title`, `description`, `canonical` (from `Astro.site` + path), `ogImage` (default `/og-default.jpg` 1200×630), `type`, `noindex`, JSON-LD slot; unique titles/descriptions per page; `lang="en-IN"`; Twitter card tags.
- Structured data: `Organization` + `WebSite` (home), `Product` + `Offer` (`priceCurrency: 'INR'`, availability from variant stock) + `AggregateRating` (from mock reviews) + `BreadcrumbList` on PDP; `Article` on journal posts; `FAQPage` on `/faq/`; `CollectionPage`/`ItemList` on collections/shop optionally. Built in `src/lib/seo.ts` and covered by unit tests (JSON round-trip, no `undefined` fields).
- `@astrojs/sitemap` with `site` set and a filter excluding `/admin/`, `/account/`, `/checkout/`, `/cart/`, `/order-confirmation/`, `/wishlist/`, `/search/`, `/track-order/`, `/maintenance/`, `/styleguide/`; `public/robots.txt` disallows those paths and points to `/sitemap-index.xml`; those pages also emit `<meta name="robots" content="noindex, follow">` (or `noindex, nofollow` for admin/account/checkout).
- Placeholder content (journal, FAQ, policies) is real Markdown rendered at build so crawlable HTML exists without JS; internal links use trailing-slash canonical paths; 404 returns proper status via host.

### 10.4 Performance

- **Static-first:** Astro renders every page to HTML at build; React hydrates only islands. Static sections (hero, collections, story bands, guides, policies, journal articles) ship no component JS of their own.
- **Hydration discipline:** `client:load` only for global chrome and above-the-fold/primary interactive islands; `client:visible` for below-fold forms/cards (`NewsletterForm`, `ContactForm`, `FaqExplorer`, `AddToBagButton`, `WishlistButton`, `SizeKitAddButton`); `client:idle` for non-critical filters (`JournalCategoryChips`). Re-audit in Milestone g and downgrade any island whose interactivity is not needed on first paint. No `client:only`.
- **Images:** all local assets through `astro:assets` (`<Image>`/`<Picture>` in Astro; `getImage` srcsets passed to islands), responsive `sizes`, AVIF/WebP, 4:5 products, width/height always set to prevent CLS, lazy loading below the fold, `fetchpriority="high"` on the home hero only. No remote Google AIDA URLs. Placeholder assets are small.
- **Fonts:** self-hosted Fontsource WOFF2, only needed weights (Cormorant Garamond 500 + 500 italic, 600; Jost 400/500), latin subset, `font-display: swap`; no Google Fonts/Material Symbols requests.
- **CSS/JS:** single Tailwind CSS build; tokens-only utilities; no chart/animation/form/date libraries (SVG bars, CSS transitions, native `<details>`, native date input, `Intl`). lucide-react named imports only.
- **Budgets/targets (Milestone g):** React runtime + global chrome JS ≤ ~80 KB gzip on storefront pages; route-specific island JS ≤ ~35 KB gzip; no route’s total JS > ~130 KB gzip; Lighthouse mobile Performance ≥ 90 (goal 95+), LCP < 2.5 s, CLS < 0.05, INP < 200 ms; no long tasks from hydration on load. Measure with `astro build` output sizes + Lighthouse against `npm run preview`.

### 10.5 Code quality, testing & guardrails

- **TypeScript strict**; no `any` in app code; `astro check` clean; shared domain types inferred from Zod (`z.infer`).
- **ESLint flat config:** `eslint-plugin-astro`, `typescript-eslint`, `eslint-plugin-jsx-a11y-x`, plus custom rules/scripts: no direct `@/data/*` imports outside `src/lib/api/**`; no `md:` layout prefixes in class strings; no hex/rgb literals in `src/**/*.{astro,tsx,ts}` excluding `src/styles`; warn on raw `target="_blank"` without `rel="noopener noreferrer"`; hooks rules in islands. `public/illustrations/*.svg` are assets and may carry the palette.
- **Prettier** (`prettier-plugin-astro`, `prettier-plugin-tailwindcss`) with `format:check` in the verification command.
- **Vitest unit tests (`tests/`):** pricing/totals matrix (thresholds, express vs standard, COD, discounts, paused code, gift-card exclusion, cap at subtotal), `createOrder` (re-pricing, stock rejection, ID generation, totals match `pricing.ts`), `searchProducts` (name/collection/tag/finish/colour, empty query), variant availability helper, discount validation, JSON-LD builders.
- **Manual QA per milestone:** 390/1440 screenshots or devtools check, keyboard pass, axe DevTools, Lighthouse on main templates. Optional follow-up (not default): Playwright + `@axe-core/playwright` smoke suite.
- **Git/CI:** repository init optional (folder is not currently a git repo); if wanted, a single GitHub Actions workflow running check/lint/test/build.

### 10.6 Browser & runtime support

Modern evergreen browsers (Chrome, Safari, Firefox, Edge last 2 versions; iOS Safari 16+, Android Chrome). No IE. `IntersectionObserver` reveal script guarded and content visible without JS; CSS `:has` avoided for critical behaviour; `dvh` with fallbacks; `localStorage` unavailable (private mode/quota) falls back gracefully to in-memory stores with a non-blocking warning toast when persistence fails.

---

## 11. Assumptions & risks

| # | Assumption / risk | Mitigation / note |
|---|---|---|
| R-1 | **Everything transactional is front-end mock.** There is no server, database, payment gateway, email or auth. | All mock handlers live in `lib/api` + `mock-db.ts`; UI carries "Demo checkout — no real payment is taken" copy at checkout; no secrets/env vars; README states clearly what becomes real at backend integration. |
| R-2 | **Mock auth/account/admin guards are cosmetic.** Static HTML is prerendered; localStorage can be edited; the admin passphrase is not security. | Admin/account/checkout are `noindex`; no real or sensitive data is embedded; gate is labelled "Demo only"; real deployment must put admin behind server auth. |
| R-3 | **Placeholder imagery.** Real product/collection/lookbook/journal/review/Instagram photos do not exist in the export (remote Google AIDA URLs will expire; JS points at missing `../../images/*.jpg`). | Use the 5 local brand PNGs for hero/brand/instruction contexts and clearly branded 4:5 placeholders for products; all keys in `src/lib/images.ts`; README lists every placeholder to replace; layout/ratio/alt dimensions are final so swapping photos is drop-in. |
| R-4 | **Copy & claims need business/legal review.** Shipping/returns/claims, FAQ answers, journal posts, care guide, reviews, bundle contents, extra FAQ entries and tool prices are seeded or written in Veraah voice. | Working copy is centralised in `src/data/*`, content collections and `store-config.ts`; flagged claims ("reusable up to 15 wears", "1–3 days with tabs / 7–14 days with glue", "₹199 sizing kit credited back", return window, dispatch times, "Last updated" date) are listed in §3 C-52 and README for approval. Policy pages are templates, not legal advice. |
| R-5 | **Pricing inconsistency in Stitch.** Champagne Silk ₹1,399 vs ₹1,199 sale; Velvet Oxblood/Swan Lake Pearl differ on wishlist; tools have no prices. | Single canonical catalogue (`src/data/products.ts`, §3 C-47/C-48); placeholder prices for 4 tools are flagged (open question). If you prefer Champagne Silk at ₹1,199 sale, it is a one-line data change + sale page derives automatically. |
| R-6 | **Catalog size.** Only 6 nail sets exist; "Showing 6 of 18 sets" is static Stitch copy. | All counts computed from data; default shop shows 6 nail sets + 4 tools under `?category=tools`. Adding sets later requires only `products.ts` (+ images); layout/grid/Load more already support growth. |
| R-7 | **Static hosting limits.** Search, filters, checkout and admin run client-side; catalogue JSON is shipped to the browser when an island needs it (small mock catalogue); maintenance page requires host-level toggle; `/api` routes are not available. | Acceptable for 10-product mock; if the catalogue grows or real checkout/admin arrives, move data access behind a server API/SSR adapter without changing component contracts (`lib/api` is the seam). SPA-style query params handled with `history.replaceState`. |
| R-8 | **Version drift / peer constraints.** Versions were verified 16 Dec 2026; npm `latest` TypeScript is 7.0.2 but incompatible with `@astrojs/check` 0.9.12 / `typescript-eslint` 8.76.0 peer ranges; Astro 7 requires Node ≥ 22.23.4 (local Node v26.15.0, npm 11.21.3). | Pin exact versions + `package-lock.json`; TypeScript pinned to 6.0.3; `.nvmrc` records the Node floor; revisit TS 7 when tooling declares support. Only official docs/registry versions used; no guessed APIs. |
| R-9 | **Tailwind v4 differences.** CSS-first `@theme`, no JS config; default palette/fonts/shadows are reset so custom utilities are mandatory; the Stitch classes (`font-headline`, `text-headline-lg`, `light-*`/`dark-*` colours) are not ported 1:1. | Token map in §4 is the contract; `/styleguide/` proves every utility; `no-hex`/no-`md:` checks enforce guardrails; component layers (`.container-page`, `.reveal`, `.prose-veraah`) cover repeated patterns. |
| R-10 | **Hydration/localStorage mismatches & flicker.** Persisted cart/wishlist counts differ between build-time HTML and first browser render. | Counts/drawer-dependent UI render after mount; `useStore` from `@nanostores/react`; `persist.ts` guards SSR; test with console open for hydration warnings; storage failures degrade to in-memory. |
| R-11 | **Admin demo persistence vs static content.** Admin edits (stock, orders, reviews, content drafts, settings) live in browser localStorage and cannot rewrite prerendered pages or Markdown files. | Clearly a front-end workflow demo; "Reset demo data" restores seeds; seeded admin data matches catalogue/orders; content manager edits are draft-only and never touch `src/content`. |
| R-12 | **Icons/fonts integration details.** Using `lucide-react` inside `.astro` components relies on React SSR at build; Fontsource latin-subset entry points and `@tailwindcss/typography` v4 compatibility need a quick smoke test. | Verify in Milestone a (`/styleguide/`); fallback for icons is a thin `Icon.astro` wrapper with the same Lucide paths/stroke; typography plugin applied via `@plugin` and `.prose-veraah`; no runtime impact. |
| R-13 | **Export path & workspace files.** Export is at `/home/ashmitaryan/Veraah/veraah`, DESIGN/SCREEN at `/home/ashmitaryan/Downloads`; project root is `/home/ashmitaryan/Veraah` with this `PLAN.md` at the root. | Resolved: scaffolded at `/home/ashmitaryan/Veraah`; `./veraah` stays read-only and is ignored by tooling. |
| R-14 | **Accessibility of custom motion/drawers.** Scroll reveals, modal traps and focus management are easy to get subtly wrong. | Shared `Modal`/`Drawer` primitives, CSS-only reveal fallback (content visible), reduced-motion overrides, keyboard/axe checks in each milestone and a dedicated audit in Milestone g. |
| R-15 | **No automated end-to-end browser tests by default.** Regressions in checkout/account flows rely on unit tests + manual QA. | Vitest covers pricing/order/search logic; optional Playwright + axe suite can be added later (open question 10). |

---

## 12. Open questions (with recommended defaults)

1. **Project root & placeholder files** — **Resolved:** project root is `/home/ashmitaryan/Veraah`, with `PLAN.md` at the root and `./veraah` kept read-only.
2. **Package manager** — **Resolved:** npm with `package-lock.json`.
3. **Delivery pacing & scope** — **Resolved:** build milestones a–g, then Phase 2 storefront (h). Admin (i) deferred; pause for approval after a and at milestone boundaries.
4. **Admin access** — **Deferred** (not built in this pass). The §7.5/milestone (i) plan remains documented for a later approval.
5. **Mock auth / account / checkout behaviour** — **Resolved:** accept valid mock credentials, simulate Google sign-in with a toast, keep everything client-side/localStorage, UPI/Card/Wallet/COD UI-only with mock processing and simulated failure/retry; label checkout "Demo checkout — no real payment is taken".
6. **Images** — **Resolved:** copy the 5 brand PNGs into `src/assets/brand/`; use local designed 4:5 placeholders for missing photography; no remote Stitch URLs.
7. **Mock catalogue scope & tool prices** — **Resolved:** 6 sets + 4 tools at placeholder prices (Sizing Kit ₹199, Adhesive Tabs ₹149, Brush-on Glue ₹199, Cuticle Pusher ₹99), all in one data file (`src/data/products.ts`); Champagne Silk ₹1,399 full price; only Rose Wax French ₹1,099 (was ₹1,399) on sale; all counts computed from data.
8. **Copywriting** — **Resolved:** reuse cleaned Stitch copy; write missing copy in Veraah's voice and mark new/draft copy for review; all strings editable in `src/content/*` and `src/data/*`.
9. **Site URL, contact & social defaults** — **Resolved:** site URL from `PUBLIC_SITE_URL` env (default `https://veraah.in`); `care@veraah.in` and `@veraahh` as placeholders in `src/data/store-config.ts`; OG default from the editorial wax-seal photo.
10. **Automated testing depth** — **Resolved default:** Vitest unit tests for pricing/orders/search + manual Lighthouse/axe checks; Playwright optional later. **Wishlist (new decision):** `/wishlist/` ships in Phase 1 (milestone f).
