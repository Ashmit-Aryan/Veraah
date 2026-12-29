# Placeholders: your final review before launch

Everything here looks real in the shop, but you have not confirmed it yet. Go through it once: approve or
replace each line, and tick it. Parts 1 to 8 must be done before you open.

Last updated on 2026-12-25: your answers are in, and the shop does all of them. What they settled is gone from
the parts below. Part 0 is where to begin.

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

- [x] The live shop opens with no nail sets, collections or bundles: all of them were invented. You add your
      own in the admin. The invented journal posts, lookbook and Instagram photos
      are gone too
- [x] Of the 4 tools only the sizing kit stays, as a hidden draft until you publish it. You add your own with
      Admin → Products → New tool
- [x] Nail sets are made to order: no stock is counted. You hide a set, or mark it sold out. Tools are counted,
      and start at 0
- [x] Sizes are XS, S, M, L and Custom, 10 nails each. There is no 24-nail full set
- [x] Custom is on every nail set, at the same price. The shopper chooses a size 0 to 9 for each of the 10
      fingers
- [x] In every box: 10 nails, an application kit (small nail glue, sticky tabs, cuticle pusher, alcohol pad), a
      surprise freebie and a handwritten thank-you card
- [x] The box is closed with a sticker seal, and the nails are in a self-adhesive plastic pack. No wax seal

**Orders**

- [x] Paid online only, no cash on delivery. The shop stays closed until online payment works
- [x] Standard delivery only: ₹100, free from ₹1,499, by Delhivery
- [x] Made in 3 to 5 business days, sent from Noida, then 3 to 5 business days on the way
- [x] Cancelling: within 24 hours of ordering, for all the money
- [x] No returns and no exchanges, so no "Custom fit guarantee" on Home
- [x] Damaged: a replacement. Wrong item: you collect it and send the right one. If you can't replace it, or it
      never arrives: the money back or another set, as the customer chooses
- [x] Proof: an opening video and photos, within 48 hours
- [x] Money goes back in 7 to 10 business days, to the source account (the one they paid from)
- [x] `VERAAH10`: 10% off a customer's first order only, from ₹599. No other codes
- [x] Order numbers start at VRH-1001
- [x] No words about GST in the shop or on the bill for now
- [x] The Sizing Kit's ₹199 is not given back

**Words and pictures**

- [x] The name is "Veraah", without "Atelier". Instagram is `@veraahh`
- [x] Hand-painted, gel, reusable and made in small batches are true
- [x] How long nails stay on is not tested: no numbers until you test it
- [x] The guide follows your instruction card
- [x] About shows the quote from your design as your note
- [x] You answer within 24 hours, Monday to Saturday
- [x] The line about a film is removed
- [x] The photo of a hand on Home stays. **Be careful:** it is made by AI and shows nails you don't sell, which
      can count as a misleading advert. A real photo is safer

**Your business**

- [x] You are the seller, as a sole owner. You read `care@veraah.in` every day, and you are the person for
      complaints
- [x] You answer in English and Hindi
- [ ] The shop shows your address and a new business number. You type both in Admin → Settings, see part 6
- [x] Orders always stay complete, with name and address: they are your sales records. Messages are deleted after 1
      year, by the shop itself. A custom order that was never paid for goes after 1 year too, with its photos
- [ ] The nail tips are bought in, and painted in India. I need the country they are made in, see part 6
- [x] You read the policies, Home, About, FAQ, guides and emails, and they are fine
- [ ] Whether a lawyer reads the policies too: your choice
- [x] Payment by hand: customers pay your UPI ID, and you confirm each payment. The server comes later

**New in the admin**

- [x] Upload photos from your phone or computer. Google Drive links keep working
- [x] Journal: write posts with photos and products, save as draft, publish
- [x] Lookbook: photo, title and set. The page is hidden until it has a photo
- [x] Instagram on Home: up to 6 posts that you choose. Hidden until there is one
- [x] Custom orders, all on the website. The customer sends an idea with photos and gets a private page. You write
      to each other there, and you accept with a price or decline, in Admin → Custom orders. They pay on that page
      and get a normal order with a bill. Start making it when it says "Paid". The parcel goes
      like any other, and the customer gets the tracking number once it has left
- [x] Newsletter: write one and send it to everyone who signed up, with a link to stop getting them

**Still needed from you before opening:** the business name and address to show, and a phone number.

