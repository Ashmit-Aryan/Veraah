# Placeholders: your final review before launch

Everything here looks real in the shop, but you have not confirmed it yet. Go through it once: approve or
replace each line, and tick it. Parts 1 to 8 must be done before you open.

Last updated on 2026-12-24: your answers are in, and I am building them.

**Where each thing came from** (checked against your design files on 2026-12-22):

- **[Claude]** I made it up. It has no source at all.
- **[Changed]** Your design said something else, and I changed it. Choose which one is true.
- **[Design]** It is in your design files, which are mock-ups. It is only true if you say so.

**How to fix it:** each box has a **Fix** line. "Send me" means: write it to me in chat, and I put it in the
shop.

- **Admin**: in the admin panel. It shows in the shop at once.
- **Before first start**: a file that only fills a new, empty database. Change it before the live backend
  starts for the first time. After that, editing the file does nothing.
- Any other file shows after the next build.

Never send me passwords or keys: type those into `backend/.env` yourself. This project is public on GitHub,
and so is this file once it is pushed.

## Your answers (2026-12-24)

You decided these. A tick means the shop already does it. Where a later part says something else, this list
is right.

**Products**

- [ ] The live shop opens with no nail sets, collections, bundles or journal posts: all of them were invented.
      You add your own in the admin
- [ ] The 4 tools (sizing kit, tabs, glue, cuticle pusher) start as hidden drafts until you set their prices
- [ ] Nail sets are made to order: no stock is counted. You hide a set, or mark it sold out. Tools are counted,
      and start at 0
- [ ] Sizes are XS, S, M, L and Custom, 10 nails each. There is no 24-nail full set
- [ ] Custom is on every nail set, at the same price. The shopper chooses a size 0 to 9 for each of the 10
      fingers
- [ ] In every box: 10 nails, an application kit (small nail glue, sticky tabs, cuticle pusher, alcohol pad), a
      surprise freebie and a handwritten thank-you card
- [ ] The box is closed with a sticker seal, and the nails are in a self-adhesive plastic pack. No wax seal

**Orders**

- [ ] Paid online only, no cash on delivery. The shop stays closed until online payment works
- [ ] Standard delivery only: ₹100, free from ₹1,499, by Delhivery / BlueDart
- [ ] Made in 3 to 5 business days, sent from Noida, then 3 to 5 business days on the way
- [ ] Cancelling: within 24 hours of ordering, for all the money
- [ ] No returns and no exchanges, so no "Custom fit guarantee" on Home
- [ ] Damaged: a replacement. Wrong item: you collect it and send the right one. If you can't replace it, or it
      never arrives: the money back or another set, as the customer chooses
- [ ] Proof: an opening video and photos, within 48 hours
- [ ] Money goes back in 7 to 10 business days, to the way they paid
- [ ] `VERAAH10`: 10% off a customer's first order only, from ₹599. No other codes
- [ ] Order numbers start at VRH-1001
- [ ] No words about GST in the shop or on the receipt for now
- [ ] The Sizing Kit's ₹199 is not given back

**Words and pictures**

- [ ] The name is "Veraah", without "Atelier". Instagram is `@veraahh`
- [ ] Hand-painted, gel, reusable and made in small batches are true
- [ ] How long nails stay on is not tested: no numbers until you test it
- [ ] The guide follows your instruction card
- [ ] About shows the quote from your design as your note
- [ ] You answer within 24 hours, Monday to Saturday
- [ ] The line about a film is removed
- [ ] The photo of a hand on Home stays. **Be careful:** it is made by AI and shows nails you don't sell, which
      can count as a misleading advert. A real photo is safer

**New in the admin**

- [ ] Upload photos from your phone or computer. Google Drive links keep working
- [ ] Journal: write posts with photos and products, save as draft, publish
- [ ] Lookbook: photo, title and set. The page is hidden until it has a photo
- [ ] Instagram on Home: up to 6 posts that you choose. Hidden until there is one
- [ ] Newsletter: write one and send it to everyone who signed up, with a link to stop getting them

