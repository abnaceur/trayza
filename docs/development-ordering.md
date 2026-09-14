# Development mock ordering

Run `npm run dev:ordering` after seeding Reem Mall and Al Wahda Mall. This explicitly opens their local menus, enables active items with positive prices, clears simulated service-hour restrictions, and prints one development table/QR link per hall. Existing accounts and menu approvals are unchanged. Unpriced import references are not converted into products.

The command refuses production, non-local databases, disabled mock payments, enforced menu approvals, and existing non-mock payment configurations. It does not create merchant credentials, restaurant sign-offs or payouts. Checkout uses the existing **Complete training payment** simulation; no actual food is ordered.

Use the printed QR links to enter a hall, select a dish, open the basket, choose pickup or table delivery, accept the checkout terms and complete the training payment. The resulting simulated order appears in that restaurant's vendor order queue.

Opening these halls intentionally changes the default closed research fixture. Browser tests that assert research halls are closed must run against their original isolated seeded environment, not this open local demo. The opt-in `tests/ui/development-ordering.spec.ts` instead tests both open halls; set `HALL_TEST_DEVELOPMENT_ORDERING=true` and the printed tokens as `HALL_TEST_QR_hall_reem_mall` and `HALL_TEST_QR_hall_al_wahda_mall`.

Do not run research bootstrap imports while ordering is open. Close the hall through the venue workspace before importing again. Never promote the development database to production: production requires independently approved menus, verified merchant setup and release evidence.

Verified locally on 11 September 2026: both hall QR-to-mock-payment browser checks passed (18.5 seconds together). The ordering menu renders 48 dishes initially with a bilingual load-more control, avoiding thousands of simultaneous food cards. Backend/customer type checks and lint passed. Test checkouts create simulated paid orders; these are development records, not restaurant-approved transactions.
