# Placeholders: your final review before launch

Everything here looks real in the shop, but you have not confirmed it yet. Go through it once: approve or
replace each line, and tick it. Parts 1 to 8 must be done before you open.

**Where each thing came from** (checked against your design files on 2026-12-22):

- **[Claude]** I made it up. It has no source at all.
- **[Changed]** Your design said something else, and I changed it. Choose which one is true.
- **[Design]** It is in your design files, which are mock-ups. It is only true if you say so.

**How to change it:**

- **Admin**: in the admin panel. It shows in the shop at once.
- **Before first start**: a file that only fills a new, empty database. Change it before the live backend
  starts for the first time. After that, editing the file does nothing.
- Any other file shows after the next build.

You can also send me the real answers in chat, and I put them in. Never passwords or keys: type those into
`backend/.env` yourself. This project is public on GitHub, and so is this file once it is pushed.

## 1. Fix these first: they can cost you money or trouble

- [ ] **[Claude] Stock.** A new shop opens with **2,262 pieces** I invented: 12 of almost every variant, 6
      sizing kits, and 3 variants marked sold out. People could buy sets you don't have. (Admin → Inventory,
      192 variants. Easier: ask me to start them all at 0, then type in what you have)
- [ ] **[Changed] The size chart.** Except for size 0, every width in the shop is 1 mm wider than in your
      design. Measure your real tips. (`src/lib/sizing.ts`)

  | Size       | 0   | 1   | 2   | 3   | 4   | 5   | 6   | 7   | 8   | 9   |
  | ---------- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Shop, mm   | 18  | 17  | 16  | 15  | 14  | 13  | 12  | 11  | 10  | 9   |
  | Design, mm | 18  | 16  | 15  | 14  | 13  | 12  | 11  | 10  | 9   | 8   |

- [ ] **[Design] What are XS, S, M and L?** Shoppers measure in sizes 0 to 9 and then must choose XS to L, but
      nothing says how they match. Your design has one hint: a "Standard M" hand is 2, 5, 4, 5, 8, from thumb to
      little finger. I need the list for all four.
- [ ] **[Changed] How many nails are in a set?** The shop says 24 in every set. Your design says 24 (12 sizes per
      hand) only for the "24-Nail Full Set", and 10 for a custom size. (`src/data/products.ts` before first start;
      `src/lib/faq.ts`)
- [ ] **[Changed] What is in the box?** The thank-you page also promises "glue and tools", and the guide says every
      set includes the instruction card. (`src/data/products.ts` before first start;
      `src/components/islands/OrderConfirmation.tsx`, `src/content/journal/inside-the-keepsake-box.md`)

  | Shop             | Design                 |
  | ---------------- | ---------------------- |
  | 24 adhesive tabs | 24 adhesive jelly tabs |
  | Mini file        | Mini buffer            |
  | Cuticle stick    | Wooden cuticle pusher  |
  | 1 alcohol pad    | 2 alcohol pads         |
  | No glue          | 2 g brush-on glue      |

- [ ] **[Claude] "Custom" size of the Atelier Keepsake (₹2,499).** A shopper can buy it, but nowhere can they type
      their sizes. Until I build that, you must write to each buyer, or take "Custom" off sale.
- [ ] **[Design] Are these your real products?** The names of the 6 nail sets are from your design. **[Claude]** I
      made up the 4 tools as products, and most shapes, lengths, colours and finishes. A new shop opens with all 10
      on sale. (Admin → Products to take one off sale; `src/data/products.ts` before first start for the rest)
- [ ] **[Design] "Was ₹1,399" on Rose Wax French.** An old price nobody ever paid can count as a misleading advert.
      (`src/data/products.ts` before first start; the admin has no field for it)
- [ ] **[Design] "Bestseller" and "Most loved" before any sale:** Velvet Oxblood, Swan Lake Pearl, Rose Wax French
      and Champagne Silk. "New" is on Velvet Oxblood, Lavender Mist and Atelier Keepsake. (Same file)
- [ ] **[Design] Two discount codes work from the first minute:** `VERAAH10` (10% off from ₹999) and `VELVET250`
      (₹250 off from ₹1,999). Anyone can use them again and again. `BRIDAL20` (20% off bundles) is paused. (Admin →
      Discounts)
- [ ] **[Design] "Custom fit guarantee" on Home.** Nothing backs it up: an opened set can't be exchanged. Tell me
      what you promise, or I remove the words. (`src/components/sections/SizingTeaser.astro`)
