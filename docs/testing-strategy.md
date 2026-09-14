# Testing Strategy

Status: implementation plan, evidence pending.

Use unit tests for financial/state/permission invariants; PostgreSQL integration for transactions/outbox/idempotency; Playwright for three-vendor QR-to-refund flows and adversarial vendor access; visual/axe/RTL checks; load and restart/restore tests before release. Never substitute mocks for claims about real provider sandbox behavior. Baseline checks only verify project records.

Staff lifecycle tests use real PostgreSQL and local Mailpit SMTP. API tests cover scoped grants, revocation/version conflicts, native credential rotation, consumed/cancelled/expired links, revoked inviter authority, throttling and MFA replay. Browser tests exercise real invitation acceptance and password recovery with trace/video/screenshot capture disabled around credentials. Mail delivery is asynchronous; tests observe a delivered message and allow the configured retry interval. Pure UI mocks are used only for isolated MFA form states and never as evidence of authentication or email delivery.

Guest cart HTTP scenarios live in `integration-tests/http/cart.spec.ts`; run `npm run test:integration -- cart`. The connected browser flow is `tests/staff/guest.spec.ts` (included in `npm run test:staff`); it uses the local venue account only to find a printed QR, then exercises anonymous guest ordering. The browser suite never records credentials in traces or screenshots.

Phase 9 tests exercise the actual raw webhook HTTP endpoint, idempotent provider configuration, credential redaction, owned guest payment flow and concurrent refund reservation. Tap-specific tests inject transport; they do not substitute for sandbox merchant verification. Phase 10 exercises database commit-time ledger constraints, cumulative commission/VAT reversal, fee corrections, scope isolation and statement locking. Connected staff browser tests complete the guest payment/retry flow and a vendor-item refund/CSV export with Arabic accessibility checks.
