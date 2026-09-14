# Phase 4 verification — venue, seating and QR

Verified locally 2026-09-09. This phase does not enable paid ordering or establish pilot readiness.

Implemented: persisted bilingual venue profile, address/support/TRN metadata, weekly Dubai opening hours, temporary closure, delivery/pickup choices; seating-zone and table create/edit/disable; versioned/replay-safe mutations and reasoned audits; 256-bit QR generations, rotation, revocation, optional expiry, last-resolution/count diagnostics; self-contained printable card download; bilingual mobile scan arrival, invalid code and connection recovery. The local seed contains two zones and thirty tables. A local-only venue@hall.example fixture uses the generated HALL_DEMO_PASSWORD and a venue_admin assignment, without a native platform role.

Executed evidence:

- Two PostgreSQL/HTTP integration scenarios passed (25.2 seconds): concurrent command replay, payload mismatch, scope denial, anonymous denial, stale versions, concurrent QR rotation, old-code revocation, expiry, disabled/foreign seating, closure and UAE hours, audit persistence and no internal-ID exposure.
- Connected browser scenario passed (29.4 seconds including servers): login, 30-card download, real QR rotation, rejected old URL, correct new table, English/Arabic, 320px reflow. Automated axe checks found zero violations on venue English/Arabic and arrival English/Arabic. Arabic arrival screenshot manually inspected.
- API and customer TypeScript checks passed before the final documentation pass. Backend production build passed (15.65 seconds); Next production build passed, including the new venue and dynamic QR routes.
- Migrations and rerunnable local fixtures executed successfully. npm dependency install completed offline after registry audit metadata requests timed out; no upstream versions were broadly upgraded.

Screenshots: [venue English](../design/screenshots/venue-tables-en.png), [Arabic arrival](../design/screenshots/table-arrival-ar.png).

Known limitations: scan counts are resolution requests, not unique scans; generated localhost cards need a reachable configured origin for separate physical devices; logos/image uploads belong to Phase 5; real menus/cart/payment are subsequent gates. No staging or production launch occurred.