- [ ] **[Claude] The PIN code check asks no courier.** It says yes to every PIN code starting with 1 to 8, with cash
      on delivery everywhere. Tell me where you don't deliver. (`src/lib/pricing.ts`)
- [ ] **[Design] The photo of a hand on Home is made by AI.** The file says so itself (made in Canva). It shows nails
      that are not your product. It is also on About, in the Instagram grid, and on the card people see when they
      share a link. (`src/assets/brand/editorial-wax-seal.png`, `public/og-default.jpg`)

## 2. Prices

Write the real price in the last column. (Admin → Products and Admin → Bundles)

| Product                 | In the shop now  | From   | Real price |
| ----------------------- | ---------------- | ------ | ---------- |
| Velvet Oxblood          | ₹1,299           | Design |            |
| Swan Lake Pearl         | ₹1,199           | Design |            |
| Rose Wax French         | ₹1,099           | Design |            |
| Champagne Silk          | ₹1,399           | Design |            |
| Lavender Mist           | ₹1,249           | Design |            |
| Atelier Keepsake        | ₹2,499           | Design |            |
| Sizing Kit              | ₹199             | Design |            |
| Adhesive Tabs (24-pack) | ₹149             | Claude |            |
| Brush-On Nail Glue      | ₹199             | Claude |            |
| Cuticle Pusher          | ₹99              | Claude |            |
| The Bridal Trio         | ₹3,299, save 747 | Design |            |
| Evening Duo             | ₹2,149, save 398 | Design |            |
| Soft Atelier Duo        | ₹2,249, save 398 | Design |            |

- [ ] All prices are real, and what goes into each bundle is right. The design shows smaller bundle savings (₹450,
      ₹250 and ₹200); the shop works them out from the prices
- [ ] **[Changed] Sizing kit money back.** Your design gives the ₹199 back on the first full set. I left that out. Do
      you want it?

## 3. Delivery, returns and tax

(Admin → Settings. The policy, FAQ and checkout pages follow by themselves.)

| Setting                    | In the shop now                       | From   | Real answer |
| -------------------------- | ------------------------------------- | ------ | ----------- |
| Free delivery from         | ₹1,499                                | Design |             |
| Standard delivery          | ₹79, 3 to 5 business days             | Design |             |
| Express delivery           | ₹149, 1 to 2 business days            | Claude |             |
| Cash on delivery fee       | ₹50                                   | Design |             |
| Sent within                | 48 hours                              | Design |             |
| Sent from                  | "our Mumbai atelier"                  | Design |             |
| Courier                    | Delhivery / BlueDart                  | Design |             |
| Return window              | 7 days, unopened, wax seal unbroken   | Design |             |
| Report damage within       | 48 hours, with a photo                | Design |             |
| We collect a return within | 48 hours                              | Design |             |
| Refund arrives             | 5 to 7 business days after inspection | Claude |             |

- [ ] All of these are real, and your courier can do them (collecting returns too)
- [ ] **[Changed] A damaged parcel:** the shop promises to "replace it or refund you". Your design promises only a
      replacement (`src/lib/policies.ts`)
- [ ] **[Claude] Refunds for cash orders:** the site says money goes back "to the way you paid". For cash you arrange
      it by hand. Decide how, for example by UPI (`src/lib/faq.ts`, `src/lib/policies.ts`)
- [ ] **[Design] GST 18%:** prices say "GST included", and nothing calculates with the 18%. Ask your accountant for
      the rate, and whether the receipt must be a GST invoice: it shows no GSTIN today (`src/lib/receipt.ts`)

## 4. Pictures

Best: JPG or WebP, 1200 px or more, 4:5 for products.

- [ ] **[Claude]** 6 nail sets and 4 tools are drawings (`public/images/products/`; then type the file name in Admin →
      Products)
- [ ] **[Claude]** 3 bundles and 3 collections too (`public/images/bundles/`, `public/images/collections/`; before
      first start)
- [ ] **[Claude]** Lookbook: 6 looks titled "Worn in the wild" show those drawings, worn by nobody
      (`src/data/lookbook.ts`)
- [ ] **[Claude]** "From our atelier" on Home: 6 tiles that look like Instagram posts but aren't
      (`src/data/instagram.ts`)
- [ ] **[Claude]** Journal: the 3 covers are product drawings (`src/content/journal/`)
- [ ] **[Claude]** Video: "A short film of the steps above is on its way". Send a film, or I remove the line
      (`src/pages/guide/apply-and-remove.astro`)
