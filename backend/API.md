# API

What the shop and the admin can ask the backend. A test keeps this list the same as the code.

- Everything is JSON. Send `Content-Type: application/json` with a body (100 KB at most).
- Money is in whole rupees. Times are ISO strings in UTC.
- From a browser, only the addresses in `SHOP_ORIGINS` may use it. Send `credentials: 'include'`, so
  the sign-in cookie travels along.
- "Shapes" below are the shop's own, from `src/lib/schemas.ts`.

## Errors

`{ "error": "a sentence for the person", ... }`, with:

| Status | Means                                                                              |
| ------ | ---------------------------------------------------------------------------------- |
| 400    | Something is filled in wrong. `fields` has a message per field (`items.0.qty`)     |
| 401    | Not signed in                                                                      |
| 402    | The card was declined (`code: "payment-failed"`). There is no order                |
| 403    | Signed in, but not an admin; or the page is not from `SHOP_ORIGINS`                |
| 404    | No such record                                                                     |
| 409    | It changed meanwhile. See "Placing an order"; for stock, `stock` has the count now |
| 429    | Too many tries from this address in 15 minutes                                     |
| 502    | The payment service failed. For an order: `code: "payment-unconfirmed"`, `orderId` |
| 503    | Online payment is off: no orders (`code: "payment-unavailable"`)                   |

## The shop

| Address                  | Gives                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /products`          | Products on sale (`productSchema`)                                                                                                         |
| `GET /products/:slug`    | One of them, also at an address it had before: compare its `slug` and send the visitor on                                                  |
| `GET /posts`             | The published Journal posts, newest first (`postSchema`). How `text` is written: `src/lib/post-text.ts`                                    |
| `GET /lookbook`          | `[{ photo, title, productSlug }]`, only sets on sale                                                                                       |
| `GET /size-charts`       | The size guide: a chart for each tip shape and length (`sizeChartSchema`)                                                                  |
| `GET /instagram`         | `[{ photo, alt, url }]`, the tiles on Home                                                                                                 |
| `GET /photos/:id`        | An uploaded photo, as a WebP. The shop shows it at `/photos/:id.webp`                                                                      |
| `GET /collections`       | Collections (`collectionSchema`)                                                                                                           |
| `GET /collections/:slug` | One of them                                                                                                                                |
| `GET /bundles`           | Bundles on sale (`bundleSchema`). Left out: one with a part not on sale, or that saves nothing                                             |
| `GET /bundles/:slug`     | One of them                                                                                                                                |
| `GET /settings`          | `{ shipping, returns, contact, seller, payments, announcement, has, booksParcels }`. `shipping` holds the fees                             |
| `GET /delivery/:pin`     | `{ ok, serviceable, etaLabel, place }`: whether we deliver there, as Delhivery says, how long it takes, and its `{ city, state }` if known |
| `GET /reviews?product=`  | Published reviews, newest first; for one product if given                                                                                  |
| `GET /health`            | `{ ok: true }`, for the host's checks                                                                                                      |

`payments` is `{ methods, demo, byHand, giftCards }`: the ways to pay that are open, whether online payment is
pretend, whether shoppers pay the owner's UPI ID (below), and whether gift cards are on sale (only while
payment is pretend, until their codes are built). It follows `PAYMENTS` in `backend/.env`, so `PUT /admin/settings` ignores it.
`seller` is `{ name, address, phone }`, who runs the shop: empty until the admin types it, and public then.
`booksParcels` is true when Delhivery is connected (`DELHIVERY_TOKEN` in `backend/.env`), and `whatsapp` while news goes
by WhatsApp as well as by email.
`has` is `{ collections, bundles, bestsellers, sale, journal, lookbook }`: false while there are none, so the shop hides their pages.

Nail sets are made to order. Their variants' `stock` is 1000, or 0 when the team marked the set as sold out
(`soldOut`). Tools have a real count.

## Placing an order

An order holds up to 10 items, gift cards not counted. A bigger bag answers 400 to both requests.

1. `POST /quote` with `{ items, promoCode? }`. `items` are the bag's lines; one in the size `Custom` needs
   `nailSizes`, a size 0 to 9 for each finger. It answers `{ items, changes, totals }`: the lines at today's prices, what changed
   (`[{ label, from, to }]`), and the totals. A code that doesn't apply is explained in
   `totals.promoError`. This is the only way to check a code: the shop can't ask for a list of them. Each
   code works once per customer, and some only for a first order. Someone signed in hears it here. For
   others it is checked with the order, when the email, phone and address are known (`src/lib/same-person.ts`).
2. Show `totals.total`.
3. `POST /orders` with the checkout form (`checkoutInputSchema`) and `expectedTotal`, the total that was
   shown. It answers 201 and the order (`orderSchema`).
   - Send an `Idempotency-Key` header: a random id, new for each checkout (`crypto.randomUUID()`), the
     same when trying again. A double click then buys once.
   - A card sends only its last four digits, in `paymentDetail`.

Prices, names and fees in the request are never trusted. If anything differs, nothing is bought and the
answer is 409, with a `code`:

| `code`            | What to do                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `price-changed`   | Put `items` in the bag, show `changes` and `totals`                                                                          |
| `total-changed`   | A fee changed. Show `totals` and let the shopper order again                                                                 |
| `promo`           | The code doesn't apply. Show `error` and `totals` (without the code)                                                         |
| `sold-out`        | Show `error`. `key` is the line it is about                                                                                  |
| `unavailable`     | The line `key` can't be bought any more                                                                                      |
| `in-progress`     | An earlier try with this key is still being paid                                                                             |
| `already-ordered` | This key already bought a different bag. Show `error`. `orderId` is that order, left out if it was placed with another email |

### UPI by hand

With `PAYMENTS=upi` an order starts unpaid (`paymentStatus: "pending"`), and the shopper pays the owner's UPI ID
on `/pay/#<billToken>`. An email has the same link. The one by WhatsApp ends in a token of its own, which opens
this page and never the bill: its `billToken` is `null`. Both of these take `{ token }`, either of the two, in
the body, and give the page (`payPageSchema`):

