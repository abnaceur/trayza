# Platform logic review — 10 September 2026

Scope: local code-path review across discovery, menu management, authentication/authorization, cart/checkout, payment, kitchen/runner operations, settlements and venue provisioning; selected runtime/database checks. This is not a full security audit, live payment certification, or a claim that every flow has been exercised.

## Fixed in this change

The native vendor Products page queries the Mercur commerce catalog, while seeded restaurant dishes live in `hall_food_item`. Copying them into commerce products would create another source of truth without connecting food-hall ordering.

- Added `/seller/food-menu`, registered in the vendor sidebar, using the existing authenticated `/hall/staff/access` and `/hall/operations/menu` APIs.
- Vendors see their assigned restaurants and seeded dishes, edit names/prices/availability, and configure pickup/table delivery. Writes reuse `manageMenu` with version checks, reasons and audit records.
- Added a banner on native Products pointing to Food hall menu. Native commerce products remain intact.
- Added request types to the existing menu route so the generated SDK accepts its actual request shape. No authentication or permission gate was relaxed.
- Added credentialed CORS on the two reused hall API routes, allowing only exact configured vendor origins. Previously the browser portal could not read these BFF-oriented APIs. Untrusted origins are denied; session and permission validation still run.

## Original findings and current disposition

The connected implementation is documented in [Vendor-to-customer workflow](vendor-customer-workflow.md). The rows below distinguish completed integration from launch configuration.

## Remaining gaps / constraints

| Priority | Area | Finding and evidence | Required work |
| --- | --- | --- | --- |
| Implemented | Public Reem catalog | Customer pages now load the public scoped operational catalog; only branding and unpriced previews remain static. | Approved asset import and restaurant verification remain launch work. |
| Implemented | Checkout | Removed browser-simulated orders. Reem verifies a table QR and hands item ID/quantity to the shared operational cart, checkout, payment and tracking flow. | Reem ordering remains closed pending onboarding. |
| P0 before live launch | Venue onboarding | Local DB: Reem has zero tables and zero kitchen devices, ordering is closed. | Provision tables/QR codes, kitchen destinations/devices and operating staff; rehearse pickup and runner delivery. |
| P0 before live launch | Payment readiness | Local DB: Reem has zero active payment configurations. Provider registry supports mock and Tap. Wallet availability is delegated to hosted checkout (`src_all`), not an independently verified Apple/Google Pay integration. | Configure and test the intended provider, merchant/split destinations, public HTTPS return/webhook URLs, wallets on compatible devices, refunds and reconciliation. No live provider calls were made in this review. |
| P0 before live launch | Menu verification | 43 vendors, 379 priced operational items, zero available. JSON also includes 50 unpriced reference items. Selections are not complete or restaurant-approved; required Arabic names initially reuse English. | Vendor approval of prices, translations, tax, modifiers, dietary/allergen information, availability and outlet/branch identity. Keep unknown-price items non-orderable. |
| P1 | Multi-hall rollout | `operational-command.ts` rejects activation when another hall is active (`ONE_ACTIVE_PILOT_VENUE`). `create-hall-vendor.ts` and operational creation enforce the five-vendor pilot limit. The Reem bootstrap bypasses these standard provisioning paths. | Decide rollout limits, update provisioning consistently, then test venue isolation and multi-hall operations. Multi-hall schema support is not equivalent to a complete multi-hall launch workflow. |
| Implemented | Basket limits | The shared cart enforces the five-kitchen limit and has a customer-facing explanation. | No separate unrestricted demo basket remains. |
| Implemented | Fulfillment | Checkout uses server-intersected modes and a QR-verified table. | Mixed pickup-only and delivery-only kitchens require separate orders. |
| Partial | Images | Customer pages prefer operational uploaded images/logos, with researched assets as presentation fallbacks. Existing Reem item image IDs remain unset. | Import approved scoped assets and verify reuse permissions. |
| Partial | Vendor workflow coverage | Native portal supports category/item creation, edits, availability, kitchen closure and fulfillment. It links to the full advanced editor. | Advanced photos/modifiers/hours still use a separately authenticated workspace. |
| Implemented / partial | Operations navigation | Native Food hall orders exposes paid orders, kitchen transitions, rejection requests and pickup completion. Table delivery uses the authorized runner workspace. | Refunds/settlements and device heartbeat still use dedicated operational screens. |
| P1 | Settlement / money movement | `close-settlement.ts` closes an audited accounting period after reconciliation checks. That operation itself does not initiate a bank payout. Tap supports provider-split destinations, separately configured. | Verify the chosen settlement model and actual payout responsibility. Do not equate an accounting close with a completed bank transfer. |
| Implemented | Persistence | Browser-simulated baskets/orders were removed; QR ordering uses versioned server carts and tracking. | Cross-device access follows existing guest/order credentials, not automatic account synchronization. |
| P2 | Language coverage | The new vendor food-menu extension is English; the dedicated operational menu workspace has bilingual controls. Public researched Reem names are not fully localized. | Complete translations, RTL review and locale-consistent navigation across all surfaces. |

## Existing logic found (not missing)

- Hall permissions are scoped by persisted assignments, active venue/vendor/seller state, expiration, and MFA where required (`staff-access.ts`, `hall-access/policy.ts`).
- Menu writes check item/category ownership, tax policy, optimistic versions and command keys; they keep audit records (`menu-management.ts`).
- The QR-backed ordering flow uses server quotes, inventory/availability checks, modifier validation, fulfillment intersection, and bounded quantities (`guest-cart.ts`, `cart-quote.ts`, `menu-schema.ts`).
- Payment confirmation, refunds, recovery, routing, order-state transitions, ledger posting and settlement reconciliation exist as backend workflows. Their presence does not certify a live Reem configuration.
- Production configuration fails closed on unsafe demo/payment settings; domain tests cover access, financial rounding, order transitions and runtime guards.

## Validation

- Domain suite: 15 tests passed.
- Backend and vendor TypeScript checks passed during implementation.
- Local vendor browser regression passed: normal login/store selection, six Punjab Grill items, audited no-op item save, cross-restaurant read denial, untrusted-origin denial, and Products-page navigation. Extended coverage also checks cross-restaurant write denial and an audited no-op service-options save.
- Deliberately did not enable Reem ordering, alter reference prices, create live payment configurations, send invitations, or initiate external payments.

Next launch work: finish Reem onboarding and restaurant approval, consolidate remaining advanced workspaces where needed, resolve multi-hall pilot limits, and certify live payments. Development integration does not remove these gates.