- [ ] **[Claude]** The drawn steps for sizing, applying, removing and care: keep or replace (`public/illustrations/`)
- [ ] **[Design] May you use the brand pictures?** The swan painting came from an AI tool (Gemini), and the terms page
      says all pictures belong to Veraah (`src/assets/brand/`)

## 5. Claims about your product: true or not?

I can't check any of these.

- [ ] **[Design]** "Hand-painted, reusable **gel** press-on nails", made "in small batches"
- [ ] **[Design]** A wax seal closes every box. The return rule depends on it
- [ ] **[Design]** Tabs hold 1 to 3 days, glue 7 to 14 days, and a set goes on in ten minutes
- [ ] **[Changed]** Your design says "reusable up to 15 times" and "zero nail damage". I left the 15 out and wrote
      softer words, such as "take off without damage". Can you prove either?
- [ ] **[Claude]** Atelier Keepsake: gold leaf, tiny florals, a keepsake case. **How many days does it take to make?**
      The page only says "longer" (`src/data/products.ts` before first start)
- [ ] **[Claude]** "Inspired by a swan painting **that hangs in the atelier**": the painting is an AI picture
      (`src/data/collections.ts` before first start)
- [ ] **[Changed] My guide and your instruction card disagree**, and both are on the same page. Choose one. The card's
      steps are also in your design

  |                      | Your card and design                  | My guide                                   |
  | -------------------- | ------------------------------------- | ------------------------------------------ |
  | Before you start     | Push back cuticles                    | Not mentioned; try every nail on first     |
  | Soak                 | 10 to 15 minutes, with oil            | About 10 minutes, soap only                |
  | Lift with            | Cuticle pusher                        | Cuticle stick                              |
  | Clean your own nails | Alcohol pad                           | Cotton pad with oil                        |
  | Clean the press-ons  | File the back, then wipe with alcohol | Wash with mild soap, take the old glue off |
  | Keep hands dry for   | 2 hours                               | 1 hour                                     |

  The words are in `src/lib/guide.ts`, `src/lib/faq.ts`, `src/data/products.ts` and
  `src/components/sections/ApplyStrip.astro`.

## 6. Your business and the law

A lawyer should read this part. These are questions, not legal advice.

- [ ] **[Design]** Veraah Atelier, `@veraahh`, `care@veraah.in` and `veraah.in`. Do you own the domain, and does
      someone read that inbox? (name: `src/data/store-config.ts`; contact: Admin → Settings)
- [ ] **Missing: who the seller is.** The site shows no legal business name, address, phone number or GSTIN
- [ ] **Missing: a grievance officer.** India's e-commerce rules ask for a named person who confirms a complaint within
      48 hours and settles it within a month ([summary][ecom])
- [ ] **Missing: label details online.** Shops must show what is on the pack: maker and address, country of origin,
      quantity, full price and who to contact ([list][label])
- [ ] **[Claude] The four policies** are my draft, longer than the short page in your design: shipping, returns,
      privacy, terms (`src/lib/policies.ts`)
- [ ] **[Claude] Privacy** still needs who to complain to, how long you keep data, and your payment provider's name. The
      new data protection rules apply in full from about May 2027 ([summary][dpdp])
- [ ] **[Claude]** "Last updated 22 December 2026" on the policies: change it with the text
      (`src/data/store-config.ts`)
- [ ] **[Claude]** The security contact file says you read English and Hindi, and expires on 31 December 2027
      (`public/.well-known/security.txt`)

[ecom]: https://www.lkslaw.com/insights/news/e-commerce-consumer-protection-e-commerce-rules-2020-notified
[label]: https://ssrana.in/articles/compliances-for-website-e-commerce-website/
[dpdp]: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months

## 7. Words customers read

- [ ] **[Changed] The founder's note.** Your design has a quote: "I wanted unboxing a set of nails to feel like opening a
      handwritten love letter". I replaced it with "A note from the atelier" that nobody wrote. Give me your own words
      (`src/pages/about.astro`)
- [ ] **[Claude]** The rest of About: the headline, most of the story and the three values
- [ ] **[Design]** Home: the big headline, "A love letter to your hands", and the three steps
      (`src/components/sections/`)
