# Launch content checklist

Everything on the site that still needs a real answer from the business before Veraah opens to shoppers. The code works; these are the words, numbers, photos and legal details it shows. Each item names the file to change. When an item is settled, tick it here in the same pull request.

Written 2026-12-20 against `main` at `298f57f`. The site stays private until a real backend exists (payments, orders, accounts, emails), so nothing here is urgent today. All of it is needed before launch.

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

- [ ] **Set and tool prices** are placeholders (`src/data/products.ts`: sets ₹1,099 to ₹2,499, tools ₹99 to ₹199)
- [ ] **Bundle prices:** ₹3,299, ₹2,149 and ₹2,249 save ₹747, ₹398 and ₹398, more than the plan's ₹450, ₹250 and ₹200 (`src/data/bundles.ts`). These will be editable from the admin once a backend exists
- [ ] **Promo codes:** VERAAH10 (10% from ₹999), VELVET250 (₹250 from ₹1,999), BRIDAL20 (20% off bundles, paused) (`src/data/discounts.ts`)
- [ ] **Newsletter promise:** "10% off your first set" (`src/components/sections/NewsletterBand.astro`)
- [ ] **Sizing kit credit:** "credited back on your first set" is left out until confirmed (`src/components/sections/SizingTeaser.astro`)
- [ ] **Gift cards:** amounts ₹500 to ₹10,000; no validity period or terms are stated yet (`src/lib/gift-card.ts`)
- [ ] **Atelier Keepsake lead time:** the made-to-order dispatch time isn't known (`src/data/products.ts`, marked `shortcut:`)

## 3. Shipping, returns and tax

All in `src/data/store-config.ts`. The shipping, returns, FAQ and checkout pages read from it, so one change updates them all.

- [ ] Free shipping from ₹1,499; standard ₹79 (3–5 business days); express ₹149 (1–2 business days)
- [ ] Cash on delivery fee ₹50
- [ ] Dispatch within 48 hours, from "our Mumbai atelier", by Delhivery / BlueDart
- [ ] Returns within 7 days with the wax seal intact; transit damage reported within 48 hours; refunds 5–7 business days after inspection
- [ ] **GST 18%, included in prices:** confirm the rate with the accountant
- [ ] Policies' "last updated" date: `2026-12-01` (`lastUpdated`)

## 4. Legal (needs a lawyer)

- [ ] **Privacy policy, terms of service, shipping and returns policies** are draft wording (`src/lib/policies.ts`)
- [ ] **Business identity:** the terms don't name the legal entity, registered address or GSTIN yet
- [ ] **Data protection (India's DPDP Act):** the privacy policy needs a named contact for complaints, and how long data is kept
- [ ] **Payment provider:** when one is chosen, its name goes into the privacy policy's sharing section

## 5. Brand and contact details

All in `src/data/store-config.ts`.

- [ ] Store name **Veraah Atelier**
- [ ] Support email **care@veraah.in**: make sure the inbox exists before launch
- [ ] Instagram **@veraahh**: confirm the real handle (search engines read it from the site's structured data)
- [ ] Domain **veraah.in** (`PUBLIC_SITE_URL`)

## 6. Words to review

Written in the Veraah voice as a starting point. Each needs the business's own check.

- [ ] **About page:** the founder note and values need your own words (`src/pages/about.astro`)
- [ ] **Product descriptions:** 10 products (`src/data/products.ts`)
- [ ] **FAQ:** 20 answers (`src/lib/faq.ts`)
- [ ] **Sizing guide:** nail widths in millimetres must be measured against the real tips (`src/lib/sizing.ts`)
- [ ] **Apply and remove guide:** 12 steps and their timings, plus the care cycle (`src/lib/guide.ts`)
- [ ] **Journal:** 3 posts (`src/content/journal/*.md`)
- [ ] **Lookbook:** 6 look titles and occasions (`src/data/lookbook.ts`)
- [ ] **Collections:** one line of copy each; 150–300 words would help search (`src/data/collections.ts`)

## 7. Demo content to remove or replace

- [ ] **Reviews:** the 6 seeded reviews are demo content (`src/data/reviews.ts`, `demo: true`). They disappear automatically when indexing is turned on (`PUBLIC_ALLOW_INDEXING=true`); real reviews replace them
- [ ] **Admin:** the demo orders, customers, custom requests and pending reviews (`src/data/admin.ts`) only show in the demo admin, which is hidden on the live site

## 8. On the day

- [ ] Set `PUBLIC_ALLOW_INDEXING=true` and `PUBLIC_SITE_URL` in the host's build settings
- [ ] Redirect `www.veraah.in` to `veraah.in` at the host
- [ ] Verify the site in Google Search Console and Bing Webmaster Tools, and submit `sitemap-index.xml`
- [ ] Choose an analytics tool, if any; its address must be added to the Content Security Policy (`csp` in `astro.config.mjs`)
