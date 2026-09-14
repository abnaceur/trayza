# ADR 0001 — Marketplace foundation evaluation

Date: 2026-09-09. Status: accepted for continued development; production gates remain open.

Preferred: Mercur 2.3.3 on Medusa 2.20.1, exact generated starter versions. Source: https://github.com/mercurjs/mercur (accessed 2026-09-09). The official application generator was used rather than cloning the upstream development repository. Preserve its nested API/admin/vendor workspace conventions initially. Generator selected npm; retain it with lockfile.

Observed: Node 20 fails in installer dependencies (`Set.union`); Node 24.16.0 runs the generator. Use Node 24 consistently in dev/CI/runtime. Starter includes unsuitable demonstration credentials and general-commerce seed content; these must not reach production.

Gate: persisted three-seller cart, one verified test capture, one parent/group with three seller orders, replay no duplicate, seller isolation and vendor-specific refund extension proof. No architecture go decision until executed evidence. Direct Medusa fallback only for demonstrated critical blocker, not assumptions.

## Installation evidence and corrections

- npm rejected starter `react-hook-form@7.49.1` against resolver 5.4.0 peer `^7.55.0`; pinned compatible 7.87.0. No legacy-peer bypass.
- First migration rejected Medusa 2.20.1: Mercur 2.3.3 bundles a required core-flows patch explicitly supporting >=2.17 <2.19. Pinning Medusa 2.18.0 and UI 4.1.19 to match the published Mercur package's development versions; do not disable the shipping patch.
- Source inspection: stock split workflow creates child records before payment authorization. Added an initial validation hook requiring a matching server-recorded capture before any order creation; execution tests pending.
- Mercur shared products have selling eligibility, not vendor ownership. Explicit product/seller links are insufficient to guard edits. Private menu authorization still requires custom middleware/workflow guards and tests.
- Actual `withMercur` source defaults RBAC to false, contrary to bundled configuration prose. Project config explicitly enables it.
- Integration harness sets `DB_HOST=localhost` because Medusa's test helper applies SSL to other host strings; uses ephemeral HTTP ports and independent generated databases. This does not relax production transport requirements.
- Four kitchen fixtures seed successfully. Unit-only money/commission/refund proof passes; persisted checkout acceptance remains in progress.

## Reproduced checkout replay defect

The integration test observed two different order-group IDs from sequential completion of the same captured cart. In the published 2.3.3 workflow, the existing group query requests only `cart_id` while the branch reads `data.id`. A narrowly scoped patch adds `id` to that projection. `patch-package` pins this correction to 2.3.3 and installation must fail if it cannot apply. Sequential and concurrent replay regression checks are required before acceptance. The upstream order-group model lacks a unique cart constraint; persistent uniqueness and cross-process locking remain required in Phase 7.

Final local acceptance: docs/evidence/phase-1.md. The current tested pin is Medusa 2.18.0, superseding the initial generated 2.20.1 candidate above.
