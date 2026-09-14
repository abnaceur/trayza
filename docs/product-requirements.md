# Product requirements — first pilot

Source: owner-supplied “Unified Food Hall Ordering SaaS — End-to-End Codex Development Contract and Pilot Roadmap”, received 2026-09-09. The supplied 28-section contract remains authoritative; this is its implementation index, not a scope reduction.

One UAE food hall; 3–5 vendors; 20–40 table/zone QR codes; English and Arabic RTL; AED integer minor units; timestamps stored UTC, displayed Asia/Dubai. Guest ordering without accounts. Delivery to table or counter pickup. Kitchen tablets replace POS integrations.

## Required feature inventory

| ID | Scope | Required capabilities | Phase |
|---|---|---|---|
| G01 | Guest entry | Secure QR resolution, language suggestion/switch, branding, vendor logos, open/busy/closed, ETA, recovery, revoked QR states | 4,6,12 |
| G02 | Discovery | Vendors, cuisine/search/category/allergen/dietary filters, bilingual items, local licensed images, prices, availability | 5,6 |
| G03 | Basket | Required/optional modifier min/max, quantities, item notes, multi-vendor grouping, availability revalidation, persistent anonymous basket | 5,6 |
| G04 | Checkout | VAT/fee/vendor totals, ETA differences, common fulfillment capability, optional contact, terms/privacy/refund summary, one hosted payment, failure/cancel/retry | 6,9 |
| G05 | Tracking | Order number, secure non-enumerable token, per-vendor progress/pickup point, receipt/invoice, ready notifications, reorder at current prices | 8,10,12 |
| V01 | Catalog | Vendor-scoped profile/category/item CRUD, bilingual copy, image upload/crop/optimization, VAT/prices, allergens/diet, modifier groups | 5 |
| V02 | Operations | Hours/exceptions, sold out, pause/reason/resume, preparation estimates, fulfillment modes, pickup instructions, device test, staff roles | 3,5,8 |
| V03 | Vendor finance | History, sales/refunds/fees/commission/net, statements/exports, cancellation/refund request | 10,11 |
| K01 | Kitchen | Secure tablet PWA, vendor-only queues, visual/audio notification, ticket age/table/items/modifiers/notes, accept/reject reason, guarded progress, ETA, late flags | 8 |
| K02 | Resilience | Authoritative open-ticket synchronization, reconnect, deduplication, connectivity, heartbeat, sold-out/pause shortcuts, optional documented browser printing | 8,13 |
| R01 | Runner | Ready orders, pickup/table/age, atomic claim, combined table delivery, delivery confirmation, report exception | 8 |
| O01 | Setup | Venue profile/hours/VAT/branding, vendors/invitations/suspension/order priority/contracts, zones/tables, random QR generate/revoke/regenerate/bulk print/scan diagnostics | 3,4,5,11 |
| O02 | Live operations | All orders, filters/search, reason-required intervention/correction/rerouting, cancellation and full/vendor/item refunds, audited actions | 7,10,11 |
| O03 | Finance | Commission/fixed-fee overrides, service fees, provider fee allocation, daily settlement locking/CSV, payment-versus-balance reconciliation, unmatched payments | 9,10 |
| O04 | Analytics | GMV, captures/refunds, fees/net, orders/AOV, multi-vendor share/vendors per order, scan/pay/ack/prep/delivery times, routing/payment success, intervention/rejection, hourly demand | 11 |
| O05 | Administration | Staff permissions, audit viewer, pilot flags, configuration health/go-live gates | 3,11 |
| P01 | Platform | Venue lifecycle, support diagnostics, global defaults/flags, adapter availability, notification templates, failed jobs/webhooks, health, restricted read-only time-bound auditor | 3,11 |
| I01 | Identity | Login/invitation/reset/session lifecycle, role/tenant enforcement, privileged MFA, secure cookies/CSRF/rate limits, explicit audited support elevation | 3,13 |
| PAY01 | Adapter | Mock plus real UAE provider; validate/create/session/verify/webhook/capture/cancel/refund/status/settlement/health capability contract, extension template | 9 |
| PAY02 | Admin configuration | Provider/test-live/merchant/public ID/secret status/webhook/methods/wallet approval/capture/currency/timeout/retries/refund roles/MoR/settlement/fees/VAT/schedule | 9 |
| PAY03 | Safety | Encrypted write-only versioned secrets, reauthentication, redacted audit/logging, historical config retention, live activation requires evidence and approved onboarding | 9,13 |
| FIN01 | Ledger | Immutable balanced minor-unit postings, deterministic rounding and fee snapshots, refund compensations, provider references, period locking, exact reconciliation and CSV | 10 |
| REL01 | Reliability | Verified payment before order creation, immutable checkout snapshot, duplicate charge/order prevention, idempotency payload binding, DB constraints/concurrency, outbox/retries/dead letters | 7,9,13 |
| N01 | Notifications | Browser updates, email/SMS adapter, receipt/confirmation/rejection/ready/refund/invite/offline events, retries independent from payment state | 8,11 |
| UX01 | Design | Research, journey maps, wireframes, responsive references, semantic tokens and shared components, full states, WCAG 2.2 AA, RTL, keyboard, reduced motion, visual regression | 2,12 |
| SEC01 | Security/privacy | Threat model, OWASP controls, safe uploads, guest token expiry, webhook verification/replay, startup validation, scanning/SBOM, data minimization/retention/processor notice | 13 |
| OPS01 | Operations | Structured correlation logs, error/queue/device/payment alerts, health/metrics/external uptime, encrypted backup and observed restore, support guides | 13,14 |
| DEP01 | Delivery | Docker/HTTPS/private DB, local/test/staging/production, CI checks/scans/E2E/migrations, versioned deployment/rollback, runbooks, training and first-service rehearsal | 0,14,15 |
| QA01 | Validation | Unit/integration/E2E/visual/axe/keyboard/RTL, 100 guests + 20 checkouts/min + 100 live connections + 500 items, failure/restart recovery | all |
| SEED01 | Demonstration | Fictional venue, four cuisines, 30 tables/two zones, bilingual modifiers/allergens/hours/sold-out item, roles and lifecycle samples, production rejects demo credentials | 1,5,14 |