## 0. Begin here: the shop on your computer

It is empty and waits for you. An update never changes what is already saved, so it still has old settings.

- [ ] **Bring the project folder up to date** before you start the shop. The database is already in the new
      format, and the old version can't open it.
  - **Fix:** In the project folder: `git pull --ff-only`, then `./start.sh`
- [ ] **Old settings, no `VERAAH10` and no tools.** Delivery is ₹79 instead of ₹100, sent from Mumbai instead of
      Noida, and refunds say 5 to 7 days instead of 7 to 10. The discount code and the sizing kit are missing.
  - **Fix:** The easy way, as nothing else is saved yet: stop the shop, rename `backend/data/veraah.db` to
    `veraah-old.db`, and start again. A new database has all of it right, and makes your admin login from
    `backend/.env`. If you have added sets by then, don't do this: change the settings in Admin → Settings
    (also Couriers, to "Delhivery"), and add the code in Admin → Discounts. Make the sizing kit with New tool, and name it `Sizing kit`: that makes its address, and Home and the sizing
    guide find it by that
- [ ] **Emails are real, also from your computer.** The link that stops the newsletter only works for others once
      the shop is online.
  - **Fix:** Until then, keep only your own address in Admin → Newsletter, "Who gets it"

## 1. Fix these first: they can cost you money or trouble

- [ ] **Check the size guide against your real nails.** It now follows the photo you gave me, which is
      another brand's chart. The tips you buy can be different, and your design had other numbers: 1 mm less
      for sizes 1 to 9, and 2, 5, 4, 5, 8 for a "Standard M" hand.
  - **Fix:** Measure your tips 0 to 9, and check which five are in your XS, S, M and L. Type what you find in
    Admin → Size guide. Each shape and length has its own chart; all 8 start with the numbers below

  | Set | Thumb     | Index     | Middle    | Ring      | Little finger |
  | --- | --------- | --------- | --------- | --------- | ------------- |
  | XS  | 3 (15 mm) | 6 (12 mm) | 5 (13 mm) | 7 (11 mm) | 9 (9 mm)      |
  | S   | 2 (16 mm) | 5 (13 mm) | 4 (14 mm) | 6 (12 mm) | 9 (9 mm)      |
  | M   | 1 (17 mm) | 5 (13 mm) | 4 (14 mm) | 6 (12 mm) | 8 (10 mm)     |
  | L   | 0 (18 mm) | 4 (14 mm) | 3 (15 mm) | 5 (13 mm) | 7 (11 mm)     |

- [ ] **Delhivery is built in, but not connected yet.** The checkout already fills in the city and state of a PIN
      code. But until Delhivery is connected, the shop says yes to every PIN code starting with 1 to 8, and you
      type tracking numbers yourself. It is tested with pretend answers only, not with Delhivery itself.
  - **Fix:** Open an account at one.delhivery.com, add your pickup address and put money in its wallet. Copy
    the key from Settings → API Setup. Type both into `backend/.env`: the key at `DELHIVERY_TOKEN`, and the
    name of your pickup place, letter for letter, at `DELHIVERY_PICKUP`. Start the backend again
  - PIN codes are then checked for real at once. Booking waits for real payment: an order paid with pretend money
    never books a real parcel. To try booking earlier, ask Delhivery for a **test** key and set
    `DELHIVERY_TEST=true`
  - How it works then: once you confirm a payment, the shop books the parcel by itself, also for a custom order,
    and saves the tracking number. In Admin → Orders you press "Print the label". When the box is ready, press
    "Packed": the shop then asks for the pickup. Correct the weight there if it isn't about 300 g. Once Delhivery
    has fetched it, the order says "Shipped" and the customer gets an email, within half an hour
  - If Delhivery refuses, the order says why. Press "Book the parcel" when it is solved. If it only didn't
    answer, the shop tries again by itself every half hour
  - Packed before noon, the pickup is asked for the same day, or else for the next one, never on a Sunday. **Ask
    Delhivery** if that suits your address, and tell me if not
  - If an order is cancelled or refunded before the parcel left, the shop cancels the parcel too. Once it has
    left, look in Delhivery One whether it can still be sent back
  - After trying it with a real parcel, tell me before you start with an empty database: the order numbers
    would start again, and Delhivery would take a new order for the old one
- [ ] **Ask Delhivery about the nail glue.** Every box has some in it. Planes may refuse glue, so the shop books
      by road.
  - **Fix:** Ask them if that is right, how to pack it, and which tax details they need from you. Tell me what
    they say
