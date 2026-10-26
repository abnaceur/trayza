# Trayza marketing and subscription billing

The root `/` is the English/Arabic marketing page (`?lang=ar`). The existing guest directory, including its pagination, is preserved at `/halls`; restaurant, table QR and staff routes are unchanged. `/demo` is an isolated, browser-only menu-to-kitchen simulation. Demo prices, dishes and the fictional venue are labelled illustrative. No real order or payment is submitted.

## Offers

The public catalogue is served from `/hall/public/billing-plans` through `/api/billing-plans`. Platform administrators manage it at `/subscriptions`. The initial migration seeds:

- Menu: AED 99 per location/month, or AED 990 per location/year.
- Service: AED 299 per location/month, or AED 2,990 per location/year.
- Food Halls & Groups: custom quotation.
- Optional setup from AED 499, quoted with a defined scope. Assisted trial: 14 days from restaurant readiness.

Annual values are the total billed for the year. Applicable taxes, provider fees, hardware, physical printing and custom integrations are separate. Online payments require merchant activation; each checkout is for one restaurant. Enquiries do not create subscriptions, recurring charges or feature entitlements. Onboarding remains assisted: the administrator explicitly enrolls each restaurant location and starts its trial when ready. Recurring billing is handled by Stripe after configuration.

## Enquiry flow

`POST /api/enquiries` checks the allowed origin, JSON content type and streamed body size before forwarding only to the configured private API. `POST /hall/public/enquiries` validates consent, plan, billing period, contact fields and the honeypot. The workflow stores the request in `hall_marketing_enquiry`; UUID keys with payload hashes prevent duplicate submissions on retries. Address-specific and global limits are shared through PostgreSQL. Responses contain no contact details. Submission failures preserve the form and never show a success message.

Platform administrators review requests at `/enquiries`, linked from the signed-in staff screen. Backend permission and existing session/MFA middleware protect this paginated inbox. Restaurant and venue staff cannot read it. There are no automatic outgoing emails or messages; staff follow up themselves.

The public privacy notice is at `/marketing-privacy`. The hourly `marketing-enquiry-retention` worker removes requests older than 180 days. The inbox excludes expired records even between sweeps. Keep the worker running. Existing backup retention policies also apply to copies in backups. To fulfil verified privacy requests early, administrators must remove/correct the relevant record through an authorised operational process; no anonymous deletion endpoint is exposed.

## Run and deploy

### Stripe credential settings

Platform administrators can open **Stripe billing** in the native admin panel or `/billing-settings` from the staff workspace. The English/Arabic form accepts an optional `mk_` key reference, separate sandbox `sk_test_` / `rk_test_` and live `sk_live_` / `rk_live_` API keys, and an optional `whsec_` webhook signing secret. Blank secret fields preserve existing values; changing the key reference requires a replacement API secret. Credential removal requires an explicit confirmation and removes both stored secrets without revoking the keys in Stripe. Removal is blocked while the environment has nonterminal subscriptions; rotate credentials instead.

Reads and writes require platform permission and verified MFA. Changes also require password reauthentication and a reason. Secrets are encrypted with the existing server-owned `HALL_PAYMENT_ENCRYPTION_KEY`, bound to their respective fields, and never returned to the browser. The encryption key must remain in the server environment, outside the database and admin UI. Do not rotate it without migrating existing encrypted payment credentials. API keys must not be placed in chat, source control, browser storage, or audit notes.

Deploy migrations `Migration20261021140000` and `Migration20261022010000`. Updates use optimistic version checks, serialized transactions, and idempotency keys; audit records contain no credential values. Saving credentials does not itself charge customers. No secret environment fallback is used after removal. Restaurant order-payment settings remain separate.

Focused checks: `node scripts/backend.mjs test 'subscriptions.spec.ts|stripe-billing.spec.ts'` and `npx playwright test --config playwright.billing.config.ts`. Tests use generated fictional credentials, never real Stripe keys.

### Subscription operations

