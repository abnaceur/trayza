# Phase 9 — Configurable hosted payments (local verification)

Implemented versioned venue provider settings, password reauthentication, encrypted/write-only historical credentials, mock and Tap adapters, exact provider money conversion, guest checkout/payment recovery, durable signed-webhook inbox, polling recovery, live activation checks, and reserved item/service-fee refunds. Bilingual settings and payment screens use the shared components. Active fees and policies are frozen into the consented quote and attempt.

Executed evidence on 2026-09-09:

- Initial payment HTTP suite: 3 passed (36.751s), covering authorization/configuration immutability, concurrent item-refund replay/over-refund rejection, Tap response/HMAC/secret/retry-cutoff mapping with injected transport.
- Cart/order regression: 10 passed. A new raw-webhook HTTP test caught workflow serialization of Buffer input; fixed by carrying raw UTF-8 JSON through the workflow and constructing Buffer inside the step. Final verification is recorded below after rerun.
- Connected browser suite: 2 passed (40.8s). Guest declines a training payment, returns to the retained three-vendor basket, switches to Arabic, pays once, and opens secure tracking. Administrator creates, validates and activates a local mock version without code changes. English/Arabic automated accessibility checks and mobile reflow pass; Arabic settings screenshot inspected.
- Backend/customer types pass. Backend build passed (23.72s); customer production build passed. Domain tests pass.

No real payment was processed. Tap transport fixtures validate the adapter contract, not sandbox connectivity. Actual sandbox credentials, merchant approval, a reachable HTTPS webhook URL and live testing remain external gates. Provider split activation remains disabled pending its dedicated approval and verification. Phase 10 ledger and settlement work proceeds against verified local payment evidence; the external provider gate remains open.

Final raw-webhook suite rerun: all 4 HTTP payment tests passed (36.012s), including real HTTP signature verification, durable deduplication and tamper rejection.
