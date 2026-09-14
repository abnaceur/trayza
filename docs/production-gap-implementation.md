# Production gap implementation

Implementation in progress. This is not a launch approval.

## Code work

- [x] Include researched data in customer image; fresh image build passed.
- [x] Separate design-only and backend-connected browser jobs, with explicit seeds/services.
- [x] Replace hard-coded pilot capacity with configurable limits.
- [x] Add replay-safe, platform-authorized draft hall creation.
- [x] Add native admin hall workspace and scoped operational links.
- [x] Add generic customer hall/restaurant routes and database-driven discovery.
- [x] Add summary/vendor-scoped catalog requests and indexed in-memory lookups.
- [x] Share native panel sessions with the web workspace on a common host; vendor scope verified.
- [x] Fix native sidebar accessible names and admin reset-link contrast.
- [x] Add shared hall error/retry UI. Do not introduce streamed loading boundaries that mask HTTP 404s.
- [x] Build edge image containing native panels and validate restricted same-origin backend proxy configuration (deployed HTTPS acceptance remains outstanding).
- [x] Implement independent restaurant approval and imported-reference review workflow; imported item replay, stale edits and vendor isolation covered by integration tests.
- [x] Allow MFA-verified platform administrators to configure unpublished halls while preventing draft ordering.
- [ ] Complete unified navigation/localization and responsive state coverage.
- [x] Add fail-closed production-readiness evidence checks (`npm run check:production`).
- [ ] Verify deployed production topology and release evidence.
- [ ] Run complete integration/connected/browser/security verification after final changes.

## External decisions and evidence

- Restaurant/branch menu, pricing, VAT, options, allergen and Arabic approval.
- Authorization to use restaurant logos and food photographs.
- Real restaurant accounts, devices and QR/table placement.
- Merchant activation and card/wallet/refund/reconciliation acceptance.
- Payout operating model: manual mall settlement or provider-managed split payouts (question sent).
- Production domain, hosting, secrets, notification providers, remote CI/registry access.
- Production restore, real-device accessibility, staff training and launch-owner sign-off.

None of these external items may be inferred from local demo data. Research halls remain closed.

## Verification checkpoint — 11 September 2026

- 18 domain tests passed; customer/backend type checks and root lint passed.
- Updated native vendor and admin production builds passed; upstream bundle-size warnings remain.
- Production dependency audits reported zero vulnerabilities for root and backend dependency trees. This is not a penetration test or container scan.
- Imported-reference integration passed. The operations capacity regression now explicitly configures a five-vendor limit, and its rerun passed; the default remains uncapped.
- All six targeted integration tests passed across operations, imported-menu review and multi-hall onboarding.
- Expanded vendor Arabic/RTL browser check passed at 320, 768 and 1440 pixels, with no serious/critical axe violations; native-session handoff and cross-hall rejection passed.
- Full connected rerun: 25 passed, including mock payment → vendor preparation → collection → customer tracking.
- Full backend run: 18 suites passed; the operations suite initially failed its obsolete implicit-capacity assertion (47/48 tests passed). After making its configured limit explicit, all three targeted suites passed (6/6 tests), including operations. A single clean full-suite rerun after that test correction remains desirable for release CI.
- Production preflight correctly rejected the local environment without production configuration, release evidence, a committed release and off-host recovery configuration.