`/subscriptions` is the bilingual platform/restaurant billing workspace, linked from the staff workspace and native panels. Platform administrators manage plan descriptions, immutable AED monthly/yearly prices, feature snapshots, enrollment, readiness trials, and percent/fixed coupons with eligible plans, first-purchase restrictions, expiry and redemption limits. Administrative changes require MFA, current password and a reason. Restaurant owners can use only accounts in their persisted location assignments; venue managers and kitchen/runner roles cannot change subscriptions. Plan names/descriptions and publication are shared catalogue metadata; prices, offers, customer accounts and credentials are separate per environment.

One subscription is allowed per restaurant location **per environment**. Existing restaurants retain legacy access until explicitly enrolled in the active environment. Enrollment disables legacy access; prepare the menu/team first, then start the 14-day trial. Stripe pauses trials without a payment method at expiry. Customers use the hosted billing portal to add payment methods, view invoices and resume billing. New paid subscriptions use hosted Checkout; no card data enters this application.

Upgrades use Stripe's confirmation screen with immediate proration. Downgrades use subscription schedules at renewal, preserve current access until then, and end existing discounts in the new phase. Cancellation takes effect at period end. Resume removes scheduled cancellation/plan changes; paused trials require a payment method and successful payment. A paused trial can also be canceled immediately because it has no remaining paid period. Failed renewals have a seven-day grace period anchored to the original failure, never extended by retries. Expired/unpaid accounts retain billing, existing-order fulfillment, tracking, refunds and financial history; menu mutations, new ordering and location operational analytics require the respective entitlement. Platform/venue aggregate reporting remains available for operational oversight. Current subscriptions retain their price/features after catalogue edits until they change plans.

The server selects the entitlement environment using `HALL_BILLING_MODE` (`live` by default in production, `sandbox` in development). The browser cannot select the environment used for restaurant access. Configure the same value on API and workers. Prices are tax-exclusive; configure Stripe Tax and set `HALL_BILLING_AUTOMATIC_TAX=true` only when tax collection is ready.

### Stripe activation and recovery

1. Rotate any credential previously shared in chat. In `/billing-settings`, choose Sandbox and save a new test API key. A restricted key needs read/write access for Products, Prices, Customers, Checkout Sessions, Subscriptions, Subscription Schedules, Coupons, Promotion Codes and Billing Portal, plus invoice read access. The optional `mk_` reference is descriptive; authentication uses the secret API key.
2. Register an account webhook in Stripe Workbench at `https://<HALL_API_HOST>/hall/billing/webhooks/sandbox`; use `/live` for live credentials. Set the endpoint API version to **2026-09-30.endive** (the pinned official `stripe@23.0.0` SDK version). Subscribe to `customer.subscription.*`, `invoice.*`, `checkout.session.*`, and `subscription_schedule.*`. Save its `whsec_` secret in the matching environment. Configure both API and worker with `HALL_PAYMENT_ENCRYPTION_KEY` and the exact HTTPS `HALL_WEB_ORIGIN` used for customer return URLs. Deploy the updated Caddy callback allowlist, and the marketing `/api/billing-plans` allowlist when using a separate marketing host.
3. In Plans, sync prices to Stripe. Enroll a test location, start a readiness trial or open Checkout, and use Stripe's test payment methods. Verify payment success, authentication-required/failed payments, trial expiry, renewal recovery, plan changes, cancellation and invoices in the real sandbox before enabling live billing. A successful browser return never grants access on its own.
4. Configure Stripe Billing's customer emails, retry policy, invoice branding and tax settings in Stripe. Keep unpaid subscriptions in `past_due` for at least the agreed seven-day grace before Stripe marks them unpaid/canceled. Email delivery and payment retry behavior are owned by Stripe, not an additional mail service in this app. Repeat configuration for live mode; do not copy test Stripe IDs into live records.

Signed webhooks are durably queued before acknowledging delivery. The `hall-billing-reconciliation` job runs every minute, retries pending work with backoff and fetches current subscriptions/invoices from Stripe. Older events cannot overwrite newer state. A five-minute reconciliation sweep covers missed callbacks. The job must run on the existing worker service; monitor its observed-job failures and Billing Activity/synchronization errors.

