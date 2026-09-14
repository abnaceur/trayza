# First-pilot operating runbook

Status: locally rehearsed workflows; live service is closed until the [release checklist](release-checklist.md) is complete. Use the [handoff](pilot-handoff.md) for evidence and outstanding account/hosting inputs.

## Before the rehearsal

1. Deploy the reviewed images using [deployment](deployment.md), run migrations, and provision the closed venue with temporary secret-manager bootstrap credentials. Enroll administrator MFA, save recovery codes separately and remove bootstrap credentials.
2. Enter the real venue identity, address, bilingual branding, hours, support contact, policies and approved VAT/invoice/merchant structure. Create 3–5 vendors and assign their commission rules before enabling ordering.
3. Invite vendor managers, kitchen operators and runners using the approved sender. Confirm each role sees its own permitted workspace. Configure bilingual menus, photos, required modifiers, allergens, pickup instructions and delivery support. Review Arabic copy with venue staff.
4. Create 20–40 tables/zones. Print the QR cards from the venue workspace. Scan every installed card with an actual guest phone and confirm the physical table matches the application. Test revoked and damaged-card recovery.
5. Configure the provider at `/payments` in sandbox. Credentials are write-only. Complete provider validation, verified webhook, capture and partial-refund evidence before activating live mode; wallet visibility must match provider approval. Never use demonstration payments for real guests.
6. Verify encrypted backup creation, off-host replication, a restore drill and independent alert receipt. Confirm an external uptime monitor can detect host loss. Record escalation contacts and the service window.

## Table 12 rehearsal

Use three kitchen tablets, a runner phone and a guest phone. Scan Table 12, switch Arabic/English, add a modified burger, drink and dessert from three vendors, choose table delivery and pay once. Verify exactly one master and three vendor orders. Each kitchen must see only its own items. Make the drink ready first and observe independent guest status. Mark all ready, claim the combined delivery once and confirm delivery. Refund only the dessert from the service/settlement workspace and verify the credit record, vendor balances and zero reconciliation difference. Replay the captured-payment webhook through the provider's approved test facility; verify no duplicate order or ledger entry. Repeat with pickup, payment decline/retry, vendor rejection, sold-out changes and tablet reconnection.

This sequence is automated locally with the mock/provider-contract boundary. Run it again against the approved sandbox and a controlled live capture/refund; neither has been executed with real merchant credentials yet.

## Opening service

Venue manager checks provider health, webhook/failed-job queues, tablet heartbeat, backup freshness and ready kitchen staffing. Vendors review sold-out items and preparation times, enable sound with a deliberate tablet tap, and confirm fulfillment modes. Runners sign in and test claiming. Open venue ordering only after those checks. Keep the operations workspace visible during the first service.

## During service and incidents

- A payment-pending guest should keep the tracking/recovery page open. Staff check the stored provider status; do not create another charge to repair an uncertain result.
- A missing kitchen ticket is an operator routing incident. Check payment confirmation, vendor ownership and the failed-job view; retry the durable event through the UI. Never recreate financial rows or move one vendor's sold items into another vendor's ledger.
- On weak Wi-Fi, keep the KDS open. It shows connectivity and reconciles open tickets on reconnect. Pending actions must be confirmed against the server before staff assume acceptance or delivery. The database remains authoritative.
- A vendor rejection triggers the venue's cancellation/refund workflow. Check refund status; ambiguous provider responses stay pending for recovery. Refund failure must remain visible to the manager.
- If payments, routing or the venue network cannot recover promptly, pause new orders in the venue/vendor workspace. Continue fulfilling known paid tickets and explain affected orders to guests through the approved venue support process.
- A host outage is escalated through the independent monitor. Follow [disaster recovery](disaster-recovery.md); restore into a separate database and reconcile provider activity before resuming payments.

## Closing service

Finish or resolve every open ticket, review failed webhook/routing/notification jobs, verify captures and refunds against provider records, then review `/settlements` for each vendor and the venue. Record known provider fees rather than silently assuming them. Generate the Dubai service-day statements only after the day closes; late corrections remain visible on their posting day. Export CSVs, record reconciliation difference (target AED 0), verify the encrypted off-host backup, and log pilot metrics and staff corrections. Do not represent fictional training metrics as business results.

## Daily pilot record

Record service date/window, order count, multi-vendor share, average order value, scan-to-payment median, acknowledgement median, technical payment success excluding issuer declines, routing corrections, uptime, captured/refunded amounts, known fees, vendor balances and reconciliation difference. A venue manager reviews disputes against immutable order/ledger/audit references. After the pilot, compare queue observations and order value with an agreed pre-pilot baseline; software events alone do not prove reduced physical queues.