| Address         | Also takes, and does                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `POST /pay`     | Where and how much to pay, and until when the order is kept                                        |
| `POST /pay/utr` | `{ utr }`, the payment's 12 digits. The team gets an email. 400 when it was sent for another order |

A UTR proves nothing: the order is paid once the team has found the money (`POST /admin/orders/:id/payment`).
After 24 hours without a UTR the order is cancelled; one sent later still reaches the team.

`POST /orders/track` with `{ orderNumber, email }` gives `{ id, createdAt, status, etaLabel, tracking?,
timeline, items }`, and of each item `key`, `name`, `optionsLabel?`, `image` and `qty`. Order numbers can be guessed, so there
is nothing about the person in it. A wrong number and a wrong email get the same 404.

`POST /bill` with `{ token }`, the order's `billToken`, gives `{ order, signature }`: what the bill shows.
`signature` is a `data:` picture, or null. The confirmation email links to `/bill/#<token>` on the shop. Whoever
has that link sees the name, address and phone, so never put the token in a log or in tracking.

## Forms

All answer 201 and `{ message }` to show.

| Address                        | Takes                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `POST /reviews`                | `reviewInputSchema`. Waits for the admin                                                                                 |
| `POST /contact`                | `contactInputSchema`                                                                                                     |
| `POST /returns`                | `returnRequestInputSchema`. Also gives `reference`. 409 when it is too early or late                                     |
| `POST /custom-orders`          | `customOrderInputSchema`. Also gives `reference` and `token`, see below                                                  |
| `POST /newsletter`             | `{ email }`                                                                                                              |
| `POST /newsletter/unsubscribe` | `{ token }`, from the link at the end of a newsletter. 200, also when it was used before; 400 when the link is cut short |
| `POST /notify-me`              | `notifyMeInputSchema`: one email when a sold-out variant is back, and a WhatsApp message with a `phone`                  |

### Custom orders