Billing mutations use durable command records, stable Stripe idempotency keys and per-resource locks. Pending requests can be retried with the same key and details. Automatic retries stop before Stripe's 24-hour idempotency retention boundary; the command moves to Review and blocks new changes on that resource. A platform administrator must inspect the operation in Stripe, resolve any incomplete changes there, then use **Resolve after Stripe review** with password and a reason. This closes the retry record without undoing charges or subscriptions. Sync the location before attempting another operation. Do not blindly repeat an ambiguous operation with a new key. Original actors can retry their pending commands from Activity; the worker also retries automatically.

Integration tests use a disposable PostgreSQL database and an in-memory Stripe adapter, with real Stripe webhook signatures and HTTP raw-body verification. Browser tests mock billing responses and cover both languages, mobile sizing, administrative confirmation and retry keys. These checks do not constitute a real Stripe sandbox payment test. No real API key is embedded in fixtures or source.

Use the pinned Node 24 runtime and existing local setup:

```sh
npm run dev:infra
npm run db:migrate
npm run dev:full
```

Open `http://127.0.0.1:3100`. The demo QR uses `HALL_MARKETING_ORIGIN`, then `HALL_WEB_ORIGIN`, then the development loopback origin. For scanning from a phone, configure a reachable HTTPS origin; loopback QR links work only on the same device.

This subscription release adds a pinned Stripe SDK dependency: rebuild the full backend image using `infra/Dockerfile.backend`, rather than reusing the old dependency overlay. Deploy the API and web builds together and run migration `Migration20261021120000` before accepting enquiries. Keep `HALL_API_URL` private. Set the exact `HALL_WEB_ORIGIN` and optionally `HALL_MARKETING_ORIGIN=https://trayza.tech` in the web runtime. No trailing slash. The latter controls marketing canonical URLs, the QR destination and the additional allowed enquiry origin.

For separate domains, point `trayza.tech` to the existing edge and mount `infra/Caddyfile.marketing` at `/etc/caddy/Caddyfile.marketing` in the edge container. Add `import /etc/caddy/Caddyfile.marketing` to the configured Caddyfile and supply `HALL_MARKETING_HOST=trayza.tech` and `HALL_WEB_ORIGIN=https://app.trayza.tech` to Caddy. It serves marketing routes through the same web image and redirects other paths to the application host. Production uses equivalent routing in `/opt/production/trayza/Caddyfile`, behind the existing HTTPS ingress; `www.trayza.tech` redirects to `trayza.tech`. No DNS change was needed for the release below.

The landing page opts into indexing; private application pages retain the root layout's no-index defaults. The existing approved fictional food photograph is resized to WebP for the marketing preview; the menu-to-kitchen mockup is explicitly labelled illustrative.

## Checks

```sh
npm run typecheck:customer
npm run typecheck
npm run build:customer
node scripts/backend.mjs test marketing-enquiry.spec.ts
npx playwright test --config playwright.marketing.config.ts
```

The focused browser suite covers monthly/annual selection, retained plan details, failed/successful submission and retry keys, the isolated demo, English/Arabic layouts at 360/768/1440px, accessibility, and proxy rejection. Backend tests cover actual persistence/concurrency, validation, rate limits, inbox permission/pagination and retention. Browser suite success responses are mocked; backend integration tests use a disposable PostgreSQL database. A separate local browser smoke also submitted through the real Next proxy and API, verified the PostgreSQL row, then removed its fictional fixture.

## Local subscription verification — 22 October 2026

At local verification, the subscription release was not yet deployed. Migration `Migration20261022010000` was applied to the local development database. Across the focused suites, 27 backend integration checks and 14 browser checks passed, covering subscriptions, credential settings, enquiry pricing/intake and existing cashier order handling. Backend/customer type checks, targeted lint, and backend, customer, admin and vendor production builds passed. Real Stripe calls were mocked; real webhook signature verification and the HTTP raw-body path were tested. A rotated sandbox key, registered webhook and a real sandbox payment exercise remain activation prerequisites.

## Production billing release — 22 October 2026

Stripe settings are available at https://app.trayza.tech/billing-settings. The previous production image did not contain this route and returned 404 regardless of the signed-in account. The API, worker and customer web application now run the billing release. Platform administrator permission, MFA and password reauthentication remain required for credential changes.