**Still needed from you before opening:** the business name and address to show, a phone number, a named person
for complaints, and a lawyer to read the four policies.

## 1. Fix these first: they can cost you money or trouble

- [ ] **[Claude] Stock.** A new shop opens with **2,262 pieces** I invented: 12 of almost every variant, 6
      sizing kits, and 3 variants marked sold out. People could buy sets you don't have.
  - **Fix:** Send me your real counts, or tell me to start all 192 variants at 0 (`src/data/products.ts`,
    before first start). Then type what you have in Admin → Inventory and
    press **Save all changes** once
- [ ] **Check the size guide against your real nails.** It now follows the photo you gave me, which is
      another brand's chart. The tips you buy can be different, and your design had other numbers: 1 mm less
      for sizes 1 to 9, and 2, 5, 4, 5, 8 for a "Standard M" hand.
  - **Fix:** Measure your tips 0 to 9, and check which five are in your XS, S, M and L. If something is
    different, send me the numbers. I change `src/lib/sizing.ts`

  | Set | Thumb     | Index     | Middle    | Ring      | Little finger |
  | --- | --------- | --------- | --------- | --------- | ------------- |
  | XS  | 3 (15 mm) | 6 (12 mm) | 5 (13 mm) | 7 (11 mm) | 9 (9 mm)      |
  | S   | 2 (16 mm) | 5 (13 mm) | 4 (14 mm) | 6 (12 mm) | 9 (9 mm)      |
  | M   | 1 (17 mm) | 5 (13 mm) | 4 (14 mm) | 6 (12 mm) | 8 (10 mm)     |
  | L   | 0 (18 mm) | 4 (14 mm) | 3 (15 mm) | 5 (13 mm) | 7 (11 mm)     |

- [ ] **[Changed] How many nails are in a set?** The shop says 24 in every set. Your design says 24 (12 sizes
      per hand) only for the "24-Nail Full Set", and 10 for a custom size.
  - **Fix:** Tell me the number for XS to L, for the full set and for a custom size. I change
    `src/data/products.ts` (before first start) and `src/lib/faq.ts`
- [ ] **[Changed] What is in the box?** The thank-you page also promises "glue and tools", and the guide says
      every set includes the instruction card.
  - **Fix:** Open one box and send me the full list. I make every page say the same: `src/data/products.ts`
    (before first start), `src/components/islands/OrderConfirmation.tsx`,
    `src/pages/guide/apply-and-remove.astro` and `src/content/journal/inside-the-keepsake-box.md`

  | Shop             | Design                 |
  | ---------------- | ---------------------- |
  | 24 adhesive tabs | 24 adhesive jelly tabs |
  | Mini file        | Mini buffer            |
  | Cuticle stick    | Wooden cuticle pusher  |
  | 1 alcohol pad    | 2 alcohol pads         |
  | No glue          | 2 g brush-on glue      |

- [ ] **[Claude] "Custom" size of the Atelier Keepsake (₹2,499).** A shopper can buy it, but nowhere can they
      type their sizes.
  - **Fix:** For now, in Admin → Inventory search `VRH-AK` and set the 4 lines ending in CUSTOM to 0. The
    Custom order page already asks for sizes. Later I build a place to type them
- [ ] **[Design] Are these your real products?** The names of the 6 nail sets are from your design.
      **[Claude]** I made up the 4 tools as products, and most shapes, lengths, colours and finishes. A new
      shop opens with all 10 on sale.
  - **Fix:** Send me the list of what you really make, with shapes, lengths and colours. I change
    `src/data/products.ts` (before first start). Or do it yourself in Admin → Products: change or delete a
    product, its variants, and the colours and finishes. To only hide one: Draft, Save changes
