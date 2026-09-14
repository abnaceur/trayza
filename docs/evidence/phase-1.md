# Phase 1 foundation evidence

Executed locally 2026-09-09. Not a production or real-gateway acceptance report.

| Check | Result |
|---|---|
| Isolated PostgreSQL/Redis Compose health | Passed |
| Mercur migrations and links | Passed with Medusa 2.18.0 |
| Four fictional kitchen seed in AED | Passed |
| Exact-money unit tests | 4 passed, including 1,000 residual allocation cases and 103 sequential refunds |
| API TypeScript and shared domain TypeScript | Passed |
| Backend production artifact compilation | Passed, 18.73 seconds; does not build all application UIs |
| PostgreSQL HTTP suite | 2 suites / 2 tests passed, 60.42 seconds |
| Unpaid completion | Rejected with PAYMENT_NOT_CONFIRMED; zero order groups |
| Trusted mock capture | AED 88, one payment across three vendors |
| Splitting | One group, three orders, one correct item/vendor, aggregate AED 88 |
| Sequential and concurrent replay | Same group ID, exactly three orders |
| Vendor access | Own order/menu accessible, foreign order/menu/edit denied, forged seller context denied without order data |
| Partial refund extension | AED 28 refunded against shared capture; AED 60 remaining |
| Pinned checkout patch reapplication | Passed using patch-package --error-on-fail |
| API health | HTTP 200, http://localhost:9100/health |

## Boundaries of this proof

The test invokes Medusa's deterministic system payment provider from trusted server code. It does not test Tap sandbox, signed webhooks, a public guest payment flow, automatic payouts or KDS delivery. Refund attribution and an append-only persisted settlement ledger remain Phase 10; only the provider refund extension and pure journal arithmetic are proven here. Local event bus and in-memory locking still need production Redis/outbox replacement and database uniqueness in Phase 7. No production URL or release approval exists.

## Foundation decision

Proceed with the pinned Mercur/Medusa foundation and explicitly owned food-hall modules. Do not upgrade Mercur or remove its one-line replay patch until the entire regression suite passes. The generic vendor APIs require private-menu guards and safe financial projections; only the tested reads/edits are accepted so far. Native exact-decimal commerce values require explicit boundary conversion; project financial records use integer fils. Broader financial storage policy and transaction constraints are a Phase 7/10 design gate, not assumed solved by the framework.
