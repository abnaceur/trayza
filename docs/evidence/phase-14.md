# Phase 14 — local deployment and service rehearsal

Date: 2026-09-10. Production-mode local deployment verified; public staging and real-provider rehearsal are externally blocked.

## Deployment

`infra/compose.pilot.yaml` runs a private PostgreSQL 17.11 database, Valkey 9.1.2, separate Medusa API/worker, Next.js web and patched Caddy HTTPS edge. API/web/worker use non-root read-only containers, private secret files and temporary directories. Database/cache ports are unpublished. The one-shot migration container can create upstream migration-discovery directories in its ephemeral layer. Four scheduled worker health records converge after startup.

Local URL: `https://hall.localhost:9443`. This machine uses Caddy's local CA; the certificate is not a public production certificate. Browser checks verified Arabic switching, nonce CSP, no page exceptions and secure HTTP-only Strict cookies. `/design` and public native Store routes return 404. A closed venue and a local rehearsal administrator were provisioned without demo seeds; real MFA enrollment and challenge passed. The local rehearsal account must never be copied to the live venue.

## Capacity scenario

- 500 active fictional menu items; 100 distinct guest sessions.
- 100 authenticated kitchen polling clients at five-second intervals; guest menu reads every ten seconds.
- 20 three-vendor mock checkouts spaced across one minute, each with checkout/capture replay assertions.
- 2,003 HTTP requests over 67.316 s; 20 successful checkouts; no failed requests.
- Request p50 174 ms, p95 2,810 ms across the mixed scenario.
- Database verification: exactly 20 masters, 60 vendor orders, 20 capture journals, zero unbalanced journals.

This measures the local machine, development servers and mock provider. It does not establish real payment technical success, public-network performance, human scan-to-pay time or service uptime. Re-run the supplied load script on an isolated approved staging environment before sizing the real venue.

## Recovery and rollback

Encrypted database/asset restore, integrity rejection and recovery export pass; see Phase 13. A local SMTP worker alert was observed. Application rollback was exercised by retaining the verified candidate, deploying a metadata-only image revision, then restoring the retained candidate against the same schema. API/web/worker returned healthy, HTTPS/Arabic checks passed and the venue/admin records persisted. This validates deployment mechanics; a future release with schema changes needs its own compatibility review. Initial rollback by unretained image ID failed because the local image was unavailable; deployment instructions now explicitly require retaining tagged/digested prior images.

## Unexecuted external checks

Approved Tap sandbox capture/webhook/refund, live smoke tests and wallet onboarding; Internet DNS/HTTPS hosting; external uptime and real alert delivery; off-host backup replication; physical tablet/QR/Arabic staff review; controlled service window and actual bank/vendor reconciliation. These prevent declaring Phase 14 fully accepted or Phase 15 launched.