- Backend image: `trayza-backend:billing-20261022-r1` (`sha256:53e3a63682adefdce2b1c3359e6eda3fd5b604e79d5cc968c8bb6edfd8eec097`). Web image: `trayza-web:billing-20261022-r1` (`sha256:39cc53955b2e7097dded6c19a638f268f193e15a566be6e52ee996926619ce03`).
- An encrypted database/assets backup passed a restore drill before production migrations `Migration20261021140000` and `Migration20261022010000` were applied. No Stripe credentials were entered by the deployment.
- The production edge permits signed billing callbacks at `/hall/billing/webhooks/*` on the API host and `/api/billing-plans` on the marketing host.
- Both production image builds, 27 backend integration checks, nine billing browser checks and all eight deployment smoke checks passed. The live billing page returned 200, rendered in Chromium without JavaScript errors and denied anonymous settings access. The billing reconciliation worker reported zero failures. Real Stripe payment acceptance remains untested.
- Image scans found no new findings compared with the preceding deployment. Existing findings remain: web three Medium; backend one Critical, 20 High, 20 Medium and two Low. The scanned backend filesystem matches the final release image.
- Evidence and the deployment script are under `/opt/production/trayza/billing-release/`. Rollback uses `/etc/trayza/compose.pre-billing.env` and `billing-release/Caddyfile.before`, retaining the additive billing tables.

## Production release — 21 October 2026

Published at https://trayza.tech with `/demo` and `/marketing-privacy`. Staff, the enquiry inbox and restaurant routes redirect to https://app.trayza.tech. The application host also serves the new landing page at `/`; its restaurant directory is `/halls`.

- Web image: `trayza-web:marketing-20261021-r1` (`sha256:6160f7baf6f740291b3b44e587fb87629fbf0eef59e0200f7996500a3d439842`).
- API and worker image: `trayza-backend:marketing-20261021-r1` (`sha256:ca2631ac43283fd0ceba53102d9f4d40b037964e9563d601cb4142d1e026f09f`). The backend adds only the six marketing files to the previous immutable runtime.
- Migration `Migration20261021120000` applied before switching services. `HALL_MARKETING_ORIGIN=https://trayza.tech`; `HALL_WEB_ORIGIN=https://app.trayza.tech`.
- Customer/backend type checks, targeted lint, both production builds, five browser tests and five backend integration tests passed. The built preview passed English/Arabic pricing and demo checks plus existing restaurant navigation checks at 320/390/700/1440px.
- Live browser verification passed. A real form submission returned HTTP 202 and persisted the annual Service selection; a retry kept a single row. Foreign origins and anonymous inbox access were rejected. The synthetic enquiry was deleted after verification. All eight deployed smoke checks passed.
- An encrypted production database/assets backup passed a restore drill before migration. Rollback configuration is in `/etc/trayza/pre-marketing-compose.env`, `/etc/trayza/pre-marketing-web.env`, and `/opt/production/trayza/marketing-release/Caddyfile.before`. Application rollback can retain the additive enquiry table.
- Image scans: web has three Medium findings and no new findings. Backend has one Critical, 21 High, 20 Medium and two Low findings in unchanged dependency layers. Eight advisories are newly reported compared with the earlier scan; no dependency changes were introduced. These inherited findings remain open.

Host evidence, screenshots, verification scripts and security details are under `/opt/production/trayza/marketing-release/`; the release record is `/opt/production/trayza/marketing-release.json`. Subscription billing remains assisted; publishing this release does not enable recurring charges.


## Self-service restaurant subscriptions

The homepage’s Subscribe links open `/subscribe` with the chosen package and monthly/yearly period. A new owner supplies their name, restaurant name, email and password, accepts the displayed recurring billing details, and is signed in as a Mercur member. The native seller/member workflow creates the owner; scoped vendor and venue assignments cover only the new restaurant. The venue and menu start closed.

Signup is throttled and resumable using a UUID retained in browser session storage. Passwords go directly to the authentication provider and are excluded from stored workflow inputs, billing commands and audit data. The additive `Migration20261022120000` stores provisioning progress. Pending billing accounts are reserved in both environments, so a sandbox signup cannot inherit unrestricted live access from the legacy-location exemption.