- [ ] **Your sets, prices and tools.** The live shop opens empty.
  - **Fix:** Admin → Products → New set, for each set you make: name, texts, price, photo, shapes and lengths. The page's address comes
    from the name, and stays once you publish the set. Every set gets XS, S, M, L and Custom by itself. Then choose Published
  - New tool, for each tool you sell: name, texts, price, photo and what is in the box. Then type how many you
    have in Admin → Inventory

## 2. The sizing kit

It is a hidden draft. The price is from your design.

- [ ] Sizing Kit ₹199. **Publish it before you open:** the foot of the page, the FAQ and the custom order form
      speak of it, and until then nobody can buy it.
  - **Fix:** Admin → Products, choose it, check "Base price" and the texts, choose Published, Save changes. Then
    type how many you have in Admin → Inventory

## 3. Delivery, cancelling and refunds

You answered all of it (see above). To change a number later: Admin → Settings. The policies, the FAQ and
checkout follow by themselves.

## 4. Pictures

Best: JPG or WebP, 1200 px or more, 4:5 for products.

- [ ] The sizing kit has a drawing, and your own sets and tools need photos.
  - **Fix:** Admin → Products, choose one, "Upload a photo", then Save changes. A Google Drive link works
    too, but Google may refuse photos on a busy day, so an upload is safer
- [ ] The lookbook is empty, so its page is hidden.
  - **Fix:** Admin → Lookbook, "Add a photo" for each photo of a set being worn. Ask the person in it first
- [ ] Home shows no Instagram photos yet.
  - **Fix:** Admin → Lookbook, "Instagram on Home": add up to 6 photos with the link of each post
- [ ] **[Claude]** The drawn steps for sizing and care.
  - **Fix:** Look at them on the sizing and care pages. If they are fine, just tick this. If not, send
    me your own for `public/illustrations/`
- [ ] **[Design] May you use the brand pictures?** The swan painting came from an AI tool (Gemini), and the
      terms page says all pictures belong to Veraah.
  - **Fix:** Check the terms of the tools that made them (Gemini and Canva), or replace them with your own
    photos in `src/assets/brand/`. Ask the lawyer about the sentence in the terms

## 5. Claims about your product: true or not?

You confirmed the others (see above).

- [ ] **How long a set stays on.** The shop gives no number now. It still says a set goes on in about ten
      minutes.
  - **Fix:** Test it: wear one set with tabs and one with glue, and count the days. Send me the results, and I
    write them in `src/lib/faq.ts`

## 6. Your business and the law

A lawyer should read this part. These are questions, not legal advice.

- [x] `veraah.in` and `care@veraah.in` are yours (you said so on 2026-12-23).
- [ ] **Type in who runs the shop.** By law shoppers must see your name, address and phone number, and who handles
      complaints ([summary][ecom]).
  - **Fix:** First do part 0, because a new database forgets them. Then Admin → Settings, "Who runs the shop":
    your legal name, phone number and address. Type them again on the live shop, which starts empty (part 11)
  - They then show at the foot of the shop pages (not on checkout and sign-in, which link to the terms), on the
    Contact page, in the terms and on every bill. Your name also shows as the person for
    complaints. Everyone can read them, and they stay out of this public project
  - The policies then promise what the law asks: you confirm a complaint within 48 hours and settle it within a
    month
- [x] **What the bill says.** Bill number, date and time, serial number, item, quantity, price, discount, total,
      the customer's name, address and phone, and yours. Customers open it from their account, the "Thank you"
      page and the order email, and print it or save it as a PDF. You open it in Admin → Orders: put a printed one
      in each parcel. A custom order has the same bill
- [ ] **Add your signature to the bill.** Until then a bill has none.
  - **Fix:** Sign on white paper in dark ink, take a photo and crop it close. Admin → Settings, "Your signature on
    bills", upload it. Do it again on the live shop, which starts empty (part 11). It stays out of this public
    project; people with a bill can see it
- [ ] **Missing: label details online.** Shops must show what is on the pack: maker and address, country of
      origin, quantity, full price and who to contact ([list][label]).
  - **Fix:** Ask your supplier in which country the tips, glue and tabs are made. Send me that and what is
    printed on your pack. I add it to each product page
