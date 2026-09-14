# Phase 13 — local hardening evidence

Date: 2026-09-10. Locally verified; this is not a public production release or security certification.

Implemented bounded streaming request bodies/timeouts, per-response CSP nonces, framing/referrer/security headers, fail-closed production settings, explicit database transport, persistent Redis-compatible event/workflow/locking adapters, minimal readiness, protected operational metrics, durable worker health, privacy-safe application logs, an independent alert monitor, encrypted database/asset backups, isolated restore and recovery export. Production provisioning creates a closed venue and requires administrator MFA. Approval-gated retention removes expired guest contacts/notes while database guards retain all financial facts and append audit records.

The 100-session load test exposed a nested connection/venue-lock deadlock. Cart quotation now shares the active transaction; guest creation uses a shared venue lock and exclusive guest/table lock. A dedicated concurrent-creation regression passes. Development supervisors now terminate their own process groups after a bounded graceful shutdown.

## Executed checks

- Node 24.21.0; clean root/backend dependency audits report no known npm vulnerabilities. Updated native dashboard router compatibility builds successfully; optional upstream panels are not exposed in the pilot containers.
- Final HTTP regression: **16 suites, 45 tests passed** in 634.884 s, including concurrency, access isolation, provisioning, retention/immutability, payments, refunds, routing and ledger recovery.
- Final connected browser regression: **16 tests passed** in 5.9 minutes, including Arabic/mobile/keyboard/axe, weak-network kitchen recovery, provider settings, refunds, staff lifecycle and nonce/body-limit controls.
- **15 domain tests passed**. Backend/customer type checks and production container builds passed. Native administrator/vendor builds passed with upstream bundle-size warnings.
- ESLint covers custom API/customer/domain/scripts/tests. Final source hygiene and security results are recorded in the handoff and scan summary.
- AES-256-GCM backup restored **30 fictional masters, 213 ledger entries and seven assets**, with zero unbalanced journals, in **9.623 s**. A changed archive was rejected before restore. Authenticated plaintext recovery export passed and refused an existing output directory.
- Independent synthetic worker alert was accepted by local Mailpit and observed in the test inbox. No external notification recipient was contacted.
- CycloneDX/Grype scans cover backend, customer, PostgreSQL, Caddy and Valkey images. High/critical findings were remediated, including Node/OS, Go, gRPC and PostgreSQL updates. Residual medium/unknown advisories remain visible; see the release scan summary. No blanket ignore configuration is used.
- Gitleaks checks redacted Git history and exported nonignored source. Secrets, backup keys and runtime data remain outside Git/images.

## Limits

A clean severity gate does not establish absence of vulnerabilities. Medium BusyBox findings have no available patched package in the selected image, and Caddy's compatible CEL dependency retains a medium advisory: upgrading to CEL 0.29.0 broke upstream Caddy's interpreter API. The deployed Caddyfile uses path matchers, not CEL expressions. The unknown-severity x/crypto OpenPGP deprecation remains visible. Review these with future compatible releases; no source-scan suppression is added.

The full Node regression emits existing Medusa/Knex teardown and pg concurrent-query deprecation warnings; tests pass and production health/restart checks are separate evidence. Public provider/hosting/sender/off-host backup configuration, owner retention/tax decisions and physical venue validation remain external gates.
