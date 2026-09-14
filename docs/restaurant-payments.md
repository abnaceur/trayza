# Restaurant-owned payments: implementation status

## Implemented

- Server quotes and cart mutations reject baskets containing multiple restaurants.
- Customer UI asks before replacing a basket when adding an item from another restaurant (English/Arabic).
- Payment configurations have an immutable restaurant scope; the database permits one active configuration per restaurant, plus a separate hall training configuration.
- Admin payment settings select the restaurant receiving funds. Restaurant collection has no automatic platform commission/service fee; invoice platform subscriptions separately.
- Tap checkout selects that restaurant's configuration. It never falls back to another restaurant or a legacy real hall merchant account.
- Payment attempts retain their original configuration and restaurant snapshot. Subsequent verification/refunds use the original account, not the current active configuration.
- Credentials and copied sandbox evidence cannot cross restaurant scope.
- Existing mock hall configuration remains a development fallback only.
- Production readiness requires active live payment configuration for every active restaurant, not merely one arbitrary hall account.
- Public restaurant availability now checks payment readiness before accepting basket items. Production never treats mock, sandbox, an unrelated restaurant, or a legacy hall merchant as a live connection.
- Restaurant-direct captures, refunds and provider-fee corrections use balanced memo accounts, not mall provider receivables or vendor payables. Historical venue accounting stays unchanged. Reports distinguish mall liabilities from direct merchant reporting and explicitly do not claim bank settlement verification.
- Public policies are configuration-scoped; basket links include that scope. An unscoped page does not select an arbitrary merchant or claim all ordering is closed.
- Restaurant invoice selection retains merchant identity, invoice approval, registration/address and live-payment checks. These software checks do not establish tax compliance; the merchant's invoice model still needs approval.
- Reordering historical multi-restaurant orders requires an explicit restaurant choice. New orders remain single-restaurant.
- Arrival-page navigation/status and checkout guidance include Arabic; release evidence accepts the `restaurant_direct` collection model.
- Mall admins can set allowed/default providers and opt into vendor self-service at `/payments`. Disabled providers cannot create or activate accounts; a provider with active accounts cannot be removed until those accounts are explicitly deactivated. Ziina may be listed in a mall policy but remains unavailable for checkout pending its integration.
- Restaurant owners can read only their account history, save credentials, validate, and deactivate when the mall enables setup. They cannot read another restaurant's configuration, use server-side secret references, approve legal/payment evidence or activate accounts. Admin review/activation remains mandatory. Versioning, password reauthentication and immutable command/audit history apply.
- `/bank-settlements` records positive bank credits allocated to reconciled statements for one live merchant. A second authorized reviewer must inspect restricted evidence and verify it. Self-review, amount mismatches and duplicate allocations are rejected. Evidence payloads are immutable; verification can be revoked with a new audited review. This is a **manual evidence workflow**, not a bank API or automatic payout integration. Subsequent debits/adjustments need provider reconciliation and operational review; the workflow does not issue transfers.
- `npm run test:deployed -- https://customer.example https://api.example` performs read-only HTTPS/security-header/readiness/panel/private-surface smoke checks. It does not replace card/wallet/refund, browser/device, load or bank acceptance tests.

Migration: `Migration20260912120000`; applied to the local development database. Existing real hall configurations are retained for historical verification/refunds, but cannot collect new restaurant checkouts. Create restaurant-scoped configurations before a real deployment.

Accounting migration: `Migration20260913120000`; applied locally. Adds memo accounts without rewriting immutable historical entries. Rollback refuses to remove accounts that have posted entries. Closed historical reports remain unchanged.

Additional local migrations: `Migration20260913130000` (mall provider policies), `Migration20260913140000` (immutable bank evidence and independent review), `Migration20260913150000` (audited verification revocation).

## Ziina: staged, not available for customer checkout

`ziina.ts` implements the documented test payment/refund requests, account identity checks, hosted redirect validation and signed event parsing. Pure protocol tests verify merchant/amount/currency isolation, status handling and HMAC checks. The adapter is intentionally not registered in the checkout provider registry, and Ziina is disabled in the admin selector.

Remaining implementation work:

1. Approved business OAuth onboarding, authenticated callback with single-use state, encrypted token storage, refresh rotation and disconnect lifecycle.
2. Register Ziina configuration/attempt/refund types and database constraints once the connection lifecycle is complete.
3. Wire provider-specific webhook registration without overwriting a merchant's existing integration without consent. Apply the provider IP allowlist at a trusted ingress as well as HMAC verification.
4. Resolve payment creation retry guarantees: the response documents `operation_id`, but the published create request schema does not expose it. Until verified, an uncertain submission must enter manual review and must not be automatically submitted again.
5. Integrate captured-time and test/live evidence with our strict confirmation workflow. The published payment response does not document a capture timestamp or echoed test flag; do not fabricate them.
6. Finish the Ziina-specific connection UI using the now-implemented mall policy and vendor setup authorization. Tap credential setup is available; OAuth onboarding is not yet wired.
7. Provider contract tests and end-to-end sandbox tests for both providers; controlled live payment/refund/bank-settlement pilot with approved accounts.
8. Complete the full CI/deployed regression and device matrix. Cart, ledger, fulfillment and order fixtures have been updated for single-restaurant checkout; historical multi-vendor arithmetic remains separately covered by domain tests. This is not evidence that every application suite or deployed scenario has passed.

## Release remains blocked

This work does not make the platform production-ready. Ziina connection lifecycle and live confirmation integration, automatic bank/provider settlement integration (if required instead of the manual evidence workflow), and the full release verification matrix remain implementation/release work. Actual merchant approval, signed-off restaurant content and invoice policies, sandbox card/wallet/refund evidence, deployed HTTPS tests, notification delivery, restore/alert rehearsals and a controlled live bank-settlement pilot require external evidence. Never replace these with mock outcomes or generated sign-offs.

Ziina's current official OAuth documentation still requires case-by-case application approval and provider-issued client credentials with a registered redirect URI. Request business accounts and only the needed scopes. Do not share the provider username/password in chat or commit them. The integration also needs confirmation of idempotent payment creation and authoritative capture/mode evidence before registration for live checkout.

No provider credentials were created, no provider was activated live, and no real payment was submitted by this implementation.

## Local verification, 13 September 2026

- 37 domain tests passed; backend/customer typechecks and lint passed.
- Customer, backend, vendor and admin production builds passed locally. Vendor/admin builds still report large-bundle warnings.
- Payment configuration/policy integration suite: 6 tests passed. Ledger suite: 5 tests passed. Independent bank review/revocation integration: 1 test passed.
- Two additional browser tests passed for vendor payment setup and the bank evidence workspace at 360/768/1440px and Arabic RTL. The bank UI test uses mocked API responses; database authorization and immutability are tested separately.
- Cart, ledger, fulfillment and accounting-helper suites: 15 tests passed.
- Restaurant-direct database accounting case: passed (capture, fee corrections, partial refund, no mall liability).
- Updated order suite: all 6 tests passed. The initial rejection fixture failure was fixed by creating a separate paid restaurant order.
- Current-price/sold-out/replay reorder regression: passed; the other operations tests were not run in that targeted invocation.
- 4 connected browser tests passed: Arabic arrival/policies at 360/768/1440px and confirmed restaurant basket replacement.
- Production preflight remains blocked by missing runtime configuration, release evidence, clean release identity, off-host backup target and recovery key. No sign-offs were generated.
- Full backend integration invocation: 21 suites passed; the operations suite failed on obsolete multi-restaurant fixture assumptions. Updated its order counts, created a separate paid restaurant order for the cross-vendor denial test, and supplied the restaurant merchant-of-record invoice setting. The complete operations suite then passed on rerun (4/4). Across that run and the corrected rerun, all 22 suites / 59 tests passed; this was not a fresh all-green single invocation after the fixture fixes.
- These are local checks, not full CI, deployed acceptance, real provider settlement or universal device coverage.

## Official protocol references

- [Tap platform onboarding](https://developers.tap.company/docs/marketplace-getting-started)
- [Ziina OAuth approval and scopes](https://docs.ziina.com/developers/oauth-2.0)
- [Ziina payment creation](https://docs.ziina.com/api-reference/payment-intent/create)
- [Ziina account identity](https://docs.ziina.com/api-reference/account/get)
- [Ziina refunds](https://docs.ziina.com/api-reference/refund/create)
- [Ziina webhook signature and ingress requirements](https://docs.ziina.com/api-reference/webhook/index)