Each request has a private page on the shop, `/my-custom-order/#<token>`. Emails only say that there is news and
link to it: nothing the customer typed is ever emailed. Whoever has the token sees everything on the page, so it
goes in the body, never in an address or a log. All of these take `{ token, … }`, and give 404 for a wrong one.

| Address                        | Also takes, and gives                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /custom-orders/open`     | The page (`customOrderPageSchema`): the request, its messages, the price, and the order it became. Marks the messages as read                      |
| `POST /custom-orders/messages` | `{ text?, jpeg?, clientId? }` → 201, the page. A JPG in base64, up to about 1 MB; 10 photos at most                                                |
| `POST /custom-orders/photo`    | `{ id }` of a message → `{ photo }`, a `data:` picture                                                                                             |
| `POST /custom-orders/read`     | `{ last }`: the page shows the messages up to id `last`. The next message from the team sends no email while the page is open                      |
| `POST /custom-orders/wait`     | `{ seen }`, the `version` of the page shown → `{ page }`: the page once it differs, or `null` after about 25 seconds. 429 when too many pages wait |
| `POST /custom-orders/pay`      | `payingInputSchema` and `expectedTotal` → 201, the page. Only while its status is `quoted`                                                         |

The `budget` is the most the customer wants to pay, in whole rupees from 500 to 50,000. Requests sent before the shop
had a slider for it keep their words, such as `"₹1,800–₹2,500"`: they come back as they were sent.

Paying makes a normal order, with a bill. The codes are those of `POST /orders`: `total-changed`,
`payment-failed`, `payment-unconfirmed`, and `in-progress` while an earlier payment is not settled. A second try
after it was paid charges nothing and gives the page. A side gets one email when it has news it hasn't opened,
not one for each message.

## Accounts

Signing in sets a cookie that scripts can't read. A shopper stays signed in for 30 days, an admin for 12
hours. A user is `{ name, email, role, phone? }`; `role` is `shopper` or `admin`. Older accounts have no
`phone` until their next order while signed in.

While the shop has WhatsApp, a new number is checked with a code sent there, which works for 5 minutes. Ask
`POST /auth/phone-code` first: `sent: false` means no code is needed (no WhatsApp, the number isn't on it, or
the day's codes are used up).

| Address                      | Takes and gives                                                                                                                                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/sign-up`         | `{ name, email, password, phone, code? }` → 201, the user, signed in                                                                                                                                                  |
| `POST /auth/phone-code`      | `{ phone }` → `{ sent }`. A second ask within a minute sends nothing new                                                                                                                                              |
| `POST /auth/sign-in`         | `{ email, password }` → the user. The admin signs in here too                                                                                                                                                         |
| `POST /auth/sign-out`        | `{ ok: true }`                                                                                                                                                                                                        |
| `GET /auth/me`               | `{ user }`, null when nobody is signed in                                                                                                                                                                             |
| `POST /auth/forgot-password` | `{ email }` → `{ message }`, the same whether or not there is an account                                                                                                                                              |
| `POST /auth/reset-password`  | `{ token, password }` → `{ message }`. Signs the account out everywhere                                                                                                                                               |
| `POST /account/phone`        | `{ phone, code? }` → `{ phone }`                                                                                                                                                                                      |
| `GET /account/orders`        | Every order placed while signed in or with the account's email address, newest first (`accountOrderSchema`). The second kind has no `customer`, `shippingAddress`, `billToken` or `utr`: nobody confirmed the address |
| `GET /account/custom-orders` | Custom order requests in the same way (`accountCustomOrderSchema`). `token`, which opens the private page, only with those sent signed in                                                                             |
| `GET /account/profile`       | Hand sizes and addresses (`savedProfileSchema`), or null                                                                                                                                                              |
| `PUT /account/profile`       | The same                                                                                                                                                                                                              |

The reset email links to `/account/reset/#<token>` on the shop. That page takes the token from after the `#`,
so it never reaches a server log, and sends it with the new password.

## Admin

Every address here needs an admin's cookie. Changes show in the shop's addresses above at once.