- [ ] **[Design] "Was ₹1,399" on Rose Wax French.** An old price nobody ever paid can count as a misleading
      advert.
  - **Fix:** Tell me "remove it", unless you really sold it at ₹1,399. I change `src/data/products.ts` (before
    first start); the admin has no field for it
- [ ] **[Design] "Bestseller" and "Most loved" before any sale:** Velvet Oxblood, Swan Lake Pearl, Rose Wax
      French and Champagne Silk. "New" is on Velvet Oxblood, Lavender Mist and Atelier Keepsake.
  - **Fix:** Tell me which sets are really new, and I remove "Bestseller" until you have sales. I change
    `src/data/products.ts` (before first start) and the words "Most loved" in `src/pages/index.astro` and
    `src/pages/bestsellers.astro`
- [ ] **[Design] Two discount codes work from the first minute:** `VERAAH10` (10% off from ₹999) and
      `VELVET250` (₹250 off from ₹1,999). Anyone can use them again and again. `BRIDAL20` (20% off bundles) is
      paused.
  - **Fix:** Admin → Discounts, press Delete next to each code you don't want. Do it before you share the shop
- [ ] **[Design] "Custom fit guarantee" on Home.** Nothing backs it up: an opened set can't be exchanged.
  - **Fix:** Tell me what you promise when a size doesn't fit, or say "remove it". I change
    `src/components/sections/SizingTeaser.astro`
- [ ] **[Claude] The PIN code check asks no courier.** It says yes to every PIN code starting with 1 to 8,
      with cash on delivery everywhere.
  - **Fix:** Ask your courier for the list of PIN codes it serves, and which ones allow cash on delivery. Send
    it to me, and I change `src/lib/pricing.ts`
- [ ] **[Design] The photo of a hand on Home is made by AI.** The file says so itself (made in Canva). It
      shows nails that are not your product. It is also on About, in the Instagram grid, and on the card
      people see when they share a link.
  - **Fix:** Send me one real photo of your nails, at least 1200 px. I replace
    `src/assets/brand/editorial-wax-seal.png` and `public/og-default.jpg`

## 2. Prices

Write the real price in the last column.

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

- [ ] All prices are real, and what goes into each bundle is right. The design shows smaller bundle savings
      (₹450, ₹250 and ₹200); the shop works them out from the prices.
  - **Fix:** Admin → Products, choose one, change "Base price", Save changes. For bundles: Admin → Bundles,
    then Edit
- [ ] **[Changed] Sizing kit money back.** Your design gives the ₹199 back on the first full set. I left that
      out.
  - **Fix:** Say yes or no. If yes, I first have to build it, because the shop can't give that money back by
    itself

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

- [ ] All of these are real, and your courier can do them (collecting returns too).
  - **Fix:** Admin → Settings, change the number, Save settings. Ask your courier about the last three lines of the
    table
- [ ] **[Changed] A damaged parcel:** the shop promises to "replace it or refund you". Your design promises
      only a replacement.
  - **Fix:** Choose: replacement only, or replacement or refund. I change `src/lib/policies.ts` and
    `src/lib/faq.ts`
- [ ] **[Claude] Refunds for cash orders:** the site says money goes back "to the way you paid". For cash you
      arrange it by hand.
  - **Fix:** Decide how you pay cash buyers back, for example by UPI. I write it in `src/lib/faq.ts` and
    `src/lib/policies.ts`
- [ ] **[Design] GST 18%:** prices say "GST included", and nothing calculates with the 18%.
  - **Fix:** Ask your accountant two things: the right rate, and whether the receipt must be a GST invoice (it
    shows no GSTIN today). Send me the answers, and I change `src/lib/receipt.ts`

## 4. Pictures

Best: JPG or WebP, 1200 px or more, 4:5 for products.

