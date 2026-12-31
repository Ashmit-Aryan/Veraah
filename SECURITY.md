# Security

## Reporting a problem

Email **care@veraah.in** or use GitHub's "Report a vulnerability" on this repository. Please do not
open a public issue for a security problem. We aim to reply within 3 working days.

## What this site is today

Two Node servers: the shop (Astro) and the backend in [`backend/`](./backend/README.md), which keeps
orders, accounts and everything the admin changes in one SQLite file. The backend is the security
boundary. It checks every request itself and trusts no price, name or role a browser sends. Payments are
made by UPI straight to the owner, or pretend: no card number is ever taken. The bag, wishlist and last order stay in the shopper's own browser.

## Controls in place

| Area                     | Control                                                                                                                              | Where                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Scripts and styles       | Content Security Policy on every page: only this site's files and exact-hash inline scripts; no `eval`, no plugins, no foreign forms | `astro.config.mjs`, `src/lib/inline-scripts.mjs`, `e2e/security.spec.ts` |
| Framing, HTTPS, sniffing | `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP                                             | `src/middleware.ts`, `e2e/security.spec.ts`                              |
| Redirects                | `?redirect=` after sign-in only accepts a path on this site                                                                          | `src/lib/redirect.ts`, `tests/account.test.ts`                           |
| Output escaping          | React and Astro escape by default; the downloadable receipt escapes every typed value; JSON-LD escapes `<`                           | `src/lib/receipt.ts`, `src/pages/products/[slug].astro`                  |
| Input validation         | Every form and every stored value is checked with Zod                                                                                | `src/lib/schemas.ts`                                                     |
| Accounts                 | Passwords are hashed; the sign-in cookie can't be read by scripts and stays on this site; tries are limited per address              | `backend/src/auth.ts`, `backend/src/http.ts`                             |
| Admin                    | Every `/admin` address of the backend needs an admin's cookie, checked in one place                                                  | `backend/src/http.ts`                                                    |
| Orders                   | Priced by the backend from its own records; stock is taken in the same step                                                          | `backend/src/orders.ts`, `backend/tests/orders.test.ts`                  |
| Card data                | Only the last four digits leave the card form; never stored (browser test)                                                           | `src/components/islands/CheckoutForm.tsx`, `e2e/purchase.spec.ts`        |
| Code scanning            | CodeQL on every pull request and weekly                                                                                              | `.github/workflows/codeql.yml`                                           |
| Dependencies             | `npm audit` in CI fails on high or critical; Dependabot for npm and Actions; Actions pinned to commit hashes                         | `.github/workflows/ci.yml`, `.github/dependabot.yml`                     |

- **Payments by hand prove nothing by themselves.** A UTR is only a number the shopper typed. The order is paid
  once the owner has found the money in the bank. A UTR works for one order only, and the UPI ID is in
  `backend/.env`, not in the admin, so a stolen admin password can't send payments to someone else.
- **WhatsApp:** the bridge is unofficial code by others, so it runs in a process of its own and gets none of the
  shop's passwords or keys. The keys of the linked number are in `whatsapp/` next to the database: who has them can
  write as that number. They aren't in the backups, and disconnecting deletes them. Messages say only that there is
  news, with a link to the private page.
- **Instagram:** the access key of the shop's account is kept in the database, so its backups hold it too. No
  address gives it back, and disconnecting deletes it. The shop asks only Instagram and Meta with it, and takes pictures
  only from Instagram's picture servers.

## Before a real launch

These need more building or a business decision and are **not** done:

- **Card payments (PCI DSS).** With `PAYMENTS=upi` there are none. Before taking any, use the gateway's hosted payment page or hosted fields (Razorpay, Cashfree,
  etc.) so card numbers never reach this site. That keeps Veraah on the shortest questionnaire,
  **SAQ A**. Building our own card form, as the demo does, would need SAQ A-EP or more.
- **Personal data (India's DPDP Act 2023).** Orders hold name, phone, email and address. Still
  needed: a published privacy notice with a grievance contact, consent for marketing email,
  a way to see, correct and delete your data, a retention period, and breach reporting to the Data
  Protection Board. The privacy page copy is a draft awaiting legal review.
- **Accounts.** Email addresses aren't confirmed, by choice of the owner. An account shows every order
  and custom request with its address, but of those not sent while signed in to it only what was
  bought and how far it is: no name, address, phone, bill or private link (`withoutPerson` in
  `backend/src/orders.ts`, `customOrdersOf` in `backend/src/custom.ts`). Someone who signs up with
  another person's address can therefore see what they bought, and when.
- **GST.** The order receipt is not a tax invoice until it carries the seller's GSTIN and address.
