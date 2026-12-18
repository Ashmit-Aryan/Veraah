# Security

## Reporting a problem

Email **care@veraah.in** or use GitHub's "Report a vulnerability" on this repository. Please do not
open a public issue for a security problem. We aim to reply within 3 working days.

## What this site is today

A static storefront with mock data. There is no server, no database and no real payment. Cart,
orders and the mock sign-in live in the shopper's own browser (localStorage). Nothing here is a
security boundary: the admin passphrase and the account sign-in are demo gates only.

## Controls in place

| Area                     | Control                                                                                                                              | Where                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Scripts and styles       | Content Security Policy on every page: only this site's files and exact-hash inline scripts; no `eval`, no plugins, no foreign forms | `astro.config.mjs`, `src/lib/inline-scripts.mjs`, `e2e/security.spec.ts` |
| Framing, HTTPS, sniffing | `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP                                             | `public/_headers` (Cloudflare Pages)                                     |
| Redirects                | `?redirect=` after sign-in only accepts a path on this site                                                                          | `src/lib/redirect.ts`, `tests/account.test.ts`                           |
| Output escaping          | React and Astro escape by default; the downloadable receipt escapes every typed value; JSON-LD escapes `<`                           | `src/lib/receipt.ts`, `src/pages/products/[slug].astro`                  |
| Input validation         | Every form and every stored value is checked with Zod                                                                                | `src/lib/schemas.ts`                                                     |
| Card data                | Only the last four digits leave the card form; never stored (browser test)                                                           | `src/components/islands/CheckoutForm.tsx`, `e2e/purchase.spec.ts`        |
| Code scanning            | CodeQL on every pull request and weekly                                                                                              | `.github/workflows/codeql.yml`                                           |
| Dependencies             | `npm audit` in CI fails on high or critical; Dependabot for npm and Actions; Actions pinned to commit hashes                         | `.github/workflows/ci.yml`, `.github/dependabot.yml`                     |

## Before a real launch

These need a backend or a business decision and are **not** done:

- **Payments (PCI DSS).** Use the gateway's hosted payment page or hosted fields (Razorpay, Cashfree,
  etc.) so card numbers never reach this site. That keeps Veraah on the shortest questionnaire,
  **SAQ A**. Building our own card form, as the demo does, would need SAQ A-EP or more.
- **Personal data (India's DPDP Act 2023).** Orders hold name, phone, email and address. A real
  backend needs: a published privacy notice with a grievance contact, consent for marketing email,
  a way to see, correct and delete your data, a retention period, and breach reporting to the Data
  Protection Board. The privacy page copy is a draft awaiting legal review.
- **Accounts.** Real sign-in with hashed passwords (or a provider), rate limiting, and server-side
  access checks. The admin area must sit behind server authentication.
- **GST.** The order receipt is not a tax invoice until it carries the seller's GSTIN and address.
