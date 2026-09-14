# Operator Guide

Status: implementation plan, evidence pending.

Implementation pending. Required workflows: setup venue/vendors/staff/tables and printable QR; watch live orders/devices; intervene with reason; configure/test payments; refund specific vendor/item; close settlement/export/reconcile; review audit and failed jobs. Do not use database edits for normal operations.

## Local developer access

Run `npm run setup:operator` after local migrations. It creates `operator@hall.example` with an explicit administrator role, only against the isolated development database. Its password is the generated `HALL_DEMO_PASSWORD` value in the ignored `apps/backend/packages/api/.env`; do not copy it into documentation or commit it. Start `npm run dev`, then use `http://localhost:29100/dashboard`. This is the upstream commerce administration UI while the food-hall staff screens are developed. Production account setup and MFA onboarding remain launch gates.

## Staff access and team management

Open http://localhost:3100/staff. Local platform account: `operator@hall.example`; password comes from `HALL_DEMO_PASSWORD` in the ignored backend environment. Configure an authenticator, then sign in with its code to manage platform/venue staff. The fictional `ember@hall.example` vendor account uses the Vendor team workspace and the same locally generated demo password. Invited hall staff use the Venue administration workspace regardless of their operational role; the server applies their exact assignments.

The team panel shows only assigned scopes. Choose a workspace, enter the colleague's email, choose a role and kitchen where applicable, set an optional expiry (required for support auditors), and record why access is needed. Expiry is entered in UAE time. Send the invitation; pending/sent/failed delivery appears below. For the local pilot demonstration only, emails appear at http://127.0.0.1:28025. Scheduled delivery runs every minute. `node scripts/backend.mjs mail` flushes the local inbox queue and refuses production or external SMTP configuration.

A colleague opens the link, sets a password of at least 12 characters (or enters their existing password), and signs in. MFA remains required where enrolled or privileged. Never forward someone else's invitation or recovery link. A pending invitation can be cancelled. To remove an assignment, choose Revoke access, enter a reason and confirm; existing sessions end. Stale administrator forms are rejected instead of overwriting newer changes. The last platform assignment cannot be revoked through the staff workflow.

Forgot password sends a 15-minute single-use recovery link with the same response for existing and unknown accounts. Changing a password invalidates existing sessions and older recovery links, while preserving MFA. Sign out all devices invalidates all sessions for the current identity. If the connection fails, retry; the interface does not report a server revocation as successful without an acknowledged response.

## Venue and table operations

Open `/venue` after signing in with a verified platform or assigned venue administrator. Add seating zones before tables. Give each an English and Arabic label. Disabling a zone makes its table codes unavailable. Create QR codes for active tables, or replace/revoke them with a reason. Replacement immediately invalidates the old printed cards. Download printable cards, open the HTML file, and print using the browser. Confirm your public origin is reachable from customer phones before printing physical cards.

Venue settings control public names, addresses, contact/TRN metadata, weekly Dubai hours, temporary ordering closure and fulfillment modes. A blank day is closed; blank configuration before setup is continuously open. A stale edit returns a conflict; refresh before editing again. Last-scan counts are successful resolution requests, not unique customers.

Venue settings include a vendor VAT policy: allowed rates and inclusive/exclusive price entry. Update incompatible active menu items before tightening the policy. These settings enforce the venue’s chosen configuration; they do not decide the venue’s legal or tax treatment.

Use `/routing` to review failed order delivery and kitchen device heartbeat. A tablet with no heartbeat for 45 seconds is shown as offline; check its Wi-Fi and signed-in staff session. The `/runner` board groups ready items by master order/table. A runner claims all currently ready items in that group, collects them, and confirms delivery. Another runner's claimed tickets remain visibly assigned. Later-ready kitchen items can be delivered separately.

## Payment configuration

Use **Payment settings** from staff access. Prepare the venue legal name, address, support email, VAT registration number where applicable, bilingual ordering/refund/privacy policies and commission rules. Save a new provider version, validate it and activate it with your password and a reason. The page shows the active version and observed connection/sandbox checks. Never enter live credentials into the training provider. Existing orders retain their previous configuration when you activate another version.

## Refund and reconcile

Open **Settlements and refunds**. Select the Dubai service date. In an order, choose **Refund items**, enter affected item amounts and a reason, then confirm. To refund the entire remaining order, select all remaining amounts, including the venue fee where appropriate. A pending refund remains reserved; do not submit it through a second channel while investigating.

Compare each real charge with its provider report using **Record provider statement**. Enter cumulative capture, refunds, fees and the report reference. Review missing statements and differences. Once the service day has ended and financial work is resolved, **Close service day** locks the daily snapshot. Export vendor and transaction CSVs and complete vendor payments using the venue's approved process.

## Service desk and notification settings

Open `/operations` after staff sign-in. Live orders include every open kitchen order plus orders paid on the chosen Dubai day. Search by order number/table/vendor and filter by kitchen or status. A table correction requires a reason and the current order version; a runner must not already have claimed or completed delivery. The original financial snapshot remains unchanged. Every downstream kitchen, runner and guest read uses the audited destination correction.

Vendor onboarding creates an empty, closed menu. Add bilingual products and hours in Menu management, then invite staff through the Staff screen. Five active vendors is the pilot limit. Complete outstanding orders before suspending a vendor; use the menu pause control during service.

Kitchen rejections and explicit refund requests appear in Health and requests. A request is not a refund. Process the refund in Settlements and record the resolution. Review delivery issues and retry failed notifications/webhooks after fixing the cause.

Configure transactional email/SMS/browser switches, optional operator alert email, kitchen timing thresholds and bilingual plaintext notification templates in Health and requests. Placeholders: `{{order_number}}`, `{{vendor_name}}`, `{{total_amount}}`, `{{refund_amount}}`. Blank text uses the default. SMTP and approved SMS sender credentials are deployment secrets. Missing providers remain visible as failures, never fake delivery success. “Sent” means transport acceptance, not confirmed handset delivery.

Offline kitchen alerts are queued when paid NEW orders exceed the heartbeat threshold and no vendor tablet is current. Emails are deduplicated into 30-minute windows per kitchen. Keep the service desk open during service; email is an additional notification channel.
