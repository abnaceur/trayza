# Reem Mall development catalog

For the separate **Al Wahda Mall** hall, use `npm run setup:al-wahda-mall` and see [Al Wahda research, accounts and coverage](../docs/al-wahda-mall.md). Customer collection: http://127.0.0.1:3100/halls/al-wahda-mall.

Run `nvm use` then `npm run setup:reem-mall` with the local infrastructure running.

- Creates the separate `hall_reem_mall` venue, 43 seller/member accounts, scoped vendor-admin assignments and vendor menus.
- Credentials are generated individually in `.hall-secrets/reem-mall-accounts.json` (0600, git-ignored). No invitations are sent. These are development accounts, not accounts operated by the actual restaurants.
- Customer collection: `http://127.0.0.1:3100/halls/reem-mall`. Vendor portal: `http://127.0.0.1:7101/seller`.
- Re-running adds new records without resetting passwords, replacing existing prices or overwriting vendor edits. It refuses production/non-local databases and ordering-enabled Reem venues.
- This local fixture uses the hall services directly, like the existing seed. It does not raise the five-vendor production pilot provisioning limit or change checkout limits.

`reem-mall.json` contains the 43 names from the [official dining directory](https://www.reemmall.ae/dine/), researched on 2026-09-10. It covers dining outlets across the mall, not only the food court. Each entry records its published source and source branch. Some menus use explicitly labelled UAE/other-branch fallbacks. Selections are not exhaustive, not restaurant-approved and may contain stale prices. No proprietary descriptions, allergen guarantees or invented prices are imported. Published image assets and their provenance are documented separately below.

The source file is a **research snapshot**. Public pages now read priced items, prices and availability from the operational menu service, so vendor edits are reflected on refresh. Static data supplies branding, provenance and unpriced previews only. The customer UI includes clickable dish details, category/search/price/photo filters, sorting and card/list/grid views. Ordering hands off to the existing server-backed QR basket, payment and tracking flow only after validating the selected hall. Research halls remain closed until operator and restaurant approval. Known positive prices are seeded as unavailable hall food items for vendor review. Null prices remain browse-only reference items, never free products. English names are retained in required Arabic fields until reviewed translations are supplied.

Before real ordering: verify outlet identity, complete items and modifiers, pricing, tax treatment, translations, allergens, availability and restaurant authorization. Review the venue and vendor closures explicitly; the bootstrap never enables ordering.

## Images

The mall introduction background (`mall-introduction.jpg`) is sourced from the official homepage: https://www.reemmall.ae/wp-content/uploads/2026/08/Reem_Mall_4-1568x1046.jpg. It is credited in the hero and used for this independent development demo only; obtain appropriate permission before production reuse.

`reem-mall-media.json` maps restaurant logos and exact-name matched dish photos to local raster assets in `apps/customer-web/public/images/reem-mall/`. Each asset retains its original URL and source page. Logos come from the mall directory; menu photos come from the restaurant's published menu or a labelled branch source. Menu pages expose image credits. Public availability is not a commercial reuse licence: obtain permission before production use. No generated or unrelated food photos are presented as actual dishes.

Run `node scripts/research-reem-images.mjs` to download source assets and print a candidate manifest for review. `--extra-only` checks supplemental branch menus. It does not modify menu facts, prices, database records, or the manifest; review the printed JSON before updating the manifest. Existing mappings are retained. Images are served locally through Next.js image optimisation without widening the content security policy. Unmatched dish photos use a clearly labelled restaurant-logo fallback.

Checks: `npm run typecheck`, `npm run typecheck:customer`, `npx playwright test tests/ui/reem-mall.spec.ts`.
