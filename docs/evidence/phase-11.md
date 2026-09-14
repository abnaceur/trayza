# Phase 11 — operational checkpoint, 2026-09-10

Implemented connected bilingual service desk, vendor onboarding/contract/priority/suspension, audited destination correction, vendor refund requests, runner issue resolution, failed webhook/notification retries, operational health settings, bilingual notification templates, tablet test notifications and current-price reorder. Notification bodies/recipients are encrypted; event identity is globally unique. Operator offline alerts supplement the authoritative service desk.

Executed:

- Operations/payment/fulfillment regression: 12 tests passed (115.507 s).
- Final operations suite after template and event-identity changes: 4 tests passed (44.783 s). Covers scoped onboarding/replay/capacity, immutable correction/financial preservation, encrypted email delivery to fictional local Mailpit, independent SMS failure, template rendering/deduplication, reorder/current price/sold out/access.
- Connected operator browser: 1 passed (23.2 s), including settings save, filters, English and Arabic axe checks and 390px RTL reflow. Screenshot: `docs/design/screenshots/operations-ar.png`.
- Backend and customer type checks passed. Customer production build passed. Backend production build passed (19.27 s). Domain tests passed.

A real notification sender, provider sandbox verification and hosting remain external gates. The service date can correctly show zero samples even when older fixture orders remain open. These are engineering test results, not pilot business results.

Completion pass: implemented scoped hourly/product/acceptance/preparation/sold-out analytics and health checks for real venue identity, missing menus/QR codes, uncertain payments, missing capture journals and failed routing. Seven operations/menu integration tests passed (107.026 s), including vendor financial/analytics isolation and exact fixture counts. Updated browser rehearsal passed (24.4 s), including English/Arabic axe and 390px RTL. Both updated builds are recorded in the roadmap after completion. External monitoring, backup evidence and live provider/merchant checks remain later release gates; the configuration screen does not claim those have passed.
