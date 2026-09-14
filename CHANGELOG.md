# Changelog

## Unreleased

- Established first-pilot requirements, sequential acceptance gates, local infrastructure and documentation baseline.

- Phase 2: added bilingual Courtyard design reference with eight responsive views, shared UI primitives, original demo imagery, browser/accessibility tests and reference screenshots. Operational and payment actions remain visibly labeled prototypes.

- Phase 3 security checkpoint: removed implicit administrator fallbacks, added role/scope tests and local operator bootstrap, integrated protected TOTP/recovery flows, added bilingual staff access with HTTP-only cookies, and corrected development/test process cleanup. Staff permissions persistence, invitations and reset/session revocation remain in progress.

## 2026-09-09 — Staff lifecycle

Added persisted hall staff scopes, audited/versioned assignments, scoped invitations and cancellation, single-use password recovery, encrypted SMTP outbox and local Mailpit. Added server-backed session expiry/revocation, credential-change detection, authentication throttling and authenticator replay protection. Connected bilingual staff/team browser flows and expanded integration/browser coverage. Moved the local API to port 29100 to preserve an unrelated service on 9100. Production payment, security-remediation and deployment gates remain open.

## Venue operations — 2026-09-09

- Added persisted bilingual venue, zones and tables, QR generation/revocation/expiry, printable cards and a connected customer scan screen.
- Added atomic replay/version protection and operational audits. Staff permission failures now return HTTP 403.
- Verified two integration scenarios and one connected multilingual/accessibility browser scenario. Phase 5 menu work follows.

## Food menu operations — 2026-09-09

- Added connected bilingual categories/items/modifiers, allergens/dietary labels, safe image upload/crop, logos, sold-out controls, service pauses, preparation estimates, weekly hours and dated closures.
- Added venue tax-policy enforcement, integer-fils price validation, and replay/version protection for menu changes.
- Verified all 14 backend integration tests, 7 connected staff/venue/menu browser scenarios, 9 domain tests, TypeScript checks and production builds.

## Guest ordering (Phase 6)

- Connected real bilingual menus, modifiers, filters and table-aware multi-vendor baskets.
- Persisted anonymous sessions, exact live quotes, optimistic/idempotent edits, consent preparation and recovery.
- Added installation manifest and privacy-preserving offline fallback.

## Paid-order orchestration (Phase 7)

- Added immutable payment attempts and atomic master/vendor orders after verified capture.
- Protected routing, transitions and retries with scoped authorization, versions, constraints and audits.
- Added a durable kitchen outbox and accessible operator routing monitor.

## Kitchen and fulfillment (Phase 8)

- Connected KDS, combined runner delivery, expiring guest tracking and printable receipts.
- Added scoped tablet heartbeat, visible offline actions, conflict recovery and foreground ready alerts.
- Added bounded operational session renewal and a local-only training-order rehearsal command.

## Phase 9 — configurable payment foundation

- Added versioned venue payment settings, credential encryption, Tap/mock adapters and live activation gates.
- Connected guest checkout, decline/retry, verified confirmation and secure tracking.
- Added durable signed-webhook inbox, payment/refund recovery, item refund reservations and bilingual admin controls.
- Tap sandbox and production launch remain externally unverified.

## Phase 10 — financial journals and daily settlement

- Added immutable balanced capture/refund/provider-fee journals, scoped vendor liabilities and cumulative refund rounding.
- Added daily report/CSV, provider-statement comparisons, finished-day locking and scheduled statement generation.
- Added a bilingual staff refund/settlement workspace and idempotent recovery for earlier confirmed orders.

## Operational checkpoint — 2026-09-10

Added service desk, audited table corrections, closed-menu vendor onboarding, refund-review inbox, notification configuration/templates/retries, kitchen notification tests and current-price reorder. Financial records remain immutable when delivery destinations change. New integration and bilingual browser scenarios verify the operational paths.

## Localization and review — 2026-09-10

Added persistent Arabic/English operational language, keyboard skip links, contrast-checked venue colors and logos, active policy publication, and snapshot-based receipts/credit records with explicit live invoice gates. Verified Arabic mobile operational screens with accessibility checks. Fixed upload-triggered development restarts and premature payment-settings fetch.

## 2026-09-10 — Hardening and local deployment rehearsal

Added production configuration/CSP/request limits, worker monitoring, privacy retention guards, secure provisioning, encrypted backup/restore/export, container images/HTTPS and security/SBOM CI. Patched dependency/runtime/base-image vulnerabilities and added native router compatibility. Fixed a connection-pool deadlock discovered under 100 concurrent guest sessions and bounded development shutdown. Verified 45 HTTP tests, 16 connected browser tests, the three-vendor load scenario, local production MFA and recovery/rollback mechanics. Public hosting, approved real payments, off-host operations and physical pilot signoff remain external gates.