- [x] The four policies: you read them and they are fine.
- [ ] **Optional: a lawyer for the four policies.** I wrote them, and I am not a lawyer. "No returns" is the part
      to ask about: the law can give a buyer more than the policy says.
  - **Fix:** Send me the corrected text. I change `src/lib/policies.ts`
- [x] The privacy policy names Resend (sends your emails) and Google (stores photos you paste from Drive).
- [ ] **[Claude] Privacy** still needs
      Cloudflare (it forwards the emails you receive) and the company you rent the server from. The new data protection rules apply in full from about May 2027 ([summary][dpdp]).
  - **Fix:** Nothing now. I add each one when it is settled, in `src/lib/policies.ts`
- [ ] **[Claude]** The "Last updated" date on the policies.
  - **Fix:** Nothing for you to do. I change the date in `src/data/store-config.ts` when the policies change
- [ ] **[Claude]** The security contact file says you read English and Hindi, and expires on 31 December 2027.
  - **Fix:** The languages are right. Ask me to renew it before that date

[ecom]: https://www.lkslaw.com/insights/news/e-commerce-consumer-protection-e-commerce-rules-2020-notified
[label]: https://ssrana.in/articles/compliances-for-website-e-commerce-website/
[dpdp]: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months

## 7. Words customers read

- [x] You read About, Home, the FAQ, the guides and the 7 emails, and they are fine.
- [ ] The Journal is empty, so it is hidden.
  - **Fix:** Admin → Journal → New post. Save it as a draft as often as you like, then choose Published
- [ ] **[Claude]** What Google and shared links show: a title and a description on each page.
  - **Fix:** Nothing for products, bundles, collections and posts: the shop writes both from your names and texts. For
    Home (`src/data/store-config.ts`) and the other pages (`src/pages/`), send me your words
- [ ] **[Design]** The newsletter promises "early access to limited drops, and nail care notes".
  - **Fix:** Write one now and then: Admin → Newsletter. It is plain text, without photos. If you promise
    something else, send me the words. I change `src/components/sections/NewsletterBand.astro`
- [ ] At most 70 newsletter emails go out a day, because your free Resend plan stops at 100 and order emails
      need the rest. More people than that means more days.
  - **Fix:** Nothing now. If you move to a bigger plan, tell me, and I raise it in `backend/src/email.ts`
- [ ] **[Claude]** "© 2026" at the foot of each page is typed in, so it is old in January.
  - **Fix:** Nothing for you to do. Tell me "fix it", and I make the year change by itself in
    `src/components/shell/Footer.astro`

## 8. Pretend or missing services

- [ ] **Payment by hand needs your UPI ID.** Customers pay it with a QR code or their UPI app and type in the UTR,
      the 12-digit number of the payment. You get an email, look in your bank app, and press "Payment received" or
      "Not received" in Admin → Orders. An order nobody pays for is cancelled after 24 hours.
  - **Fix:** Type three lines into `backend/.env`: `PAYMENTS=upi`, your UPI ID at `UPI_ID`, and the name your UPI
    app shows for it at `UPI_NAME`. Start the backend again. A business UPI ID is better than a personal one:
    ask your bank
  - Then pay for one cheap order from each app you can (GPay, PhonePe, Paytm): from the QR code, and from the
    button on a phone. I can't test that part
  - Check the bank app itself, for the exact amount and the UTR. Screenshots and SMS can be faked
  - To refund, send the money from your UPI app first, then press "Issue refund" in the admin
- [x] **Email works on your computer** (tested on 2026-12-23). The shop sends from `care@veraah.in` through
      Resend, and Cloudflare forwards what comes in. Resend's free plan sends 100 emails a day. An email that
      is told "try later" is tried again for up to 24 hours.
- [x] **Email on the live server.** The setting on your computer doesn't go there by itself.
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
  - **Fix:** Follow the [steps](./deploy/README.md) for your EC2 server. After that every version of `main` goes
    live by itself. The server's settings are in `/etc/veraah/backend.env`, not in `backend/.env`
- [ ] **`veraah.in` shows a "Coming Soon" page,** not this shop, and `api.veraah.in` doesn't exist yet.
  - **Fix:** In Cloudflare → DNS, point `veraah.in` (the shop) and `api.veraah.in` (the backend) to the server.
    On an unrelated name nobody stays signed in. Leave the email records (MX and TXT) as they are. The proxy
    (orange cloud) can stay on, with [these settings](./deploy/README.md)
