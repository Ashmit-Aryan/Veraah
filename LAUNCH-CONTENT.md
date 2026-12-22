# Launch content checklist

Everything on the site that still needs a real answer from the business before Veraah opens to shoppers. The code works; these are the words, numbers, photos and legal details it shows. Each item names where to change it. When an item is settled, tick it here in the same pull request.

Written 2026-12-20, updated 2026-12-22 when the shop was connected to its backend. All of it is needed before launch.

**In the admin or in a file?** Products, prices, stock, bundles, promo codes, fees, delivery and return times and contact details are changed in the **admin**, and show in the shop at once. Their files in `src/data` only fill a new, empty database: once the backend has started, editing them changes nothing. Everything else below is a file in the code, and shows after the next build.

## 1. Photos (the biggest gap)

Every product, collection and bundle image is a drawn SVG placeholder. Search engines and social sites don't use SVGs for product results or share cards.

- [ ] **6 nail sets:** Velvet Oxblood, Swan Lake Pearl, Rose Wax French, Champagne Silk, Lavender Mist, Atelier Keepsake (`public/images/products/*.svg`, referenced in `src/data/products.ts`)
- [ ] **4 tools:** Sizing Kit, Adhesive Tabs, Brush-On Nail Glue, Cuticle Pusher (same folder)
- [ ] **3 collections:** Evening Oxblood, Swan Lake Pearl, French Atelier (`public/images/collections/`)
- [ ] **3 bundles:** The Bridal Trio, Evening Duo, Soft Atelier Duo (`public/images/bundles/`)
- [ ] **Lookbook:** 6 looks reuse the product art; they need photos of the sets being worn (`src/data/lookbook.ts`)
- [ ] **Instagram grid on Home:** 6 tiles from brand art (`src/data/instagram.ts`); swap in real posts
- [ ] **Apply and remove video:** a labelled placeholder card (`src/pages/guide/apply-and-remove.astro`)
- [ ] **Confirm the brand images may be used:** the swan painting and floral frame came from AI image tools (`src/assets/brand/`, listed in the README)

Recommended: WebP or JPG, at least 1200 px on the long side, 4:5 for products.

## 2. Prices and offers

- [ ] **Set and tool prices** are placeholders (admin, Products: sets ₹1,099 to ₹2,499, tools ₹99 to ₹199)
- [ ] **Bundle prices:** ₹3,299, ₹2,149 and ₹2,249 save ₹747, ₹398 and ₹398, more than the plan's ₹450, ₹250 and ₹200 (admin, Bundles)
- [ ] **Promo codes:** VERAAH10 (10% from ₹999), VELVET250 (₹250 from ₹1,999), BRIDAL20 (20% off bundles, paused) (admin, Discounts)
- [ ] **Newsletter promise:** "10% off your first set" (`src/components/sections/NewsletterBand.astro`)
- [ ] **Sizing kit credit:** "credited back on your first set" is left out until confirmed (`src/components/sections/SizingTeaser.astro`)
- [ ] **Gift cards:** amounts ₹500 to ₹10,000; no validity period or terms are stated yet (`src/lib/gift-card.ts`)
- [ ] **Atelier Keepsake lead time:** the made-to-order dispatch time isn't known (`src/data/products.ts`, marked `shortcut:`; fill it in before the first start of the live backend, because the admin can't change this line yet)

## 3. Shipping, returns and tax

In the admin, under Settings, unless a file is named. The shipping, returns, FAQ and checkout pages read from there, so one change updates them all.

- [ ] Free shipping from ₹1,499; standard ₹79 (3–5 business days); express ₹149 (1–2 business days)
- [ ] Cash on delivery fee ₹50
- [ ] Dispatch within 48 hours, from "our Mumbai atelier", by Delhivery / BlueDart
- [ ] Returns within 7 days with the wax seal intact; transit damage reported within 48 hours; refunds 5–7 business days after inspection
- [ ] **GST 18%, included in prices:** confirm the rate with the accountant. The shop only says that prices include GST; it doesn't show the rate or calculate with it
- [ ] Policies' "last updated" date: change it whenever a policy changes (`lastUpdated` in `src/data/store-config.ts`)

## 4. Legal (needs a lawyer)

- [ ] **Privacy policy, terms of service, shipping and returns policies** are draft wording (`src/lib/policies.ts`). On 2026-12-22 the privacy policy gained a line about accounts and the sign-in cookie, and the terms now list only the ways to pay that are open: have both read too
- [ ] **Business identity:** the terms don't name the legal entity, registered address or GSTIN yet
- [ ] **Data protection (India's DPDP Act):** the privacy policy needs a named contact for complaints, and how long data is kept
- [ ] **Payment provider:** when one is chosen, its name goes into the privacy policy's sharing section

## 5. Brand and contact details

- [ ] Store name **Veraah Atelier** (`src/data/store-config.ts`)
- [ ] Support email **care@veraah.in** (admin, Settings): make sure the inbox exists before launch
- [ ] Instagram **@veraahh** (admin, Settings): confirm the real handle (search engines read it from the site's structured data)
- [ ] Domain **veraah.in** (`PUBLIC_SITE_URL`)

## 6. Words to review

Written in the Veraah voice as a starting point. Each needs the business's own check.

- [ ] **About page:** the founder note and values need your own words (`src/pages/about.astro`)
- [ ] **Product descriptions:** 10 products (admin, Products)
- [ ] **FAQ:** 20 answers (`src/lib/faq.ts`)
- [ ] **Sizing guide:** nail widths in millimetres must be measured against the real tips (`src/lib/sizing.ts`)
- [ ] **Apply and remove guide:** 12 steps and their timings, plus the care cycle (`src/lib/guide.ts`)
- [ ] **Journal:** 3 posts (`src/content/journal/*.md`)
- [ ] **Lookbook:** 6 look titles and occasions (`src/data/lookbook.ts`)
- [ ] **Collections:** one line of copy each; 150–300 words would help search (`src/data/collections.ts`, before the first start of the live backend: the admin can't change collections yet)

## 7. Demo content to remove or replace

- [ ] Start the live shop with a new database, and never run `npm run task demo` on it. That command is the only thing that adds the made-up orders, customers and reviews

## 8. On the day

- [ ] Put the backend online first ([steps](./backend/README.md#putting-it-online))
- [ ] Set `PUBLIC_ALLOW_INDEXING=true`, `PUBLIC_SITE_URL` and `PUBLIC_API_URL`, then build the shop
- [ ] Redirect `www.veraah.in` to `veraah.in` at the host
- [ ] Verify the site in Google Search Console and Bing Webmaster Tools, and submit `sitemap-index.xml`
- [ ] Choose an analytics tool, if any; its address must be added to the Content Security Policy (`csp` in `astro.config.mjs`)