- [ ] **[Claude]** 6 nail sets and 4 tools are drawings.
  - **Fix:** Put each photo in Google Drive and share it with "Anyone with the link". Paste its link in Admin →
    Products, "Photo". Google may refuse photos on a busy day, so for launch it is safer to send them to me:
    I put them in `public/images/products/`
- [ ] **[Claude]** 3 bundles and 3 collections too.
  - **Fix:** Collections: Admin → Collections, Edit, and paste a Google Drive link under "Photo". Bundles have
    no photo field yet: send me 3 photos, and I put them in `public/images/bundles/` (before first start)
- [ ] **[Claude]** Lookbook: 6 looks titled "Worn in the wild" show those drawings, worn by nobody.
  - **Fix:** Send me 6 photos of the sets being worn, or say "hide the lookbook". I change
    `src/data/lookbook.ts`
- [ ] **[Claude]** "From our atelier" on Home: 6 tiles that look like Instagram posts but aren't.
  - **Fix:** Send me 6 pictures from your real Instagram, or say "remove it". I change `src/data/instagram.ts`
- [ ] **[Claude]** Journal: the 3 covers are product drawings.
  - **Fix:** Send me 3 photos. I change the cover in each post in `src/content/journal/`
- [ ] **[Claude]** Video: "A short film of the steps above is on its way"
  - **Fix:** Send me a film, or say "remove it". I change `src/pages/guide/apply-and-remove.astro`
- [ ] **[Claude]** The drawn steps for sizing, applying, removing and care.
  - **Fix:** Look at them on the sizing, guide and care pages. If they are fine, just tick this. If not, send
    me your own for `public/illustrations/`
- [ ] **[Design] May you use the brand pictures?** The swan painting came from an AI tool (Gemini), and the
      terms page says all pictures belong to Veraah.
  - **Fix:** Check the terms of the tools that made them (Gemini and Canva), or replace them with your own
    photos in `src/assets/brand/`. Ask the lawyer about the sentence in the terms

## 5. Claims about your product: true or not?

I can't check any of these.

- [ ] **[Design]** "Hand-painted, reusable **gel** press-on nails", made "in small batches"
  - **Fix:** If a word isn't true, tell me the right one. I change it everywhere, starting with
    `src/components/sections/Hero.astro`, `src/pages/about.astro` and `src/data/store-config.ts`
- [ ] **[Design]** A wax seal closes every box. The return rule depends on it.
  - **Fix:** If you don't use a seal, untick "The wax seal must be unbroken" in Admin → Settings, and tell me.
    I remove it from the other pages
- [ ] **[Design]** Tabs hold 1 to 3 days, glue 7 to 14 days, and a set goes on in ten minutes.
  - **Fix:** Test it: wear one set with tabs and one with glue, and time how long it takes to put on. Send me
    the results. I change `src/lib/faq.ts`, `src/data/products.ts` (before first start) and
    `src/content/journal/`
- [ ] **[Changed]** Your design says "reusable up to 15 times" and "zero nail damage". I left the 15 out and
      wrote softer words, such as "take off without damage"
  - **Fix:** Tell me how many times you have really worn one set, and I write that number. Leave out "zero
    damage" unless you can prove it
- [ ] **[Claude]** Atelier Keepsake: gold leaf, tiny florals, a keepsake case. **How many days does it take to
      make?** The page only says "longer"
  - **Fix:** Send me the real number of days and what the set looks like. I change `src/data/products.ts`
    (before first start)
- [ ] **[Claude]** "Inspired by a swan painting **that hangs in the atelier**": the painting is an AI picture.
  - **Fix:** Admin → Collections, Edit "Swan Lake Pearl", and change its story. Tell me too, so a new
    database starts with the right words (`src/data/collections.ts`)