- [ ] **[Claude]** 10 product and 3 bundle descriptions (Admin)
- [ ] **[Claude]** 3 collection stories (`src/data/collections.ts` before first start)
- [ ] **[Claude]** FAQ: 20 answers. Your design had 4 (`src/lib/faq.ts`)
- [ ] **[Claude]** The guide's 12 steps and the 4 care steps (`src/lib/guide.ts`)
- [ ] **[Claude]** 3 Journal posts, **dated October and November 2026, before the shop existed**
      (`src/content/journal/`)
- [ ] **[Claude]** 6 lookbook titles (`src/data/lookbook.ts`)
- [ ] **[Claude]** Every email to customers: order, shipped, cancelled, refund, custom quote, back in stock, new password
      (`backend/src/orders.ts`, `backend/src/forms.ts`, `backend/src/catalogue.ts`, `backend/src/auth.ts`)
- [ ] **[Claude]** What Google and shared links show: a title and a description on each page (products: Admin; Home:
      `src/data/store-config.ts`; others: `src/pages/`)
- [ ] **[Changed]** Reply time: your design promises an answer within 24 hours, Monday to Saturday. The shop only says
      "we will write back". Which one? (`src/pages/contact.astro`, `src/pages/custom-order.astro`)
- [ ] **[Design]** The newsletter promises early access and care notes, but the shop only **collects** addresses. You
      need a way to send them (`src/components/sections/NewsletterBand.astro`)
- [ ] **[Claude]** "© 2026" at the foot of each page is typed in, so it is old in January
      (`src/components/shell/Footer.astro`)

## 8. Pretend or missing services

- [ ] **Online payment is pretend.** Only cash on delivery works. Open an account with Razorpay, Cashfree or another,
      and get its **test** keys. I then build the connection; keys alone are not enough
- [ ] **No email is sent:** no order confirmations, no password resets. You need a mailbox for `care@veraah.in`, and its
      SMTP address, user name and password go in `SMTP_URL` and `EMAIL_FROM`
- [ ] **No admin login** on the live shop yet. Choose an email and a password of 12 characters or more (`ADMIN_EMAIL`,
      `ADMIN_PASSWORD`)
- [ ] **No server.** It must keep its files, such as a small Linux VPS. Vercel and Netlify can't run the backend
- [ ] **No domain connected.** Shop on `veraah.in`, backend on `api.veraah.in`. On an unrelated name nobody stays signed
      in
- [ ] **No backups.** Choose a place away from that server: the database holds every order
- [ ] **Invented people.** `npm run task demo` adds made-up customers, orders and reviews, for trying things. Start the
      live shop with a **new database**, never with a copy of the one on your computer

## 9. Rules I chose for you

They work. Tell me if you want one to be different.

1. Order numbers start at VRH-2049, so your first order looks like number 2,049. Decide before the first order.
2. One order holds up to 10 items. Cash orders take their stock at once, so phone the buyer before you pack one you
   don't trust.
3. A cancelled order goes back into stock if it hasn't left. After it is marked shipped, you count returns in yourself.
4. A paid order can't just be cancelled: "Issue refund" ends it and returns the money.
5. Customers can ask for a return only after you mark the order delivered, with the right order number and email.
6. An account shows only orders placed while signed in. Others use "Track order".
7. A bundle leaves the shop by itself when its parts cost no more than the bundle, and comes back when you lower its
   price.
8. "Low stock" means 5 or fewer.
9. There is one kind of admin, who can do everything.
10. The database is one SQLite file on one server.

## 10. Not built yet

Work for me, in the order I would do it:

1. Real online payment, once you have test keys.
2. A place for "Custom" buyers to type their sizes.
3. Gift card codes. Until then gift cards are hidden (they only show with `PAYMENTS=demo`). You also decide their
   amounts, how long they last and their terms.
4. More in the admin: uploading photos, "was" prices, labels such as Bestseller, what is in the box, adding tools,
   changing a set's shapes and sizes after it is made, editing collections, and deleting things.
5. A welcome code that works once, if you want to give new subscribers the 10% off from your design.
6. Confirming email addresses, and letting shoppers download or delete their account.

## 11. On the day

- [ ] Put the backend online first ([steps](./backend/README.md#putting-it-online))
- [ ] Set `PUBLIC_SITE_URL`, `PUBLIC_API_URL` and `PUBLIC_ALLOW_INDEXING=true`, then build the shop
- [ ] Send `www.veraah.in` to `veraah.in`
- [ ] Place one real order yourself, from paying to refund
- [ ] Add the site to Google Search Console and Bing Webmaster Tools, and submit `sitemap-index.xml`
- [ ] If you want visitor statistics, tell me which tool: its address must be allowed in `astro.config.mjs`
