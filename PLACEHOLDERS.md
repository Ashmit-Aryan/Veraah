# Placeholders: your final review before launch

Everything in this file is a stand-in. It looks real in the shop, but nobody at Veraah has confirmed it.
Most names, prices and numbers were copied from the design mock-ups. The wording they lacked was written by
me, Claude. Go through it once, replace or approve each line, and tick it. **When every box in parts 1 to 8 is ticked,
the shop is yours and not a mock-up.**

Written 2026-12-22. Never put passwords or keys in this file: this project is public on GitHub.

**How to change something:**

- **Admin**: change it in the admin panel. It shows in the shop at once.
- **Before first start**: a file that only fills a new, empty database. Change it before the live backend
  starts for the first time. After that, editing the file does nothing.
- **File**: a file in the code. It shows after the next build.

You can also send me the real answers in chat, and I put them in. Never passwords or keys: type those into
`backend/.env` yourself.

## 1. Fix these first: they can cost you money or trouble

- [ ] **Are these your real products?** The shop sells 6 nail sets and 4 tools from the mock-ups, in made-up
      shapes, lengths, colours and finishes. A new shop opens with **all 10 on sale**. Remove what you don't
      make. (Admin → Products to take one off sale; `src/data/products.ts` before first start for the rest)
- [ ] **Stock counts are invented.** A new shop opens with **2,262 pieces** in stock: 12 of almost every
      variant, 6 sizing kits, and 3 variants marked sold out. People could buy sets you don't have. (Admin →
      Inventory, 192 variants. Easier: ask me to start them all at 0, then type in what you have)
- [ ] **Which nails are in XS, S, M and L?** The sizing guide measures in sizes 0 to 9, but the shop sells XS
      to L, and nothing says how they match. A shopper can't choose. I need the list: which size
      each finger gets in every set. Then I add it to the guide and the product page.
- [ ] **The photo of a hand on Home is made by AI.** The file says so itself (made in Canva). It shows nails
      that are not your product. It is also on About, in the Instagram grid and on the card people see when
      they share a link. (`src/assets/brand/editorial-wax-seal.png`, `public/og-default.jpg`)
- [ ] **"Was ₹1,399" on Rose Wax French is made up.** Showing an old price nobody ever paid can count as a
      misleading advert. (`src/data/products.ts` before first start; the admin has no field for it)
- [ ] **"Bestseller" and "Most loved" before any sale.** Velvet Oxblood, Swan Lake Pearl, Rose Wax French and
      Champagne Silk carry it. "New" is on Velvet Oxblood, Lavender Mist and Atelier Keepsake.
      (`src/data/products.ts` before first start; the admin has no field for it)
- [ ] **Two discount codes work from the first minute:** `VERAAH10` (10% off from ₹999) and `VELVET250` (₹250
      off from ₹1,999). `BRIDAL20` (20% off bundles) is paused. Anyone can use them as often as they like.
      (Admin → Discounts)
- [ ] **"Custom fit guarantee" on Home.** There is no such guarantee: an opened set can't be exchanged. Tell me
      what you promise, or I remove the words. (`src/components/sections/SizingTeaser.astro`)
- [ ] **The PIN code check asks no courier.** It says yes to every PIN code starting with 1 to 8, with cash on
      delivery everywhere. Tell me where you don't deliver. (`src/lib/pricing.ts`)

## 2. Prices

Write the real price in the last column. (Admin → Products and Admin → Bundles)

| Product                 | In the shop now  | Real price |
| ----------------------- | ---------------- | ---------- |
| Velvet Oxblood          | ₹1,299           |            |
| Swan Lake Pearl         | ₹1,199           |            |
| Rose Wax French         | ₹1,099           |            |
| Champagne Silk          | ₹1,399           |            |
| Lavender Mist           | ₹1,249           |            |
| Atelier Keepsake        | ₹2,499           |            |
| Sizing Kit              | ₹199             |            |
| Adhesive Tabs (24-pack) | ₹149             |            |
| Brush-On Nail Glue      | ₹199             |            |
| Cuticle Pusher          | ₹99              |            |
| The Bridal Trio         | ₹3,299, save 747 |            |
| Evening Duo             | ₹2,149, save 398 |            |
| Soft Atelier Duo        | ₹2,249, save 398 |            |

- [ ] All prices are real, and what goes into each bundle is right

## 3. Delivery, returns and tax

(Admin → Settings. The policy, FAQ and checkout pages follow by themselves.)

| Setting                    | In the shop now                       | Real answer |
| -------------------------- | ------------------------------------- | ----------- |
| Free delivery from         | ₹1,499                                |             |
| Standard delivery          | ₹79, 3 to 5 business days             |             |
| Express delivery           | ₹149, 1 to 2 business days            |             |
| Cash on delivery fee       | ₹50                                   |             |
| Sent within                | 48 hours                              |             |
| Sent from                  | "our Mumbai atelier"                  |             |
| Courier                    | Delhivery / BlueDart                  |             |
| Return window              | 7 days, unopened, wax seal unbroken   |             |
| Report damage within       | 48 hours, with a photo                |             |
| We collect a return within | 48 hours                              |             |
| Refund arrives             | 5 to 7 business days after inspection |             |