- [ ] **[Changed] My guide and your instruction card disagree**, and both are on the same page. The card's
      steps are also in your design.
  - **Fix:** Choose the card or my guide; the card is the safer choice if you already print it. I make these
    four say the same: `src/lib/guide.ts`, `src/lib/faq.ts`, `src/data/products.ts` (before first start) and
    `src/components/sections/ApplyStrip.astro`

  |                      | Your card and design                  | My guide                                   |
  | -------------------- | ------------------------------------- | ------------------------------------------ |
  | Before you start     | Push back cuticles                    | Not mentioned; try every nail on first     |
  | Soak                 | 10 to 15 minutes, with oil            | About 10 minutes, soap only                |
  | Lift with            | Cuticle pusher                        | Cuticle stick                              |
  | Clean your own nails | Alcohol pad                           | Cotton pad with oil                        |
  | Clean the press-ons  | File the back, then wipe with alcohol | Wash with mild soap, take the old glue off |
  | Keep hands dry for   | 2 hours                               | 1 hour                                     |

## 6. Your business and the law

A lawyer should read this part. These are questions, not legal advice.

- [x] `veraah.in` and `care@veraah.in` are yours (you said so on 2026-12-23).
- [ ] **[Design]** The name Veraah Atelier and `@veraahh` on Instagram. Are both right and yours? And who reads
      the `care@veraah.in` inbox every day?
  - **Fix:** Instagram: Admin → Settings. The name: tell me, and I change `src/data/store-config.ts`
- [ ] **Missing: who the seller is.** The site shows no legal business name, address, phone number or GSTIN.
  - **Fix:** Send me the legal name, address and phone number you want to show, and the GSTIN if you have one.
    I add them to the foot of the page, the Contact page and the terms
- [ ] **Missing: a grievance officer.** India's e-commerce rules ask for a named person who confirms a
      complaint within 48 hours and settles it within a month ([summary][ecom]).
  - **Fix:** Choose a person (it can be you) and send me the name, email and phone number to show. I add them
    to the Contact page and the policies
- [ ] **Missing: label details online.** Shops must show what is on the pack: maker and address, country of
      origin, quantity, full price and who to contact ([list][label]).
  - **Fix:** Send me what is printed on your pack. I add it to each product page. Ask the lawyer whether the
    list is complete
- [ ] **[Claude] The four policies** are my draft, longer than the short page in your design: shipping,
      returns, privacy, terms.
  - **Fix:** Give the four policy pages to a lawyer and send me the corrected text. I change
    `src/lib/policies.ts`
- [x] The privacy policy names Resend (sends your emails) and Google (stores photos you paste from Drive).
- [ ] **[Claude] Privacy** still needs who to complain to, how long you keep data, your payment provider's name,
      and Cloudflare (it forwards the emails you receive) and the company you rent the server from. The new data protection rules apply in full from about May 2027 ([summary][dpdp]).
  - **Fix:** Decide how long you keep orders and messages, and ask the lawyer. Send me the answers, and I
    change `src/lib/policies.ts`
- [ ] **[Claude]** "Last updated 23 December 2026" on the policies.
  - **Fix:** Nothing for you to do. I change the date in `src/data/store-config.ts` when the policies change
- [ ] **[Claude]** The security contact file says you read English and Hindi, and expires on 31 December 2027.
  - **Fix:** Tell me which languages you read. I change `public/.well-known/security.txt`. Ask me to renew it
    before that date

[ecom]: https://www.lkslaw.com/insights/news/e-commerce-consumer-protection-e-commerce-rules-2020-notified
[label]: https://ssrana.in/articles/compliances-for-website-e-commerce-website/
[dpdp]: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months

## 7. Words customers read

- [ ] **[Changed] The founder's note.** Your design has a quote: "I wanted unboxing a set of nails to feel
      like opening a handwritten love letter". I replaced it with "A note from the atelier" that nobody wrote.
  - **Fix:** Write 2 or 3 sentences about why you started, in your own words, or say "use the quote from the
    design" if it is really yours. I change `src/pages/about.astro`
- [ ] **[Claude]** The rest of About: the headline, most of the story and the three values.
  - **Fix:** Read the About page and send me what is wrong or missing. I change `src/pages/about.astro`
