# Execution roadmap

Status legend: pending / active / verified / externally blocked. No phase advances past its dependency gate without executed evidence. A feature may be prototyped but is not complete until acceptance passes.

| Phase | Deliverable and exit gate | Status |
|---|---|---|
| 0 | Repository baseline, requirements/tasks/docs, one-command infra startup, CI skeleton | verified |
| 1 | Current research, pinned Mercur install, real persisted three-vendor checkout/refund/isolation spike, foundation decision | verified |
| 2 | Journeys, wireframes, coherent tokens/components, responsive EN/AR references and initial accessibility | verified |
| 3 | Identity/invitations/reset/MFA/session, permissions and isolation tests | verified |
| 4 | Venue/zones/tables and secure printable/revocable QR | verified |
| 5 | Bilingual menus/modifiers/assets/availability/vendor operations | verified |
| 6 | Mobile guest browsing and recovered multi-vendor cart/checkout preparation | verified |
| 7 | Payment-confirmed split orders, validated transitions, idempotent outbox/routing | verified |
| 8 | KDS/runner/tracking, reconnect convergence and atomic claiming | verified |
| 9 | Admin-configured mock/Tap adapter, credentials/webhook/health/refund verification | locally verified; Tap sandbox externally blocked |
| 10 | Immutable ledger/fees/refunds/settlement/exact reconciliation | locally verified |
| 11 | Operational administration/analytics/audit/health checklist | locally verified |
| 12 | Full localization, WCAG/visual/mobile/RTL review | locally verified |
| 13 | Security/scans/resilience/restore drill | locally verified; residual advisories documented |
| 14 | HTTPS staging, sandbox E2E/load/rehearsal/observed alerts/rollback | local rehearsal verified; public hosting/provider/remote operations externally blocked |
| 15 | Approved live configuration, real venue onboarding, controlled launch/service reconciliation | externally blocked; launch tooling and runbook delivered |

Feature IDs and phase mapping: [requirements](product-requirements.md). The linked phase evidence records local implementation coverage. External activation and venue acceptance remain open as listed in the handoff.

## External dependencies

Owner to provide before the relevant gate: real venue identity/branding/menus and VAT/MoR decisions; approved UAE merchant account and sandbox then live credentials; domain/DNS and hosting destination/access; notification account/sender approval; production data region/retention decisions; pilot staffing and service window. Use secret manager/environment, never chat, to supply secrets. These do not block the local foundation or design work.

## Phase reports

Append implementation, executed checks/results, documentation changes, remaining risks and next phase here after each phase.

### Phase 0 — verified 2026-09-09

Implemented repository initialization, complete feature inventory/phase mapping, 20 required project records, CI baseline job and isolated Compose dependencies. Executed `npm run dev:infra` (PostgreSQL and Redis healthy), `npm run check:baseline` (20 records pass), `docker compose config --quiet` and `git diff --check` (pass). CI workflow is authored but not remotely executed. Research docs and architecture candidates added. Remaining external dependencies are listed above. Next: Phase 1 persisted foundation spike.

### Phase 1 — verified 2026-09-09

Implemented pinned Mercur 2.3.3 / Medusa 2.18.0, private-menu guards, payment-first validation hook, a version-pinned replay correction, fictional AED vendor fixtures, exact-money/commission/refund helpers and reproducible checks. Tests: four domain tests, two PostgreSQL HTTP suites/tests, API/shared type checks, migration/seed and backend build passed. Documentation: current source research, foundation/payment decisions, license inventory, README and [evidence](evidence/phase-1.md). Risks: production locking/outbox/uniqueness, complete vendor financial isolation, persisted ledger, real provider verification, security and deployment remain open phase gates. Next: Phase 2 design system and responsive bilingual prototypes.

### Phase 2 — verified 2026-09-09