| Address                                          | Takes and gives                                                                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /admin/summary?days=`                       | Takings per day, best sellers, order counts, low stock, what is waiting. 30 days if left out                                              |
| `GET /admin/posts`                               | All posts, with `status`; the drafts first                                                                                                |
| `POST /admin/posts`                              | `{ title, text, cover, products, status }` → 201. `status` is `draft` or `published`; the title makes its address                         |
| `PUT /admin/posts/:slug`                         | The same. Once published, its address and its first date stay                                                                             |
| `DELETE /admin/posts/:slug`                      | `{ ok: true }`                                                                                                                            |
| `GET /admin/lookbook`                            | Every look, also those whose set isn't on sale                                                                                            |
| `PUT /admin/lookbook`                            | The whole list, in order, up to 60                                                                                                        |
| `PUT /admin/size-charts`                         | The whole list, 1 to 60, each shape and length once                                                                                       |
| `PUT /admin/instagram`                           | The whole list, in order, up to 6. An empty `photo` is filled from the post. Answers with the list                                        |
| `GET /admin/instagram-account`                   | `instagramAccountSchema`: whether an Instagram account is connected. Never the key                                                        |
| `PUT /admin/instagram-account`                   | `{ token }`: an access key from Meta’s dashboard. Kept and renewed weekly                                                                 |
| `DELETE /admin/instagram-account`                | Forgets the key                                                                                                                           |
| `POST /admin/photos`                             | `{ jpeg }`, a JPG in base64, up to about 2 MB → 201, `{ src }` for a product or collection                                                |
| `GET /admin/products`                            | All products, drafts too: the shop's shape plus `status`                                                                                  |
| `POST /admin/products`                           | `{ shapes?, lengths? }` for a set or `{ category: 'tools' }` → 201, an empty draft with its variants                                      |
| `PUT /admin/products/:slug`                      | The editor's form (`productFormSchema`), see below                                                                                        |
| `DELETE /admin/products/:slug`                   | Its variants and reviews go too. 409 while a bundle holds it                                                                              |
| `POST /admin/products/:slug/variants`            | `{ shape, length, sizeSet, price }` → 201, the variant. Nail sets only                                                                    |
| `DELETE /admin/variants/:variantId`              | 409 for a product's last one, or while a bundle holds it                                                                                  |
| `GET /admin/options`                             | `{ colour, finish, shape }`: the names a product can have                                                                                 |
| `POST /admin/options/:kind`                      | `{ name }` → 201, all lists. `:kind` is `colour`, `finish` or `shape`; "Mint Green" → `mint-green`                                        |
| `DELETE /admin/options/:kind/:name`              | All lists. 409 while a product or variant has it                                                                                          |
| `POST /admin/collections`                        | `{ title, mood, description, story, image }` → 201. The title makes its address                                                           |
| `PUT /admin/collections/:slug`                   | The same. Its address stays                                                                                                               |
| `DELETE /admin/collections/:slug`                | Its products stay, without it                                                                                                             |
| `POST /admin/stock/:variantId`                   | `{ stock, from? }`. With `from`, the count you saw, a sale made meanwhile answers 409. Tools only                                         |
| `GET /admin/stock-log`                           | The last 100 changes: `{ at, variantId, label, from, to }`                                                                                |
| `GET /admin/bundles`                             | All bundles, with `status`                                                                                                                |
| `POST /admin/bundles`                            | `{ name, description, price, items, status?, image?, contents? }` → 201. The name makes its address                                       |
| `PUT /admin/bundles/:slug`                       | The same. Once it was on sale, its address stays                                                                                          |
| `PATCH /admin/bundles/:slug`                     | `{ price?, status? }`                                                                                                                     |
| `DELETE /admin/bundles/:slug`                    | The products in it stay                                                                                                                   |
| `GET /admin/discounts`                           | All promo codes, newest first, with `uses`: how many orders used each                                                                     |
| `POST /admin/discounts`                          | `discountFormSchema` → 201                                                                                                                |
| `PATCH /admin/discounts/:code`                   | `{ status }`: `active` or `paused`                                                                                                        |
| `DELETE /admin/discounts/:code`                  | Orders placed with it keep their discount                                                                                                 |
| `PUT /admin/settings`                            | The whole of `GET /settings`, changed                                                                                                     |
| `GET /admin/whatsapp`                            | `whatsAppStatusSchema`: whether a WhatsApp number is linked, or the code to scan for it. See below                                        |
| `POST /admin/whatsapp`                           | The same: starts linking a number                                                                                                         |
| `GET /admin/whatsapp/owner`                      | `{ phone }`: the owner's own number, which gets the shop's news to them. Never in the public settings                                     |
| `PUT /admin/whatsapp/owner`                      | The same: saves it. Empty takes it away                                                                                                   |
| `DELETE /admin/whatsapp`                         | The same: ends the link. Everything goes by email only                                                                                    |
| `GET /admin/signature`                           | `{ signature }`: the owner's signature as a `data:` picture, or null                                                                      |
| `PUT /admin/signature`                           | `{ jpeg }`, a JPG in base64, up to about 2 MB. It shows on every bill                                                                     |
| `DELETE /admin/signature`                        | `{ ok: true }`                                                                                                                            |
| `GET /admin/orders?status=&q=&from=`             | Orders, newest first, with `notes` and `parcel`. `q` searches number, name, email and city                                                |
| `GET /admin/orders/:id`                          | One order                                                                                                                                 |
| `PATCH /admin/orders/:id`                        | `{ status?, courier?, awb?, notes?, grams? }`, see below                                                                                  |
| `POST /admin/orders/:id/payment`                 | `{ received, utr }`: whether the money for an unpaid order came. `false` asks the shopper for the UTR again; 409 when they changed it     |
| `POST /admin/orders/:id/parcel`                  | `{ grams? }` → the order: books its parcel now, see below                                                                                 |
| `POST /admin/orders/:id/pickup`                  | The order: asks for the pickup of every booked parcel again                                                                               |
| `GET /admin/orders/:id/label`                    | `{ url }`: the label to print, a PDF at Delhivery that opens for a short time                                                             |
| `GET /admin/customers`                           | One per email: orders, spend, sizes, `note`                                                                                               |
| `PUT /admin/customers/note`                      | `{ email, note }`                                                                                                                         |
| `POST /admin/customers/forget`                   | `{ email }`: deletes their account, sign-ups, messages and notes. Orders stay complete. 404 if there is nothing to delete                 |
| `GET /admin/reviews`                             | All reviews, with `reply`                                                                                                                 |
| `PATCH /admin/reviews/:id`                       | `{ status?, reply? }`: `published`, `pending` or `hidden`                                                                                 |
| `DELETE /admin/reviews/:id`                      | For when its writer asks; `hidden` only takes it off the shop                                                                             |
| `GET /admin/custom-requests`                     | Custom order requests (`customOrderSchema`), with `unread`                                                                                |
| `GET /admin/custom-requests/:id`                 | One request with its `messages`. Marks them as read                                                                                       |
| `POST /admin/custom-requests/:id/messages`       | `{ text?, jpeg?, clientId? }` → 201. Writes to the customer                                                                               |
| `POST /admin/custom-requests/:id/read`           | `{ last }`, as for the customer's page                                                                                                    |
| `POST /admin/custom-requests/wait`               | `{ seen, id? }` → `{ page }`: with `id` that request with its `messages`, without it `{ requests }`, the list. As for the customer's page |
| `GET /admin/custom-requests/:id/photos/:message` | `{ photo }`: the photo of one message, as a `data:` picture                                                                               |
| `PATCH /admin/custom-requests/:id`               | `{ quote, makingDays, message }` accepts it, `{ status: 'declined', message }` declines it. 409 once it is ordered                        |
| `GET /admin/messages`                            | Contact messages and reported problems (`kind`)                                                                                           |
| `PATCH /admin/messages/:id`                      | `{ status }`: `open` or `done`                                                                                                            |
| `GET /admin/newsletter`                          | Who signed up: `[{ email, createdAt }]`                                                                                                   |
| `POST /admin/newsletter/remove`                  | `{ email }` → `{ ok: true }`                                                                                                              |
| `GET /admin/letters`                             | The newsletters (`adminLetterSchema`), newest first, with how many were sent, wait or failed                                              |
| `POST /admin/letters`                            | `{ subject, text }` → 201, a draft                                                                                                        |
| `PUT /admin/letters/:id`                         | The same. 409 once it was sent                                                                                                            |
| `DELETE /admin/letters/:id`                      | A draft only                                                                                                                              |
| `POST /admin/letters/:id/send`                   | Sends it to everyone on the list, once. 409 when email isn't set up or nobody signed up                                                   |
| `POST /admin/letters/:id/stop`                   | Whoever is still waiting doesn't get it                                                                                                   |

**A product.** Besides the form's own fields, these can be sent; left out, they stay as they are:
`variantPrices` (`{ variantId: price }`, only those that cost something else), `compareAtPrice` (null
removes it), `images` (up to 8, the main one first), `shortDescription`, `eyebrow`, `colorFamily`, `finish`, `tags`, `details`, `soldOut`. It can
go on sale once it is complete and has a photo. A photo's `src` starts with `/` (an uploaded one with `/photos/`), or is a Google Drive share
link, which is saved as the picture's own address: the pages show no other pictures.

Nobody sends an address or texts for search engines: the shop makes them, and ignores `slug`, `metaTitle` and
`metaDescription`. A product's `slug` follows its name until it is first on sale (`publishedAt`), then it stays.
`formerSlugs` remembers the old ones, and no other product can take them. A photo's `alt` may be left empty: the
shop writes it. `updatedAt`, on products, collections, bundles and posts, is when the admin last changed one.

**A bundle.** `items` are `{ productSlug, shape, length, sizeSet, qty }`, 2 to 12 of them. The price must
be below what the parts cost together. That sum and the saving are worked out from today's prices, and a
bundle that stops saving anything leaves the shop until it does again. `GET /admin/bundles` still lists it,
with `savings` 0.

**An order.** `shipped` needs `courier` and `awb`. Cancelling or refunding an order that hasn't left puts
its items back in stock; one that was ever marked shipped or delivered doesn't, even if its status is moved
back. A delivered order can't be cancelled, only refunded, and so is one that is paid: cancelling alone
would keep the money. Refunding sends the money back first and only then says so. The shopper is emailed when the order is shipped, cancelled or refunded.

**WhatsApp.** While a number is linked, news goes by WhatsApp as well as by email: about an order to the phone
typed at checkout, about a custom order to the number on its form, back in stock to the `phone` of that form, and
the shop's own news to the owner's number. A new password and the newsletter go by email only, and so does the link
that opens a bill. The message is a row of its own in the outbox. It is given up when the
number isn't on WhatsApp, sending fails, the connection stays away for 10 minutes, or 60 messages went out that
day: its email tells the same. The bridge (`src/whatsapp-bridge.ts`) runs in a process of its own and is
unofficial: WhatsApp can end it at any time, and then the owner gets an email. The keys of the number are in
`whatsapp/`, next to the database.

**A parcel.** With Delhivery connected, an order is booked as soon as it is paid, also one for a custom set:
its tracking number is saved and its label can be printed. When it becomes `packed`, the pickup is asked for:
today before noon in India, or else the next day, never on a Sunday. `grams` corrects the weight, 300 without
it. The order's `parcel` says how that went: `{ booked, pickup, problem }`. A refusal is no error: `problem`
says why, in Delhivery's words, and `/parcel` tries again. What Delhivery didn't answer is tried again every
half hour. When an answer isn't clear, or Delhivery says that it knows the order, the shop looks up the parcel
instead of booking a second one. An order that is cancelled, refunded or sent another way before the parcel
left has it cancelled. Gift cards, orders that have a tracking number and orders paid with pretend money
(without `DELHIVERY_TEST=true`) are not booked; `/parcel` then answers 409 with the reason. Every half hour the
shop asks where the packed parcels are, and marks those that were fetched as shipped. Only then does the
customer see the tracking number. When Delhivery doesn't answer about a PIN code, the shop guesses, so it can still sell.