## Financial and state invariants

No fulfillable master/vendor order exists before verified payment. A checkout attempt may exist before payment; DRAFT/AWAITING_PAYMENT are checkout lifecycle states. Financial status and fulfillment status are separate projections so a post-delivery partial refund does not erase delivery history. One master order per successful checkout, one vendor order per represented vendor, one immutable payment reference; guest return redirects cannot confirm payment. Never automatically retry an ambiguous charge without retrieving its status.

Preserve the contract's master/vendor state labels in documented projections and validate every command server-side with actor, version, timestamp and reason where required. All mutable records have concurrency and audit controls; ledger corrections append compensations.

## Exclusions

Native apps, kiosks, delivery drivers, reservations, full POS replacement/integrations, recipe inventory, accounting integrations, advanced CRM/loyalty/gift cards/promotions, AI, multi-country/multiple production venues/franchises, subscription automation and marketing are deferred. Platform venue boundaries exist but only one active venue is permitted in the pilot. No silent scope changes.

## Acceptance scenario

Table 12 → Arabic/English switch without loss → burger/modifiers A + drink B + dessert C → one basket/payment → exactly one parent and three isolated kitchen orders → B ready independently → all ready → one runner claim/table delivery → accurate operator balances → dessert-only refund → exact reconciliation → replay webhook with no duplicate → attributed audit history. Run without manual database changes.

Targets: routing ≥99%; reconciliation AED 0; median scan-to-pay <3 minutes; median acknowledgement <60 seconds; technical payment success ≥95% excluding issuer declines; multi-vendor ≥15%; staff corrections <3%; service-window uptime ≥99.5%. Targets are not results.

## Local completion and external acceptance

The feature inventory is implemented through the phase evidence linked in [the roadmap](roadmap.md), with the following acceptance boundaries. This table does not waive any owner requirement.

| IDs | Local evidence | Remaining acceptance |
|---|---|---|
| G01–G05, V01–V03, K01–K02, R01 | Phases 4–12; guest/kitchen/menu/refund browser and HTTP suites | Real menu content, installed QR/tablet/printing checks, physical staff/Arabic review; provider and notification activation |
| O01–O05, P01, I01 | Phases 3–12; operations/access/finance tests; production MFA provisioning | Real staff/venue configuration, owner support/privacy policies |
| PAY01–PAY03, FIN01, REL01 | Phases 7–10/13; verified mock and Tap contract adapter, replay/refund/ledger/concurrency tests | Approved sandbox/live provider proof, invoice/settlement decisions and real provider/bank reconciliation |
| N01, SEC01, OPS01 | Phases 11–14; local delivery/alerts, security scans, backup/restore | Approved sender/external monitoring/off-host replication and retention policy |
| UX01, QA01, SEED01 | Phases 2/12–14; responsive EN/AR, axe/keyboard, 45 HTTP + 28 browser tests and capacity rehearsal | Physical devices/assistive technology, actual venue acceptance, replace fictional data for live launch |
| DEP01 | Phase 14 local production-mode containers/HTTPS/rollback and CI definitions | Public hosting/DNS, remote CI/registry, real provider staging and Phase 15 launch signoff |