Implemented eight responsive bilingual design references, shared UI tokens/primitives, original fictional imagery and interactive critical prototypes. Tests: 12 Playwright tests pass, including initial axe checks, 320px Arabic reflow, basket recovery/modifiers, offline KDS and keyboard focus. Customer type checking and production build pass. Documentation: journeys, wireframes, design system, asset provenance, screenshots, accessibility record and [evidence](evidence/phase-2.md). Risks: these are explicitly local prototypes; connected applications, complete state coverage, native Arabic review and final WCAG review remain later gates. Next: Phase 3 identity, permissions, invitations, sessions and MFA.

### Phase 3 — security checkpoint, still active, 2026-09-09

Implemented and tested current-role enforcement, role revocation, local operator bootstrap, staff TOTP/recovery protection, Redis challenges, HTTP-only staff authentication and bilingual account/setup screens. Evidence: 9 domain tests, 5 HTTP integration tests and 4 staff browser tests pass, with API/customer builds and clean server lifecycle checks. Documentation: identity ADR, security/operator guides and [checkpoint evidence](evidence/phase-3-security-checkpoint.md). Remaining work before Phase 3 closes: persisted hall staff assignments/permissions, invitation/reset workflows and complete session revocation. Next dependent phase remains venue/seating/QR management after that gate.

### Phase 3 — staff lifecycle verified, 2026-09-09

Implemented persisted hall assignments and scope constraints, staff invitation/cancellation, password reset, email retries, revocable sessions, authenticator replay protection and bilingual team administration. Executed nine domain tests; seven final staff/security HTTP tests plus previously passing foundation/health regressions; five staff browser tests; backend/customer/shared type checks; backend/customer production builds; baseline and Compose validation. See [Phase 3 evidence](evidence/phase-3.md) and [staff lifecycle ADR](architecture/decisions/0004-staff-lifecycle.md).

Documentation updated: architecture, operator workflow, deployment/email configuration, testing, security, license inventory, README and evidence. Production sender approval, controlled production administrator provisioning and the later security/deployment gates remain open. The backend dependency audit reports 71 high advisories and must be remediated before release. Next: Phase 4 venue settings, seating zones, tables, secure QR resolution, printing and revocation.

### Phase 6 — verified 2026-09-09

Implemented connected bilingual guest ordering, persisted anonymous multi-vendor baskets, exact validated quotes and recovery, plus install manifest/offline fallback. Four cart HTTP scenarios, nine domain tests and the connected guest browser scenario pass, including Arabic mobile/axe; backend/customer types and builds pass. Documentation: domain/security/testing records and [Phase 6 evidence](evidence/phase-6.md). Actual payment, paid-order creation and kitchen routing remain dependent phase gates. Next: Phase 7 payment-confirmed orders and durable routing.

### Phase 7 — verified 2026-09-09

Implemented payment-confirmed Hall master/vendor orders, immutable snapshots, database uniqueness/guards, append-only audits, versioned transitions and retryable scoped kitchen outbox with operator monitor. Six HTTP scenarios, eleven domain tests and three browser scenarios pass; both production builds and type checks pass. Documentation: ADR 0007, domain/payment/kitchen records and [Phase 7 evidence](evidence/phase-7.md). Real provider integration remains Phase 9; ledger remains Phase 10. Next: Phase 8 connected tablets, runner and guest tracking.

### Phase 8 — verified 2026-09-09

Implemented connected bilingual KDS/runner/guest tracking, offline pending-command recovery, scoped heartbeat, optional printing/foreground alerts and bounded operational session renewal. Four HTTP scenarios and the complete three-kitchen browser delivery rehearsal pass with Arabic mobile/axe checks; both production builds/type checks pass. Documentation: ADR 0008, kitchen/operator/security guides and [Phase 8 evidence](evidence/phase-8.md). Automatic item-copy reorder and external notifications remain tracked completion work. Next: Phase 9 administrator-configurable payment providers.

### Phase 9 — local verification, external provider gate open