- [ ] **No backups.**
  - **Fix:** The server saves a copy every night, but on its own disk. Turn on daily snapshots of that disk in
    AWS too ([steps](./deploy/README.md)). They hold customers' details, so keep them private
  - Delete each backup after a month or so: an old one still holds what the shop has deleted since
- [ ] **Clear the `care@veraah.in` mailbox once a year.** Every message, with its photos and videos, is also there,
      and the shop can't delete those. The privacy policy says that you do it by hand.
  - **Fix:** Put a yearly reminder in your calendar: delete mails from customers that are older than a year
- [ ] **When a customer asks you to delete their details.** The privacy policy promises it.
  - **Fix:** Check that the request came from that same email address. Then Admin → Customers, find the address,
    **Delete**. Also delete their mails from the mailbox, and their reviews in Admin → Reviews if they name them.
    Their orders stay, and custom orders they paid for
- [ ] **Invented people.** `npm run task demo` adds made-up customers, orders and reviews, for trying things.
  - **Fix:** Never run that command on the live server. Start the live shop with a **new database**, not with
    a copy of the one on your computer
- [ ] **WhatsApp for custom orders has no number yet.** Until you connect one, the news about custom orders goes by
      email, as before. The WhatsApp number on the custom order form is required now.
  - **Fix:** Take a spare number, put WhatsApp on its phone, and scan the code in Admin → Settings → "WhatsApp for
    custom orders". It isn't an official way into WhatsApp, so WhatsApp can block that number at any time, with
    its chats. Never use the number you or your customers depend on
  - Keep that phone on, and open WhatsApp on it at least once every two weeks, or WhatsApp ends the link. You then
    get an email, and your customers get emails again
  - Customers may still answer on WhatsApp. The shop doesn't read that: look at the phone now and then

## 9. Rules I chose for you

They work. Tell me if you want one to be different.

1. Every promo code works once per customer. The shop knows a customer by their account, email, phone or address:
   one match is enough, also for "first order". Someone with a new email, a new number **and** another address
   can use a code again. An order you cancelled or refunded doesn't count, an unpaid one does.
2. One order holds up to 10 items.
3. A tool from a cancelled order goes back into stock if it hasn't left. After it is marked shipped, you count
   it in yourself.
4. A paid order can't just be cancelled: "Issue refund" ends it and returns the money.
5. Customers tell you about a problem with a form that needs the right order number and email. It accepts a
   cancellation for 24 hours, and a damaged or wrong item until 48 hours after you mark the order delivered.
   You then decide, and send a replacement yourself.
6. An account shows every order and custom request sent with its email address. For those sent without signing
   in, it leaves out the name, address, phone and bill, because nobody confirmed the address: a stranger who
   signs up with it still sees what was bought.
7. A bundle leaves the shop by itself when its parts cost no more than the bundle, and comes back when you
   lower its price.
8. "Low stock" means 5 or fewer.
9. There is one kind of admin, who can do everything.
10. The database is one SQLite file on one server.

## 10. Not built yet

Work for me, in the order I would do it:

1. A payment company (Razorpay, Cashfree or another), when checking payments by hand takes too long. They check
   your business papers and take a fee from each order. I need its **test** keys.
2. Gift card codes. Until then gift cards are hidden (they only show with `PAYMENTS=demo`). You also decide
   their amounts, how long they last and their terms.
3. More in the admin: more than one photo per product, a bundle's own photo, "was"
   prices, labels such as Bestseller, and what is in the box of a set.
4. Confirming email addresses, and letting shoppers download or delete their account themselves. Until then anyone can
   type someone else's address into the newsletter form; you can remove it in Admin → Newsletter.
5. The newsletter: photos in it, and a "send me a test" button.

## 11. On the day

- [ ] Put the shop online first, still closed ([steps](./deploy/README.md))
- [ ] On GitHub, set the variable `PUBLIC_ALLOW_INDEXING` to `true` and run the newest CI on `main` again
- [ ] Type in who runs the shop, in Admin → Settings **of the live shop**. Then check the foot of Home and the
      terms: empty fields are simply not shown, and nothing warns you
- [ ] Place one real order yourself, from paying to refund, and check that each email arrives and not in spam
- [ ] Add the site to Google Search Console and Bing Webmaster Tools, and submit `sitemap-index.xml`
- [ ] If you want visitor statistics, tell me which tool: its address must be allowed in `astro.config.mjs`
