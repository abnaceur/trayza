# Al Wahda Mall development hall

Customer: http://127.0.0.1:3100/halls/al-wahda-mall

Vendor: http://127.0.0.1:7101/seller/login → select the restaurant → **Food hall menu**.

Run `nvm use` and `npm run setup:al-wahda-mall` with the local development database running. The additive bootstrap creates `hall_al_wahda_mall`, 42 sellers/member logins, vendor-admin assignments and closed menus. Individual generated credentials are in `.hall-secrets/al-wahda-mall-accounts.json` (0600, git-ignored); emails use `<restaurant-slug>@al-wahda-mall.hall.example`. These are independent local demo accounts, not accounts operated by the restaurant brands. No invitations are sent.

## Research scope and provenance

Researched 2026-09-10 against all pages of the mall’s [Restaurants](https://alwahda-mall.com/store-categories/restaurants) and [Fast Food](https://alwahda-mall.com/store-categories/fast-food) categories. There are 42 distinct outlets after deduplicating Jollibee and Halla Shawarma. The collection covers both food courts and other mall restaurants, with area filters. It does not include every cafe or historical/map-only tenant. Locations are cross-checked against the official second- and third-floor plans linked in `data/al-wahda-mall.json`; Almaty Kaz’s precise mall area still needs confirmation.

The manifest contains 3,751 menu entries: 3,538 with positive published reference prices, plus 213 unpriced/variant-dependent previews. Each restaurant records its source URL, source branch and coverage notes. Sources include branch-specific public Talabat/Deliveroo menus and official restaurant menus. Fourteen outlets use explicitly labelled other-branch fallbacks. Delivery menus are not guaranteed to match in-store menus or prices. A complete, current, restaurant-approved menu cannot be claimed from public sources alone.

- Red Tart’s official Wahda range has names but no published prices.
- PotetoGo’s mall page publishes its concept range (baked potatoes, loaded fries and slush drinks), not an itemized priced menu. Online alternatives were checked; no prices were invented.
- Nando’s ambiguous upgrade/variant prices remain unpriced previews.
- Taste of Korea uses the **Al Wahda Mall** PDF, not the similarly named Cristal Hotel menu. Buffet/package and BBQ add-on entries retain their qualifying category; separate hotel promotions and dessert sub-brand pages are excluded.
- Talabat modifiers are not imported from incomplete choice data. Items with options require vendor review. No descriptions or allergen/dietary guarantees are copied.

## Safety and existing data

The hall is ordering-closed, vendor kitchens are closed, and imported priced items are unavailable. Unknown prices remain customer research previews and are **not** seeded as free products. Red Tart and PotetoGo therefore need vendor-entered prices before operational products can be created. The bootstrap refuses production/nonlocal databases and ordering-enabled research halls.

Re-running does not reset credentials, reopen kitchens or replace vendor menu edits. Seller names are hall-qualified when creating the new hall’s records to avoid global seller-name collisions with Reem; public menu names remain the restaurant’s name. Account assignments use independent vendor IDs and venue scopes. Existing Reem accounts and menus are preserved.

The customer pages read authoritative priced items, prices and availability from `/hall/catalog/hall_al_wahda_mall`; vendor changes are reflected on refresh. Static data supplies research provenance, branding and unpriced previews only. QR connection checks this hall’s ID before handing over to the real ordering flow. No tables, fake orders, real payment configuration or merchant authorization are fabricated by this import.

## Images

`al-wahda-mall-media.json` records local asset paths and original source URLs. Published restaurant logos and exact-name matched food photos are used for the independent demo. Unmatched dishes use a labelled logo fallback, never an unrelated dish photo. Public availability is not a commercial reuse licence; obtain appropriate permission before production use.

The hall hero is the mall’s official dining photograph: https://alwahda-mall.com/media/fdofe2u4/food-img.png?height=1000&width=1000.

`scripts/research-al-wahda.mjs` reads public Talabat menu data and prints factual fields; `scripts/research-nandos.mjs` handles the official Nando’s menu; `scripts/research-al-wahda-images.mjs` downloads published binary assets and prints a candidate media manifest. Review output before applying it; these scripts never enable ordering or replace vendor edits.

## Checks

`npm run typecheck:customer`, `npm run typecheck`, and `npx playwright test tests/ui/al-wahda-mall.spec.ts tests/ui/al-wahda-vendor.spec.ts tests/ui/reem-mall.spec.ts`.

Before launch, restaurant operators must approve branch identity, complete menus and modifiers, prices/taxes, translations, image rights, allergens and service availability; an operator must configure the hall, tables/QRs and payments and explicitly open ordering.
