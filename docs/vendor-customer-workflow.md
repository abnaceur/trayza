# Vendor-to-customer development workflow

## Connected path

1. Vendor signs in at `http://127.0.0.1:7101/seller`, selects their store, and opens **Food hall menu**. Create a category and dish, set price/availability, choose pickup and/or table delivery, then open the kitchen. New dishes start unavailable until explicitly enabled. Venue closure and scheduled hours still apply.
2. Customer menus use the operational catalog. Reem pages retain restaurant branding and explicitly unpriced research previews; priced items, availability and uploaded images come from the backend, refreshed on navigation/focus and every 30 seconds. Unpriced previews cannot be ordered.
3. Customer scans a genuine table QR (`/q/<token>`). Reem’s **Order / View basket** accepts that QR link and verifies the hall before continuing. Dish links carry only an item ID and quantity, never a trusted price. The operational ordering screen handles required modifiers, shared cart, server totals, current availability, fulfillment compatibility and checkout terms.
4. Development payment uses **Complete training payment**. Confirmed payment creates kitchen orders and customer tracking; a failed payment returns to the basket. Never enter real card details in mock mode.
5. Vendor opens **Food hall orders**: Accept → Start preparing → Mark ready. Pickup orders finish with **Confirm collected**. A rejection requires a reason and creates a refund request for authorized venue review; it does not promise an immediate refund.
6. For table delivery, a floor runner signs in at `http://127.0.0.1:3100/staff`, opens `/runner`, claims ready kitchens and confirms delivery. Customer tracking follows server state and shows the receipt. Vendors cannot impersonate runners or complete another vendor’s orders.

Menu and order writes use existing assignment checks, audit reasons, idempotency keys and optimistic versions. A failed refresh disables order actions until current state is available. Orders refresh every five seconds and support pagination.

## Advanced workspaces

The vendor menu links to `/menu-management` for photo upload/cropping, modifiers, dietary/allergen details, tax, hours and timed pauses. This workspace currently requires a separate staff sign-in using the same assigned account. Refund review and statements remain in `/settlements`; kitchen device pairing/heartbeat is in `/kitchen`. Native Mercur Products/Orders are a separate commerce catalog and are not duplicated.

Set `VITE_HALL_WEB_URL` when building the vendor portal to change the operational-workspace link (default local port 3100).

## Local rehearsal

Use the fictional Courtyard hall and its existing table QR from `/venue` for a complete mock-payment rehearsal. Credentials come from the ignored backend environment (`HALL_DEMO_PASSWORD`); do not commit them.

```sh
node --env-file=apps/backend/packages/api/.env node_modules/@playwright/test/cli.js test tests/ui/vendor-customer-workflow.spec.ts tests/ui/vendor-food-menu.spec.ts
node --env-file=apps/backend/packages/api/.env node_modules/@playwright/test/cli.js test --config playwright.staff.config.ts tests/staff/guest.spec.ts tests/staff/kitchen.spec.ts tests/staff/menu.spec.ts
```

These checks create fictional training orders and audited development menu edits. No external payment is taken.

Verified locally on 10 September 2026: 14 Reem UI checks (including all 43 restaurant pages and 320–1440px layouts), 3 native vendor/customer checks, 3 staff/guest/menu browser checks, and 15 domain tests passed across the final targeted runs. Customer, backend, vendor app and vendor Vite-config TypeScript checks passed. The vendor menu regression compares the saved operational item version against the public catalog. The native pickup rehearsal confirms every order transition and customer completion; the three-kitchen runner rehearsal covers table delivery and offline action recovery.

The vendor development server also invalidates the sidebar registry when route files change; the upstream route watcher alone left newly created pages missing from navigation.

## Reem launch gates

Reem remains closed: research dishes are not restaurant-approved, and its local seed has no tables/QRs, kitchen devices or active payment configuration. Provision these through the existing venue/operations workspaces, verify menus and translations with each operator, configure the intended payment provider, and rehearse service before opening. Live wallet acceptance, webhook deployment, production image permissions, multi-hall pilot limits and bank payouts are not certified by development tests.