- [ ] All of these are real, and your courier can do them (collecting returns too)
- [ ] **Refunds for cash orders:** the site says money goes back "to the way you paid". For cash you arrange it
      by hand. Decide how, for example by UPI. (`src/lib/faq.ts`, `src/lib/policies.ts`)
- [ ] **GST:** prices say "GST included". The 18% in the code is a guess that nothing calculates with. Ask your
      accountant for the rate, and whether the receipt must be a GST invoice: it shows no GSTIN today.
      (`src/lib/receipt.ts`)

## 4. Pictures

Every product picture is a drawing I generated. Best: JPG or WebP, 1200 px or more, 4:5 for products.

- [ ] 6 nail sets and 4 tools (`public/images/products/`; then type the file name in Admin → Products)
- [ ] 3 bundles and 3 collections (`public/images/bundles/`, `public/images/collections/`; before first start)
- [ ] Lookbook: 6 looks titled "Worn in the wild" show the same drawings, worn by nobody (`src/data/lookbook.ts`)
- [ ] "From our atelier" on Home: 6 tiles that look like Instagram posts but aren't (`src/data/instagram.ts`)
- [ ] Journal: the 3 covers are product drawings (`src/content/journal/`)
- [ ] Video: "A short film of the steps above is on its way" (`src/pages/guide/apply-and-remove.astro`). Send a
      film, or I remove the line
- [ ] Drawn step pictures for sizing, applying, removing and care: keep or replace (`public/illustrations/`)
- [ ] **May you use the brand pictures?** The swan painting came from an AI tool (Gemini), and the terms page says
      all pictures belong to Veraah (`src/assets/brand/`)

## 5. Claims about your product: true or not?

I can't check any of these. Tick what is true and tell me what isn't.

- [ ] "Hand-painted, reusable **gel** press-on nails", "finished by hand in small batches" (Home, About, footer)
- [ ] **In the box:** 24 nails, 24 adhesive tabs, mini file, cuticle stick, alcohol pad, keepsake box. Two other
      pages disagree: the thank-you page promises **glue and tools** too, and the guide says every set includes
      the **instruction card**. What is really in the box?
- [ ] A wax seal closes every box (the return rule depends on it)
- [ ] Tabs hold 1 to 3 days, glue 7 to 14 days, and a set goes on in ten minutes
- [ ] "Damage-free wear" (Adhesive Tabs) and "take off without damage" (About)
- [ ] Atelier Keepsake: gold leaf, painted florals, a keepsake case, sized to the customer. **How many days does it
      take to make?** The page only says "longer" (`src/data/products.ts` before first start)
- [ ] Sizing chart: size 0 is 18 mm, down to size 9 at 9 mm. Measure your real tips (`src/lib/sizing.ts`)
- [ ] Sizing kit: ten clear tips, sizes 0 to 9, reusable
- [ ] **Your printed card and my guide disagree.** Both are on the same page, so one must change
      (`src/lib/guide.ts`):

  |                      | Your card                             | My guide                                   |
  | -------------------- | ------------------------------------- | ------------------------------------------ |
  | Before you start     | Push back cuticles                    | Not mentioned; dry-fit the nails instead   |
  | Soak                 | 10 to 15 minutes, with oil            | About 10 minutes, soap only                |
  | Lift with            | Cuticle pusher                        | Cuticle stick (the one in the box)         |
  | Clean your own nails | Alcohol pad                           | Cotton pad with oil                        |
  | Clean the press-ons  | File the back, then wipe with alcohol | Wash with mild soap, take the old glue off |

- [ ] "Collection 02 is inspired by a swan painting **that hangs in the atelier**": the painting is an AI picture
      (`src/data/collections.ts` before first start)

## 6. Your business and the law

A lawyer should read this part. This is a list of questions, not legal advice.

- [ ] **Name, handle and address:** Veraah Atelier, `@veraahh`, `care@veraah.in`, `veraah.in`. Do you own the
      domain, and does someone read that inbox? (name: `src/data/store-config.ts`; contact: Admin → Settings)
- [ ] **Missing: who the seller is.** The site shows no legal business name, address, phone number or GSTIN
- [ ] **Missing: a grievance officer.** India's e-commerce rules ask for a named person with contact details, who
      confirms a complaint within 48 hours and settles it within a month ([summary][ecom])
- [ ] **Missing: label details online.** Shops must show what is on the pack, such as the maker, the price and the
      country of origin ([summary][label])