Implemented administrator-configurable versioned providers, credential protection, hosted payment/decline/retry/tracking flow, durable signed webhooks, recovery and reserved item refunds. Four final payment HTTP tests, ten cart/order regressions, two bilingual connected browser tests, domain checks and both builds pass. [Evidence](evidence/phase-9.md), ADR 0009 and payment/operator/security guides updated. Real Tap sandbox approval/credentials and HTTPS hosting remain external dependencies. Continuing Phase 10 against the verified mock/provider-contract boundary; no claim of real provider connectivity.

### Phase 10 — locally verified

Implemented immutable balanced journals, exact commission/VAT refund reversals, provider-fee corrections, vendor isolation, daily locked statements, CSV export, scheduled generation and recovery. Thirteen ledger/payment/order HTTP regressions pass, the refund/export browser scenario passes with Arabic mobile accessibility, and both production builds pass. [Evidence](evidence/phase-10.md), ADR 0010, financial/domain/operator/vendor guides updated. Actual bank/provider reconciliation is a launch rehearsal gate. Next: Phase 11 remaining operations, analytics, audit/health, notifications and reorder.

### Phase 11 — operations checkpoint

Service desk, vendor onboarding, destination correction, requests/issues, notifications/templates/alerts, tablet tests and reorder implemented. Twelve regression tests and four final operations tests pass; the connected operator browser passes English/Arabic axe and mobile reflow. [Evidence](evidence/phase-11.md). Detailed analytics and health completion remain active before the Phase 12 gate.

### Phase 11 — locally verified

Completed scoped service-performance analytics and setup/incident health checks. Seven operations/menu HTTP tests pass; the updated service-desk browser passes (24.4 s), and both updated production builds pass. Documentation: operator/vendor/kitchen guides, metric definitions, security notes and Phase 11 evidence. External notification delivery, provider sandbox and production monitoring remain later gates. Next: Phase 12 full localization, receipts/policies, accessibility and visual review.

### Phase 12 — locally verified

Implemented persistent Arabic/English language, keyboard skip navigation, safe venue branding, published policies and immutable receipt/credit-document projections. Connected Arabic 320px accessibility matrix, upload/guest/access regressions, domain/type checks and production builds pass; see [evidence](evidence/phase-12.md). Real merchant invoice approval and physical-device/assistive-technology rehearsal remain launch inputs. Next: Phase 13 dependency remediation, production controls, monitoring and recovery.

### Phase 13 — locally verified, 2026-09-10

Added production configuration gates, nonce CSP and bounded requests, persistent worker health and private diagnostics, encrypted backups/recovery export, retention guards, privileged provisioning, dependency/container remediation, source scanning and CI security/SBOM jobs. The load rehearsal exposed a connection-pool deadlock; cart/catalog operations now reuse one transaction with scoped locking, and process shutdown has a deadline. Final backend regression: 16 suites/45 tests; connected browser regression: 16 tests; domain checks: 15 tests; types/builds pass. See [hardening evidence](evidence/phase-13.md) for scan and recovery limits. Remote backup/sender/account activation is external.

### Phase 14 — local deployment rehearsal; external staging gate open

Built and ran production-mode private API/worker/database/cache and customer web behind local HTTPS. Verified administrator provisioning/MFA, protected cookies, Arabic rendering, closed prototype/store routes, durable worker health and schema-compatible application rollback using a metadata-only image revision. The local load scenario completed 2,003 requests and 20 three-vendor mock checkouts with no failures; database verification found 20 masters, 60 vendor orders, 20 capture journals and zero unbalanced journals. [Evidence](evidence/phase-14.md). Public DNS/hosting, provider sandbox, remote alerts/backups and actual venue staff rehearsal remain unexecuted external gates.

### Phase 15 — externally blocked, launch package prepared

Delivered production provisioning, secure payment settings, deployment/backup/rollback procedures, a service runbook and explicit launch checklist. No live provider capture/refund, vendor payout, public production URL, service-window uptime or business-success measurement is claimed. The [handoff](pilot-handoff.md) lists the exact inputs needed to proceed; production ordering remains closed.
