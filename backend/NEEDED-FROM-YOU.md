# Needed from you

The backend runs today without any of this. Each item below has a safe stand-in until you bring the real
thing. Never put passwords or keys in this file or in git: they go in `backend/.env`, which git ignores.

## To open the shop

- [ ] **An admin email and password.** Put them in `backend/.env` as `ADMIN_EMAIL` and `ADMIN_PASSWORD`
      (12 characters or more), then start the backend.
  - _Until then:_ nobody can sign in as the admin.
- [ ] **Email sending.** A mailbox or email service for `care@veraah.in` (or the address you choose), and
      its SMTP address, user name and password. They go in `SMTP_URL` and `EMAIL_FROM`.
  - _Until then:_ order confirmations, password resets and replies to you are written to the database but
    not sent. `npm run task emails` shows them. Any older than a day are never sent, and their text is
    wiped.
- [ ] **A payment provider account** (Razorpay, Cashfree or another). Only you can open it: they check your
      business papers and bank account. Tell me which one you choose and get its **test** keys.
  - _Until then:_ only cash on delivery works. On your own computer, `PAYMENTS=demo` pretends to charge.
  - _This also needs building, not just keys:_ the shopper pays on the provider's page, and the provider
    then tells the backend. I can build and try that with the test keys, before any real money moves.
- [ ] **A server that keeps its files**, such as a small Linux VPS. The database is one file, so hosts that
      wipe the disk on every update (Vercel, Netlify and the like) can't run the backend. The
      shop itself also runs as a small Node server now, on the same VPS or on its own.
- [ ] **The domain**, with the backend on a name under it: shop on `veraah.in`, backend on
      `api.veraah.in`. On an unrelated name, browsers don't send the sign-in cookie and nobody stays signed
      in.
- [ ] **A place for backups**, away from that server. The database holds every order.
- [ ] **Photos, prices, business and legal details:** all in [LAUNCH-CONTENT.md](../LAUNCH-CONTENT.md).

## Decisions I made for you

Tell me if you want any of these to be different.

1. **The database is SQLite**, one file and no separate database server. It suits one server; Postgres is
   the next step if you ever need several.
2. **Cancelled orders go back into stock by themselves** if they haven't left. Once an order was marked
   shipped, you count returned items in yourself, because they may be damaged. Marked it by mistake? Then
   add them back in Inventory if you cancel it.
3. **An account shows only orders placed while signed in.** Email addresses aren't confirmed yet, so
   showing every order with the same email would let a stranger see them. Guests use "Track order".
4. **A new shop starts without demo orders and reviews.** `npm run task demo` adds them, for trying things.
5. **Return requests need the right order number and email**, so strangers can't send them in.
6. **There is one kind of admin**, who can do everything.
7. **One order holds up to 10 items**, gift cards not counted. Cash orders take their stock before anyone
   pays, so without a limit one person could empty the shop with a few fake orders. Someone patient still
   can: phone the buyer before you pack a cash order you don't trust, and cancel it if it is fake.
8. **A bundle leaves the shop by itself** when a price cut makes its parts cost no more than the bundle. It
   comes back when you lower its price.

## Not built yet

Work for me, not for you. In the order I would do it:

1. **Real payments**, once you have test keys. That includes finding out what happened when a payment or
   refund gets no answer in time. Today you would look it up at the provider.
2. **Gift card codes.** A paid gift card doesn't send a code yet, and checkout doesn't accept one. So gift
   cards are hidden in the shop and refused at checkout, except while `PAYMENTS=demo`. They open once this
   is built.
3. **More in the admin:** uploading photos (for now a photo is a file in the shop's `public/images`), adding
   tools, changing a set's shapes and sizes after it is made, editing collections, and deleting things. A
   product or bundle can be taken off sale instead.
4. **A code for new subscribers.** The newsletter no longer promises 10% off: no code was sent, and
   `VERAAH10` works as often as someone likes. If you want that offer, I build a code that works once.
5. **Confirming email addresses**, and letting shoppers download or delete their account, which India's
   data protection law asks for.