- [ ] **The four policies are my draft**, not a lawyer's: shipping, returns, privacy, terms (`src/lib/policies.ts`)
- [ ] **Privacy:** add who to complain to, how long you keep data, and your payment provider's name. The new data
      protection rules apply in full from about May 2027 ([summary][dpdp])
- [ ] "Last updated 22 December 2026" on the policies: change it with the text (`src/data/store-config.ts`)
- [ ] Security contact file: it expires on 31 December 2027, and says you read English and Hindi
      (`public/.well-known/security.txt`)

[ecom]: https://www.lkslaw.com/insights/news/e-commerce-consumer-protection-e-commerce-rules-2020-notified
[label]: https://ssrana.in/articles/compliances-for-website-e-commerce-website/
[dpdp]: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months

## 7. Words I wrote in your name

Read each one as a customer would.

- [ ] **About page:** the story, the three values and "A note from the atelier" are invented. They need your own words
      (`src/pages/about.astro`)
- [ ] 10 product descriptions and 3 bundle descriptions (Admin)
- [ ] 3 collection stories (`src/data/collections.ts` before first start)
- [ ] 20 FAQ answers (`src/lib/faq.ts`)
- [ ] 12 guide steps and 4 care steps (`src/lib/guide.ts`)
- [ ] 3 Journal posts, **dated October and November 2026, before the shop existed** (`src/content/journal/`)
- [ ] 6 lookbook titles (`src/data/lookbook.ts`)
- [ ] Custom orders: "we write back by email and quote a price". Will someone do that? (`src/pages/custom-order.astro`)
- [ ] Newsletter: it promises early access and care notes, but the shop only **collects** addresses. You need a
      way to send them (`src/components/sections/NewsletterBand.astro`)
- [ ] Footer: "© 2026" is typed in and will be old in January (`src/components/shell/Footer.astro`)

## 8. Pretend or missing services

Keys and passwords go only in `backend/.env`, which never reaches GitHub.

- [ ] **Online payment is pretend.** Only cash on delivery works. Open an account with Razorpay, Cashfree or
      another, and get its **test** keys. I then build the connection; keys alone are not enough
- [ ] **No email is sent**: no order confirmations, no password resets. You need a mailbox for `care@veraah.in`,
      and its SMTP address, user name and password go in `SMTP_URL` and `EMAIL_FROM`
- [ ] **No admin login yet** on the live shop: choose an email and a password of 12 characters or more
      (`ADMIN_EMAIL`, `ADMIN_PASSWORD`)
- [ ] **No server.** It must keep its files, such as a small Linux VPS. Vercel and Netlify can't run the backend
- [ ] **No domain connected.** Shop on `veraah.in`, backend on `api.veraah.in`. On an unrelated name nobody stays
      signed in
- [ ] **No backups.** Choose a place away from that server: the database holds every order
- [ ] **Invented people.** `npm run task demo` adds made-up customers, orders and reviews, for trying things. Start
      the live shop with a **new database**, never with a copy of the one on your computer

## 9. Rules I chose for you

They work. Tell me if you want one to be different.

1. Order numbers start at VRH-2049, so your first order looks like number 2,049. Decide before the first order.
2. One order holds up to 10 items. Cash orders take their stock at once, so phone the buyer before you pack one you
   don't trust.
3. A cancelled order goes back into stock if it hasn't left. After it is marked shipped, you count returns in
   yourself.
4. A paid order can't just be cancelled: "Issue refund" ends it and returns the money.
5. Customers can ask for a return only after you mark the order delivered, with the right order number and email.
6. An account shows only orders placed while signed in. Others use "Track order".
7. A bundle leaves the shop by itself when its parts cost no more than the bundle.
8. "Low stock" means 5 or fewer.
9. There is one kind of admin, who can do everything.
10. The database is one SQLite file on one server.

## 10. Not built yet

Work for me, in the order I would do it:

1. Real online payment, once you have test keys.
2. Gift card codes. Until then gift cards are hidden (they only show with `PAYMENTS=demo`).
3. More in the admin: uploading photos, "was" prices, labels such as Bestseller, what is in the box, adding tools,
   editing collections, and deleting things.
4. A welcome code that works once, if you want to offer 10% off to new subscribers.
5. Confirming email addresses, and letting shoppers download or delete their account.

## 11. On the day

- [ ] Put the backend online first ([steps](./backend/README.md#putting-it-online))
- [ ] Set `PUBLIC_SITE_URL`, `PUBLIC_API_URL` and `PUBLIC_ALLOW_INDEXING=true`, then build the shop
- [ ] Send `www.veraah.in` to `veraah.in`
- [ ] Place one real order yourself, from paying to refund
- [ ] Add the site to Google Search Console and Bing Webmaster Tools, and submit `sitemap-index.xml`
- [ ] If you want visitor statistics, tell me which tool: its address must be allowed in `astro.config.mjs`
