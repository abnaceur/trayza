# ADR 0009 — Versioned hosted payments and refund recovery

Accepted for local implementation, 2026-09-09. Tap sandbox and live verification remain external release gates.

The venue owns its merchant account. Each checkout retains an immutable configuration ID and fee/policy snapshot. Configurations are append-only versions; activation and observed checks may change, but historical credentials, merchant IDs, settings and ownership may not. Secrets use AES-256-GCM with the configuration ID as authenticated data, or versioned deployment environment references. A fingerprint detects unexpected environment-secret rotation. Retain old keys for the refund/support window; do not overwrite a referenced environment value.

Guests create an immutable payment attempt before contacting the provider. Only server retrieval of captured amount, currency, merchant, mode and references authorizes order creation. The hosted redirect carries no authority. A PostgreSQL advisory lock serializes submission; the same attempt/refund ID is sent as the provider idempotency reference. Tap documents a 24-hour validity window. New submissions stop after 23 hours from the persisted command creation time, leaving one hour of margin. Uncertain older commands stay reserved for operator investigation; they never silently unlock a second charge or refund.

Signed raw webhooks enter a durable inbox with unique event fingerprints and safe metadata. The worker retrieves the corresponding provider record before applying business effects. Duplicate delivery is acknowledged, not applied twice. Unmatched and exhausted events remain visible records. Recovery also polls pending payments/refunds, so loss of the provider webhook does not lose the order.

Refund requests reserve explicit item amounts and optional venue service fee under a master-order lock. Uncertain and pending refunds continue reserving the amount. Only verified success updates refunded totals. Historical configuration controls the refund. Provider failure releases the reservation; a network exception does not.

Live activation requires current connectivity, observed sandbox capture/refund/signed-webhook evidence, explicit merchant/policy/method approval and real merchant/support information. The sandbox evidence may be referenced by a live configuration for the same venue and legal merchant; it cannot be supplied as client success booleans. Provider split mode remains fail-closed until its separate onboarding and destination-refund integration is verified. The pilot uses venue settlement.

Official references, accessed 2026-09-09:

- https://developers.tap.company/reference/create-a-charge
- https://developers.tap.company/reference/list-all-charges
- https://developers.tap.company/reference/create-a-refund
- https://developers.tap.company/docs/webhook
- https://developers.tap.company/docs/idempotency

Tests with injected provider responses validate mapping and cryptography, not Tap connectivity. No sandbox credential or real merchant approval was available during local implementation.
