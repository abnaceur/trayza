# Phase 3 — Staff lifecycle verification

Date: 2026-09-09. Status: staff lifecycle acceptance verified; production deployment gates remain open.

Implemented persisted venue/vendor staff scopes, shared permission policy, database scope constraints, versioned grants/revocations and attributable audit events. Native marketplace privileges cannot broaden a hall employee's assigned duties. Added server-backed sessions, credential-change invalidation, logout/all-device logout, and cross-challenge authenticator replay protection.

Added scoped invitations, invitation cancellation, expiring single-use password reset, encrypted retryable email outbox, local SMTP inbox, and bilingual browser flows. An administrator can invite staff and revoke access without database access. Email links stay out of HTTP paths and are consumed without issuing a bypass token. Existing identities retain their password/MFA. Password resets keep MFA enrolled and require a fresh login.

The PostgreSQL integration suite exercises grants, escalation/cross-venue rejection, optimistic versions, database foreign-key enforcement, session invalidation, encrypted invitations, observed local SMTP delivery, concurrent acceptance, password reset/replay, old password/session rejection and expiry/inviter-revocation checks. Existing native authorization and multi-vendor checkout regressions remain included. Browser coverage adds the real vendor invitation → local inbox → kitchen account → Arabic password-reset journey, alongside HTTP-only cookie, origin, MFA and setup tests.

Local API moved from port 9100 to 29100 because an unrelated project's MinIO service acquired 9100 during implementation. Customer/staff web remains port 3100. The other project's service was preserved. Mailpit UI: http://127.0.0.1:28025. Old evidence describes the ports used at the time of its original execution.

Remaining production gates: approved SMTP sender, controlled production administrator provisioning, secret-key/backup recovery, native Arabic review, deployment proxy configuration, security scans/remediation, outbox/queue resilience and operational monitoring. The marketplace order/event bus still uses the upstream local defaults. Payment, QR ordering, real KDS, ledger, reconciliation and production deployment remain later phases. This checkpoint is not a pilot-ready release.

The local backend audit reports 88 advisories (71 high, 16 moderate, one low; no critical). Nodemailer 10.0.1 has no reported advisory in that result. These include pre-existing and transitive dependencies in the marketplace tree. A full versioned audit report and remediation are required before Phase 13 can pass; no clean-security or production-readiness claim is made here.

## Executed checks

- Nine domain tests passed, including the canonical permission policy now compiled into the backend.
- Four HTTP integration suites / eight tests passed before the additional cancellation/throttling regression. The final focused authorization/staff run passed two suites / seven tests, including that added regression. Foundation and health tests remain verified from the full run (nine distinct integration tests across the four suites).
- Five staff browser tests passed, including real invitation delivery, acceptance, new kitchen-account sign-in, Arabic password recovery, cookie protection, origin rejection and MFA form recovery. The pending-link form handles both initial fragments and same-page hash changes without retaining the token in browser history.
- Twelve design browser regressions passed, including English/Arabic accessibility, narrow-screen reflow and keyboard interactions.
- Backend, shared-domain and customer TypeScript checks passed. Backend and customer production builds passed.
- Baseline documentation, Compose validation and Git whitespace checks passed. CI is configured but has not been executed remotely.

Browser validation uncovered and corrected the initial-link Strict Mode race and same-page reset-link handling. Integration validation uncovered and corrected the millisecond-boundary race in delegation checks during revocation; one timestamp now drives the decision. Local SMTP delivery was observed retrying successfully after a temporary failure, and browser polling honors asynchronous delivery.

The connected team screen was additionally checked with axe in English desktop and Arabic at 320px: zero automated violations and no horizontal overflow. Reference screenshots are saved under `docs/design/screenshots/staff-team-en.png` and `staff-team-ar.png`; the Arabic layout was visually inspected. Kitchen selectors now display the actual vendor name so staff grants do not depend on numbered placeholders.
