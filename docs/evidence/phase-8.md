# Phase 8 — connected kitchens, runners and guest tracking

Status: verified locally, 2026-09-09.

Implemented a connected bilingual tablet KDS with paginated database synchronization, explicit sound enablement, queues/timers, required rejection reasons, preparation estimates, item sold-out and timed pause controls, scoped device heartbeat and printable tickets. A persisted per-tab command retains its key/version across refresh; offline actions remain visibly pending and cannot masquerade as accepted server state. Conflicting updates require review. Venue staff can see offline devices and routing failures.

The runner board groups ready vendor orders by table/master order. Combined claims, release and delivery are atomic; competing runners cannot take the same ticket. Reporting an exception records an attributable fulfillment issue. Guest tracking uses hashed, scoped, expiring capabilities supplied through fragments/request bodies, shows independent kitchen states and a printable payment receipt, and supports opt-in foreground browser alerts. No SMS delivery is claimed.

Ordinary vendor/kitchen/runner sessions can renew before their 30-minute idle expiry while a service screen is active, capped at eight hours from initial login. Venue/platform administrator sessions cannot use this endpoint. Fresh credentials, session revocation and assignments remain authoritative.

Executed: four PostgreSQL HTTP scenarios pass (38.051 seconds), covering tracking ownership/revocation, atomic competing runner claims/delivery, scoped heartbeat and idle/absolute/privileged session boundaries. Both application type checks pass. The connected three-kitchen/runner/guest Playwright rehearsal passes (43.0 seconds), including offline command recovery and initial Arabic mobile/axe checks. Backend production build passes (15.91 seconds); customer production build passes. Screenshots were inspected. A readiness notice was corrected to translate stored vendor labels when switching language.

Limitations: notifications currently cover the open browser; approved external SMS/background delivery remains a provider dependency. The tracking screen's order-again link opens current menus at the same table; automatic item-copy reorder remains on the feature completion list. Final tax invoice rules and real payments remain Phase 9/10. No production pilot is active.
