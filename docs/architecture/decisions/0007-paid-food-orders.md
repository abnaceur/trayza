# ADR 0007 — Authoritative food orders and durable kitchen routing

Status: implementation in progress. Date: 2026-09-09.

The food catalog includes bilingual modifiers, line notes, tax and service availability that do not map losslessly to Mercur offers. The pilot uses the HallOrdering domain as the authoritative master/vendor order model. Mercur continues to provide seller identity and administration, staff authentication, commerce foundation and native reference catalog. The native generic checkout remains the isolated Phase 1 spike. There will be no second native payment, refund or financial order for a Hall payment; native dashboards must link to the Hall operational screens for food orders. This resolves the catalog boundary recorded in ADR 0006 without maintaining two competing order/settlement sources.

An immutable checkout snapshot is created from a server-validated, consented guest cart before contacting a provider. It is a payment attempt, not an order. A verified captured payment creates exactly one master order, one order per represented vendor, order audit events and routing outbox entries in one PostgreSQL transaction. Constraints enforce uniqueness for cart/master, provider transaction and master/vendor. Payment is verified for the immutable attempt amount, AED, merchant configuration version and external reference. A browser redirect cannot confirm payment.

Kitchen routing uses a database outbox with bounded retries, visible failures and idempotent ticket insertion. Tablets query authoritative ticket/order state on connection and periodically thereafter. Socket delivery is an optional latency improvement. No external network side effect occurs inside the paid-order database transaction.

Payment, fulfillment and refund state are separate axes. A refunded delivered order remains delivered; vendor rejection creates a refund request without claiming that money was returned. All changes have actor, time, version and reason. Checkout retries reuse an unresolved attempt until the provider resolves it; a timeout alone never authorizes a second charge.

The module uses explicit PostgreSQL transactions in workflows for the financial write set. Thin DML services own records; orchestration lives in workflows. This intentionally trades independent module databases for atomicity in the pilot modular monolith. Provider and guest API boundaries remain stable.

Acceptance evidence will cover concurrent confirmation/replay, wrong amount/currency/reference, transaction rollback, worker failure/recovery, tenant isolation and state transitions. This ADR does not represent those checks as already passing.