- [ ] **[Design]** Home: the big headline, "A love letter to your hands", and the three steps.
  - **Fix:** Read the Home page. If you like it, tick this. If not, send me your words for
    `src/components/sections/`
- [ ] **[Claude]** 10 product and 3 bundle descriptions.
  - **Fix:** Admin → Products, choose one, change "Short line" and "Description", Save changes. For bundles:
    Admin → Bundles, then Edit
- [ ] **[Claude]** 3 collection stories.
  - **Fix:** Admin → Collections, Edit, and change the text
- [ ] **[Claude]** FAQ: 20 answers. Your design had 4.
  - **Fix:** Read the FAQ page and send me every answer that is wrong. I change `src/lib/faq.ts`
- [ ] **[Claude]** The guide's 12 steps and the 4 care steps.
  - **Fix:** Follow the steps once with a real set and send me what doesn't work. I change `src/lib/guide.ts`
- [ ] **[Claude]** 3 Journal posts, **dated October and November 2026, before the shop existed**.
  - **Fix:** Read the three posts. Tell me to keep, change or remove each one. I put the opening day as the
    date in `src/content/journal/`
- [ ] **[Claude]** 6 lookbook titles.
  - **Fix:** Send me titles that fit your 6 photos (part 4). I change `src/data/lookbook.ts`
- [ ] **[Claude]** Every email to customers: order, shipped, cancelled, refund, custom quote, back in stock,
      new password.
  - **Fix:** Ask me to show you all the emails, and send me your changes. They are in `backend/src/orders.ts`,
    `backend/src/forms.ts`, `backend/src/catalogue.ts` and `backend/src/auth.ts`
- [ ] **[Claude]** What Google and shared links show: a title and a description on each page.
  - **Fix:** Products: Admin → Products, "Page title" and "Meta description". For Home
    (`src/data/store-config.ts`) and the other pages (`src/pages/`), send me your words
- [ ] **[Changed]** Reply time: your design promises an answer within 24 hours, Monday to Saturday. The shop
      only says "we will write back"
  - **Fix:** Tell me a time you can always keep. I change `src/pages/contact.astro` and
    `src/pages/custom-order.astro`
- [ ] **[Design]** The newsletter promises early access and care notes, but the shop only **collects**
      addresses.
  - **Fix:** Choose a newsletter service and copy the addresses from Admin → Messages into it. Or say "hide
    it", and I change `src/components/sections/NewsletterBand.astro`
- [ ] **[Claude]** "© 2026" at the foot of each page is typed in, so it is old in January.
  - **Fix:** Nothing for you to do. Tell me "fix it", and I make the year change by itself in
    `src/components/shell/Footer.astro`

## 8. Pretend or missing services

- [ ] **Online payment is pretend.** Only cash on delivery works.
  - **Fix:** Open an account with Razorpay, Cashfree or another; they check your business papers and bank
    account. Get its **test** keys and type them into `backend/.env`. Then tell me, and I build the
    connection. Keys alone are not enough
- [x] **Email works on your computer** (tested on 2026-12-23). The shop sends from `care@veraah.in` through
      Resend, and Cloudflare forwards what comes in. Resend's free plan sends 100 emails a day. An email that
      is told "try later" is tried again for up to 24 hours.
- [ ] **Email on the live server.** The setting on your computer doesn't go there by itself.
  - **Fix:** In Resend, make a new key with **Sending access** only, for `veraah.in`. Type it into the server's
    `backend/.env`: `SMTP_URL=smtps://resend:YOUR_KEY@smtp.resend.com:465`. Start the backend, check that an
    email arrives, then delete the old key "Onboarding"
- [ ] **Fake emails in your name are not blocked yet.** The DMARC record only watches for now (`p=none`).
  - **Fix:** A few weeks after opening, ask me to check that your own emails pass. Then we change it to
    `p=quarantine`, which sends fakes to spam
