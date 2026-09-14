# Phase 3 security checkpoint — 2026-09-09

Phase 3 remains active. This checkpoint does not claim that staff administration, invitations, password reset delivery or complete tenant permissions are finished.

Implemented:

- Explicit current administrator/vendor roles, no roleless administrator fallback, immediate rejection of inactive members/suspended vendors, and role revocation checks using existing tokens.
- Tested hall permission/delegation rules, including vendor/venue boundaries, kitchen/runner restrictions, time-bound auditor scope and delegation expiry. Persistence and complete endpoint wiring remain pending.
- Local-only operator bootstrap with a persisted administrator role and no credential output.
- Native Medusa TOTP encryption, hashed recovery codes, configured Redis challenge storage and a separately managed MFA encryption key.
- Staff MFA guards, full-session factor/recovery management, signed proof after identity-bound challenge verification, serialized challenge consumption, protected token refresh and mandatory production administrator enrollment.
- Same-origin staff authentication proxy, fixed operation allowlist, origin checks, HTTP-only cookies and no browser-visible JWTs.
- Bilingual staff sign-in, challenge/recovery-code entry, account restoration, enrollment confirmation, unfinished enrollment restart/cancel and recovery-code replacement confirmation.
- Safe profile-only self-service before enrollment, without granting admin order/financial access.
- Process-group shutdown for development and graceful Playwright server cleanup.

Executed evidence:

- `npm run test:domain`: **9 tests passed**.
- `npm run test:integration`: **3 suites / 5 tests passed**, 72.881 seconds. Includes the captured three-vendor order/refund foundation, permission revocation, self-profile boundaries, MFA enforcement, encrypted storage, old-token/actorless rejection, cross-identity mismatch, concurrent challenge replay, verified refresh and single-use recovery codes.
- `npm run test:staff`: **4 tests passed**, 22.0 seconds on a clean server start. Tests cover actual local backend login/cookie restoration/sign-out, proxy origin/path restrictions, Arabic challenge UI and restarting/cancelling unfinished setup. The Arabic/unfinished-setup tests use explicit browser mocks; server MFA behavior is verified separately by the HTTP suite. Test traces are disabled to avoid recording credentials.
- API/customer TypeScript checks and production builds pass. Baseline documentation and whitespace checks pass.
- Upstream patch reapplies with `patch-package --error-on-fail`.
- All four application ports were free after stopping combined development, and the staff suite started/stopped its own API/customer processes successfully.
- Phase 2's 12 browser/design tests remain recorded separately; financial/operational screens at `/design` are still prototypes.

Remaining gates: persisted venue/staff role assignments and API coverage; invitation and password-reset delivery; token/session invalidation after password/privilege changes; complete staff administration UI; global authentication throttling; native MFA time-code reuse across distinct challenges; Redis outage/restart rehearsal and key recovery. Production payment configuration, routed kitchen operations, persisted settlement ledger and deployment remain later roadmap work. No live payment, production URL or pilot-readiness claim is made.