The server selects the signup environment via `HALL_BILLING_MODE`. Both API and webhook credentials must be configured before public signup is enabled. Stripe Checkout returns to `/subscribe`; the page synchronizes and polls the server. A return URL never grants entitlements. The subscription workspace provides invoices, payment-method management, plan changes and cancellation. Existing owners can enroll only their assigned locations; the billing email comes from their authenticated account.

Package cards and the signup summary show detailed inclusions and exclusions. Menu editing, image uploads and publication require the menu entitlement. New orders require ordering; historical order completion and payment records remain accessible. Operational analytics require reporting for both restaurant and venue-wide requests (platform administrators retain their administrative scope). The menu workspace, staff hub and reporting panel show subscription or upgrade prompts. Closing service or marking an item unavailable remains possible after expiry.

New browser checks cover public Subscribe links, annual package persistence, signup/login/Checkout, cancellation, payment confirmation, missing webhook readiness and Arabic mobile accessibility. Integration checks cover actual native signup/login, duplicate and changed retries, isolation, both-environment locks, existing-owner enrollment and server restrictions.


## Production self-service release — 22 October 2026

Deployed at https://trayza.tech and https://app.trayza.tech/subscribe. API and workers use `HALL_BILLING_MODE=sandbox`, matching the owner-provided sandbox key. The missing sandbox webhook was registered at `https://api.trayza.tech/hall/billing/webhooks/sandbox`, API version `2026-09-30.endive`; its secret is encrypted in the existing configuration store. Live credentials were not configured, and no real money was charged. To take live payments, configure both live API and webhook credentials at `/billing-settings`, then switch API and worker billing mode to live. Sandbox purchases never grant live entitlements.

- Backend: `trayza-backend:subscribe-20261022-r2` (`sha256:d2975f79a55d2a05a8de76854ff64e0caea813f7a3ac4b460fc7810b42c38fbf`). Web: `trayza-web:subscribe-20261022-r1` (`sha256:3054e756d7884954340630d40bc448f897d2db8591f02175ee1ec74488b2f9c7`). Backend manifests were compared with the preceding build and are unchanged; compiled code was overlaid on the immutable dependency image.
- Encrypted production backup and restore drill passed before `Migration20261022120000`; restored financial journals were balanced. Both builds, backend/web type checks, targeted lint, 19 subscription integration tests, six Stripe configuration tests, 20 browser checks and eight deployed smoke checks passed. The final backend suite includes actual HTTP assertions that subscription/signup errors retain their safe codes.
- Real hosted Stripe sandbox acceptance passed through the public homepage, new owner signup/login, Checkout card entry, payment return, server confirmation, AED 99 paid invoice, Menu workspace activation, denial of restaurant and venue-wide reporting, Stripe billing portal and period-end cancellation with retained paid access. Ending the test subscription revoked all features and showed the activation prompt. A fresh Checkout session after cancellation verified fixed AED pricing with adaptive currency conversion disabled.
- Stripe delivered `checkout.session.completed`, `customer.subscription.created`, `invoice.finalized` and `invoice.paid`; the worker processed all four without retries. The isolated test restaurant was closed throughout acceptance and archived after testing; the test subscription was canceled and remaining Checkout expired. Existing restaurant orders and billing were not changed. Legacy locations still require explicit enrollment before subscription restrictions apply.
- Exact-image vulnerability scans report no new findings compared with the previous release. Existing dependency findings remain recorded in `security-summary.json`.
- Evidence, screenshots and scripts: `/opt/production/trayza/subscribe-release/`. Rollback: restore `/etc/trayza/pre-subscribe-compose.env`, `pre-subscribe-backend.env` and `pre-subscribe-migration.env` to their respective active filenames, then recreate API/worker/web with Compose and verify health. Retain the additive signup table and existing billing data. The sandbox webhook can remain configured across application rollback.

## Plan-card offer badges — 22 October 2026