- [ ] **No admin login** on the live shop yet.
  - **Fix:** Type an email and a password of 12 characters or more into `backend/.env`, at `ADMIN_EMAIL` and
    `ADMIN_PASSWORD`. Then start the backend: it creates the login
- [ ] **No server.**
  - **Fix:** Rent a small Linux VPS. It must keep its files, so Vercel and Netlify can't run the backend. I
    help you set it up with the [steps](./backend/README.md#putting-it-online)
- [ ] **`veraah.in` shows a "Coming Soon" page,** not this shop, and `api.veraah.in` doesn't exist yet.
  - **Fix:** In Cloudflare → DNS, point `veraah.in` (the shop) and `api.veraah.in` (the backend) to the server.
    On an unrelated name nobody stays signed in. Leave the email records (MX and TXT) as they are
- [ ] **Behind Cloudflare, many shoppers can count as one visitor.** The backend limits tries per visitor (30
      orders in 15 minutes). With Cloudflare's proxy on, it sees Cloudflare's address instead of the
      shopper's, so real buyers could read "Too many tries".
  - **Fix:** In Cloudflare → DNS, set `api.veraah.in` to **DNS only** (the grey cloud)
- [ ] **No backups.**
  - **Fix:** Choose a place away from the server, such as cloud storage. Then `npm run task backup` in
    `backend/` must run every day and copy the file there; I can set that up. The file holds customers'
    details, so keep it private
- [ ] **Invented people.** `npm run task demo` adds made-up customers, orders and reviews, for trying things.
  - **Fix:** Never run that command on the live server. Start the live shop with a **new database**, not with
    a copy of the one on your computer

## 9. Rules I chose for you

They work. Tell me if you want one to be different.

1. Order numbers start at VRH-2049, so your first order looks like number 2,049. Decide before the first
   order.
2. One order holds up to 10 items. Cash orders take their stock at once, so phone the buyer before you pack
   one you don't trust.
3. A cancelled order goes back into stock if it hasn't left. After it is marked shipped, you count returns in
   yourself.
4. A paid order can't just be cancelled: "Issue refund" ends it and returns the money.
5. Customers can ask for a return only after you mark the order delivered, with the right order number and
   email.
6. An account shows only orders placed while signed in. Others use "Track order".
7. A bundle leaves the shop by itself when its parts cost no more than the bundle, and comes back when you
   lower its price.
8. "Low stock" means 5 or fewer.
9. There is one kind of admin, who can do everything.
10. The database is one SQLite file on one server.

## 10. Not built yet

Work for me, in the order I would do it:

1. Real online payment, once you have test keys.
2. A place for "Custom" buyers to type their sizes.
3. Gift card codes. Until then gift cards are hidden (they only show with `PAYMENTS=demo`). You also decide
   their amounts, how long they last and their terms.
4. Turning a custom order the customer accepted into an order they can pay. Today you arrange that by email.
5. More in the admin: uploading photos (today you paste a Google Drive link), a bundle's own photo, "was"
   prices, labels such as Bestseller, what is in the box, and adding tools.
6. A welcome code that works once, if you want to give new subscribers the 10% off from your design.
7. Confirming email addresses, and letting shoppers download or delete their account.

## 11. On the day

- [ ] Put the backend online first ([steps](./backend/README.md#putting-it-online))
- [ ] Set `PUBLIC_SITE_URL`, `PUBLIC_API_URL` and `PUBLIC_ALLOW_INDEXING=true`, then build the shop
- [ ] Send `www.veraah.in` to `veraah.in`
- [ ] Place one real order yourself, from paying to refund, and check that each email arrives and not in spam
- [ ] Add the site to Google Search Console and Bing Webmaster Tools, and submit `sitemap-index.xml`
- [ ] If you want visitor statistics, tell me which tool: its address must be allowed in `astro.config.mjs`
