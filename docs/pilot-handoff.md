# Pilot candidate handoff

Candidate: `pilot-candidate-2026-09-10`; implementation commit `88eaf1c`. **Local engineering/rehearsal candidate; not launched and not approved for live guests.** Phase 13 is locally verified. Phase 14 has local deployment/load/recovery evidence; its public staging/provider checks and Phase 15 require the external inputs below.

## Open the project

On this machine, the production-mode rehearsal is at **https://hall.localhost:9443/staff**. It uses a local CA and contains one closed rehearsal venue; it cannot take mock or live payments. The certificate needs local trust for normal browser use. There is no public production URL.

For fictional end-to-end ordering, use Node 24.21.0 and Docker, run `npm ci`, `npm ci --prefix apps/backend`, `npm run dev`, `npm run db:seed` and `npm run setup:operator` as described in the README. The connected web runs at **http://localhost:3100**. Open `/staff` then `/venue` to get a table QR link; menus and tracking require their scoped guest links. Operational paths are `/menu-management`, `/kitchen`, `/runner`, `/operations`, `/payments`, `/settlements` and `/routing`. The original design references are `/design` in development only.

Local training accounts use the generated password in the ignored API environment file, `HALL_DEMO_PASSWORD`; never paste it into a ticket or chat. Real deployment uses the temporary secret-manager provisioning procedure, not those accounts. The local production rehearsal administrator's password and enrolled authenticator key are in the owner-readable `.hall-secrets/pilot-local/rehearsal-admin.json`; this is local test access only and must not be copied into the live installation. Bootstrap secrets are not baked into containers or the persistent runtime environment.

## Delivered and verified

- Bilingual customer ordering, multi-vendor baskets, fulfillment choice and secure live tracking; vendor menus, availability, kitchen tablets, runner delivery and venue operations.
- Administrator-configurable mock/Tap adapters, encrypted versioned credentials, webhook verification, recovery and live-activation gates. Actual Tap connectivity is still unverified without an approved account.
- Immutable money/commission/refund ledger, scoped vendor statements and exact local reconciliation, exports and audit history.
- Production configuration checks, nonce CSP, bounded inputs, authorization/MFA, privacy retention controls, durable jobs, health/alerts, private Docker/HTTPS deployment, encrypted backup/recovery and operational documentation.
- 15 domain tests, **45 HTTP integration tests across 16 suites**, **16 connected browser tests**, and **12 design/browser checks** passed. Backend/customer types, custom-source ESLint, production image builds and optional native panel builds passed. CI workflows are authored; no Git remote/account was supplied to execute them remotely.
- Capacity rehearsal: 100 guests, 100 kitchen polling clients, 500 menu items, 20 three-vendor checkouts/minute; **2,003 requests with no failures**. Exactly 20 masters, 60 vendor orders and balanced capture journals were verified. Request p50/p95: 174/2,810 ms on this local machine.
- Encrypted restore: 30 fictional orders, 213 ledger entries and seven assets; zero unbalanced journals. Tampered archives and recovery-directory overwrite were rejected.
- Production-mode local MFA and HTTPS checks passed. A schema-compatible rollback using a metadata-only image revision preserved venue/staff data and returned API/web/worker healthy.

Detailed evidence: [verification record](evidence/pilot-verification.json), [Phase 13](evidence/phase-13.md), [Phase 14](evidence/phase-14.md), [scan manifest](evidence/pilot-security-summary.json). Local compressed CycloneDX inventories and scan reports are in `.hall-release/pilot-candidate-2026-09-10/`; they are generated artifacts outside source control. The security CI regenerates them for release images. No live credentials or guest data are included.

## Inputs needed to finish public staging and launch

| Input | Why it is needed |
|---|---|
| Hosting destination/access, data region, two DNS names and registry/Git remote | Publish HTTPS web/provider callbacks, run remote CI and retain deployable release images |
| Approved Tap merchant sandbox account, then live credentials and wallet approval | Execute real hosted checkout, signed webhook, payment retry and partial-refund acceptance |
| Real venue/vendors, bilingual menus/photos, table plan and staff identities | Replace fictional fixtures, issue correct QR codes and rehearse physical kitchens |
| Approved merchant/invoice/VAT/settlement and retention decisions | Configure who charges/invoices guests, fee/tax allocation, vendor balances and data retention |
| Approved email/SMS sender, alert recipients and external uptime account | Verify actual guest/staff notifications and host-loss alerts |
| Off-host backup account, versioning/retention and recoverable secret storage | Complete replicated backup and host-loss recovery rehearsal |
| Venue staffing, service window and launch owner | Train staff, run controlled live capture/refund and verify end-of-day provider/vendor reconciliation |

Supply credentials through the deployment secret manager or protected environment files, never in chat or Git. The [deployment guide](deployment.md), [release checklist](release-checklist.md) and [service runbook](pilot-runbook.md) specify the remaining sequence. No external service is silently considered configured.

## Known limitations

The pilot supports one venue and QR browser ordering. Provider split payouts remain disabled pending marketplace approval; the approved venue-receives-payment model uses settlement reports. Automated KYC, POS, kiosks, loyalty and multiple production venues remain post-pilot work. Browser-ready alerts require an active page; background guest delivery depends on approved SMS/email setup. Receipt printing uses the documented browser configuration.

Scans have no known high/critical findings in the candidate images, but medium BusyBox/CEL and an unknown-severity OpenPGP dependency advisory remain recorded. No independent penetration test, legal/tax certification, native Arabic reviewer signoff or full assistive-technology certification is claimed. The local performance/backup figures are not a production SLA. The monitor and encrypted backup tools work locally; off-host replication and real external alerts are not activated. Queue reduction, order-value uplift, service uptime and pilot business targets require real venue measurements.
