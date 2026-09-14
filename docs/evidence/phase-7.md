# Phase 7 — payment-confirmed orders and durable routing

Status: verified locally, 2026-09-09.

Implemented authoritative Hall master/vendor orders linked to immutable guest checkout snapshots. A checkout attempt locks the basket but creates no order. The confirmation workflow takes only the attempt ID and obtains evidence from the configured server adapter; callers cannot submit a captured flag. The initial deterministic provider exists for internal test/local simulation only. Real provider configuration and hosted checkout are the Phase 9 dependency.

PostgreSQL locks and uniqueness constraints protect active attempts, cart/master identity, provider references, master/vendor identity and kitchen tickets. The captured attempt, master order, vendor orders, audit entries and routing outbox are committed atomically. Database guards reject unpaid master insertion and changes to monetary/order snapshots. Audits are append-only. Browser return/refresh does not confirm a payment.

A bounded outbox workflow locks queued events with SKIP LOCKED, inserts scoped tickets idempotently, retries with exponential backoff and retains a visible failed event after eight attempts. A minute scheduler provides recovery; immediate dispatch is invoked by the later payment request path. The kitchen read API returns only a vendor's own items/modifiers/notes and strips guest contact and financial fields. Versioned/idempotent state commands enforce kitchen and runner permissions; rejection/cancellation records a refund request without claiming money was refunded.

ADR 0007 resolves the relationship with the native generic commerce spike. The food-order model is authoritative; no duplicate native financial order is created.

Six PostgreSQL integration scenarios pass (45.146 seconds), including a real trigger-induced transaction rollback, concurrent replay, mismatched payment, exhausted routing retries/manual retry, kitchen scope/state guards and failed-payment consent reset. Eleven domain tests pass. Backend type checking and both production builds pass (backend 15.54 seconds). Three connected browser scenarios pass (39.3 seconds): guest ordering regression, routing monitor access/Arabic axe, and QR rotation/EN-AR arrival. Baseline/whitespace checks pass. Live payments, KDS/runner UI, ledger/settlement and operational failed-job views remain dependent work.

A test assertion was corrected to match the framework’s serialized workflow error object; the rollback and retry tests verify database state as well as errors. Quote hashes now use canonical JSON so JSONB property ordering cannot generate false price changes. Kitchen reads page through all open orders and recent completions.