Deployed web image `trayza-web:offer-badges-20261022-r1` (`sha256:6fc6605082a052f7be17477afa3f30ddd0ba7e4742e1aff164e4d00b4714b5cb`) to both public domains. Active offers with **Show on pricing page** enabled now display percentage or fixed-AED discount badges on eligible plan cards, alongside the promotion code, duration and first-purchase restriction. English and Arabic, monthly and yearly views are supported. Listed plan prices remain the base prices; customers redeem the code at checkout.

Seven local browser checks, customer type checking, targeted lint and the production build passed. The deployed application passed eight smoke checks and browser checks on both hosts at 390 and 1440 pixels in both languages, with no pricing-section accessibility violations. Badge verification used browser-only offer fixtures. No billing configuration changed: TRAYZA75 remains an unactivated draft and the running catalogue remains in sandbox mode. The image scan has the same three Medium findings as the prior image, with no new findings.

Release evidence is under `/opt/production/trayza/offer-badges-release/`. The previous web image is `trayza-web:subscribe-20261022-r1`; rollback configuration is `/etc/trayza/compose.pre-offer-badges.env`. Restore that Compose environment file and recreate only `web` with `up -d --no-deps --wait web` using the production Compose manifest. No database migration was required.

## TRAYZA75 activation — 23 October 2026

Activated and published the existing TRAYZA75 draft in the deployed **sandbox** catalogue for Menu and Service. The coupon gives 75% off every invoice, applies to monthly and annual prices, is not limited to first purchases, and permits up to 100,000 redemptions before 1 January 2027 UTC. Customers must redeem `TRAYZA75` at checkout. Existing subscriptions are not automatically discounted. Live billing remains unconfigured.

Stripe required shortening the English coupon title to `75% off Menu and Service` (40-character limit); all discount terms were preserved. Activation reused the application's billing action with catalogue locks, a completed command record and an explicit operator audit entry. Stripe confirmed the active sandbox promotion, valid 75% forever coupon and restriction to the Menu and Service products. Browser checks verified actual offer badges and code on both public hosts in English and Arabic, for monthly and yearly views. Evidence and the idempotent activation script are under `/opt/production/trayza/trayza75-activation/`. No application deployment was needed.

## Persistent subscription discounts — 23 October 2026

Deployed `trayza-backend:offer-flow-20261023-r1` and `trayza-web:offer-flow-20261023-r1`. `/subscribe` now automatically selects an eligible published offer and displays a server-calculated quote before signup and payment. TRAYZA75 produces AED 24.75/month or AED 247.50/year for Menu, and AED 74.75/month or AED 747.50/year for Service, before applicable taxes. The offer persists through sign-in, refresh, plan/period changes, signup and Stripe return/cancellation URLs. Payment confirmation displays the server's actual paid invoice amount.

Public quotes accept only plan, period and optional promotion code; the server chooses the active environment. Authenticated quotes verify account ownership before looking up its Stripe customer. The server validates current published prices, offer dates and eligible plans, provider mode and coupon terms, redemption limits, product restrictions, minimum amounts and first-purchase eligibility. Stripe invoice previews calculate the discount in minor units. Signup and Checkout revalidate quote fingerprints, including completed-command retries; stale or invalid offers block continuation. Checkout sessions whose subtotal or discount differs from the quote are expired. Clients cannot supply monetary amounts, and return URLs never grant access.

Validation: 22 backend integration checks, seven browser checks, targeted lint, backend type checking and both production builds passed. All eight deployment smoke checks passed. Deployed checks verified all four prices, refresh persistence, invalid-code blocking, rejected client amounts/environment overrides and Arabic mobile layout. A real hosted **sandbox** payment verified Service monthly at AED 74.75 from signup through Stripe Checkout, the paid invoice and the confirmation page. The next-invoice preview also showed AED 74.75 with AED 224.25 discounted. The isolated closed test restaurant was archived, its subscription canceled and its sessions revoked after acceptance. No real money was charged; billing remains in sandbox mode.

Evidence, screenshots, acceptance and rollback scripts are under `/opt/production/trayza/offer-flow-release/`. Rollback restores `/etc/trayza/compose.pre-offer-flow.env` to `/etc/trayza/compose.env` and recreates `api`, `worker` and `web` with the production Compose manifest. No database migration or billing-configuration change was required.
