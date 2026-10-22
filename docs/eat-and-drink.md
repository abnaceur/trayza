# Eat & Drink — Al Reem Island

Eat & Drink is provisioned in **Trayza production** as `hall_eat_and_drink` / `hv_eat_and_drink`, with 336 priced items and 12 stable table codes. Cashier ordering is enabled: orders go immediately to the kitchen and remain unpaid until staff confirm collection at `/cashier`. Online payment is disabled. The live menu is https://app.trayza.tech/halls/eat-and-drink. The 35 unresolved PDF entries remain under review; the 336 published items retain their verified prices. A separate local development copy supports checkout tests.

- Production menu: https://app.trayza.tech/halls/eat-and-drink
- Production staff sign-in: https://app.trayza.tech/staff
- Give each staff account only the permissions it needs. Keep production sign-in details in a private credential store.
- Local menu: http://127.0.0.1:3100/halls/eat-and-drink
- Restaurant menu management: `/menu-management`; venue/tables: `/venue`; service: `/kitchen` and `/runner`; in-person collection: `/cashier`.
- Local account credentials: `.hall-secrets/eat-and-drink-accounts.json` (private, ignored, mode 0600). Contains separate restaurant, venue, kitchen and runner accounts. These use reserved `hall.example` addresses; replace them with real staff identities before deployment. No email was sent.
- Local test QR tokens: `.hall-secrets/eat-and-drink-tables.json`. Printable cards, individual SVG/PNG files and a two-page PDF: `.hall-secrets/eat-and-drink-qr/`. They point to localhost and are local previews.
- **Production QR cards:** `.hall-secrets/eat-and-drink-production-qr/tables.pdf`, plus individual SVG/PNG codes and `print.html`. These use the distinct production tokens and `https://app.trayza.tech`. All 12 individual and 12 printed PDF codes were decoded and matched to their production table URLs.

## Menu fidelity and review

The supplied [32-page scanned PDF](../restaruents-list/CamScanner%2013-10-2026%2021.54.pdf) is the price source. The customer page links an exact, checksum-verified copy. Older online menu prices are not imported.

All **370 numbered entries** are accounted for in [menu.tsv](../data/eat-and-drink/menu.tsv), [catalog.json](../data/eat-and-drink/catalog.json) and [the CSV audit](../data/eat-and-drink/menu-audit.csv). **336 items** have known names and at least one usable price. **35 entries** require review, including item 44, whose Mutton/Beef choices have prices while Chicken does not. Thus 34 entries are excluded entirely, and one is partially available. Unknown choices are unavailable, never free.

Open [the side-by-side review](../data/eat-and-drink/review.html) to compare the original crops and restored illustrations. [needs-review.csv](../data/eat-and-drink/needs-review.csv) lists the precise page, number and missing information. Missing names/prices, cropped values and the `ASP` price were not guessed. Unlabelled slash prices use numbered choices; the owner must supply their serving labels. Printed preparations and priced additions are included. Prices use integer AED fils and the PDF's VAT-inclusive treatment. The ambiguous printed packing-charge note remains in the manifest and is not automatically charged.

**305 food illustrations** were restored with the built-in `image_gen` edit tool. Original PDF crops and the actual extracted brand logo are retained in [images](../data/eat-and-drink/images/). Two dishes were restored individually after their first versions changed the food too much. [generation.json](../data/eat-and-drink/restoration/generation.json), [corrections.json](../data/eat-and-drink/restoration/corrections.json) and [sheets.json](../data/eat-and-drink/restoration/sheets.json) record prompts, source mapping and provenance. These are AI-restored illustrations, not pixel-identical photographs. Most exported menu tiles are 362×362 pixels; the two individual corrections are 1254×1254. Original crops retain the scan's available detail. Owner inspection is needed for obscured fine details and print-size requirements.

## Restaurant information

Mangrove Place, opposite Sky Tower, Al Reem Island, Shams Abu Dhabi, Abu Dhabi, UAE. Phones: +971 2 666 9446, +971 2 666 9466, +971500000000. Website: [eatanddrink.ae](https://eatanddrink.ae/). Address and telephone numbers are supported by the restaurant's [official branch PDF](https://eatanddrink.ae/pdf/34.pdf), alongside the [supplied Google Maps location](https://maps.app.goo.gl/g8fp3RVEz5HiQpv37?g_st=iw).

[Zomato lists 7am–1am](https://www.zomato.com/abudhabi/eat-drink-restaurant-al-reem-island); the customer page links that listing. This is informational, pending confirmation of the weekly schedule. Local ordering remains available for testing. No tax registration number, allergens, legal payment terms, merchant account or real staff contacts were invented.

## Reproduce and operate locally

Use the pinned Node 24 runtime, install root/backend dependencies, run `npm run setup:local`, start local infrastructure and run migrations as described in the root README. Set `HALL_ENABLE_MOCK=true` in the ignored API `.env`. Then:

```sh
npm run setup:eat-and-drink
npm run export:eat-and-drink-qr -- --pdf
npm run verify:eat-and-drink
# Makes and completes an explicitly simulated order:
npm run verify:eat-and-drink -- --order
```

Start the API with `node scripts/backend.mjs dev` and the web app with `npm run dev:customer`. By default, the onboarding script refuses production and remote databases. Its explicit Trayza production mode requires the confirmed origin, a real owner email, the `/onboarding` verified source bundle, the private `postgres/hall` database, and mock payments disabled. It provisions the initial owner only on an empty installation (or a rerun for the same owner), activates the seller for browsing, leaves venue/vendor ordering closed, and creates no payment configuration. The owner can enroll MFA at `/staff`; native administrator routes require it, while operational access follows the existing platform policy. Separate menu/payment approval gates remain intact. Re-running preserves passwords, table tokens and staff menu changes; it only upgrades the original imported photos and fills missing source descriptions. It never fabricates menu approval or live merchant configuration.

Extraction requires Python 3, PyMuPDF and Pillow: `python3 scripts/extract-eat-and-drink-menu.py`. This rebuilds the source catalog and temporary review sheets. `python3 scripts/export-eat-and-drink-restorations.py` applies the saved generated sheets when available; exported WebP assets are included in the workspace deliverables. `python3 scripts/report-eat-and-drink.py` rebuilds the review reports. Temporary PNG sheets and page renders are ignored.

For production, set `HALL_QR_SOURCE` to the production `eat-and-drink-tables.json` and `HALL_QR_OUTPUT` to a separate output directory, then run `npm run export:eat-and-drink-qr -- https://app.trayza.tech --pdf`. The exporter rejects production origins that do not match the token manifest. Changing only the origin does not create tables in another database. Chromium is required for `--pdf` (`npx playwright install chromium`).

## Acceptance and remaining launch inputs

Verified locally: all priced items and option totals against the manifest; all registered asset checksums through the served-media route; all 12 QR mappings; four staff logins; desktop/mobile menu; exact original PDF; QR → basket → AED 160 simulated payment → kitchen acceptance/preparation/ready → runner delivery → completed tracking. All 12 PNG codes and all 12 printed PDF codes were decoded and matched their URLs. Backend/customer type checks, the customer production build, targeted lint and the imported-photo filter passed. Six invalid production/local onboarding configurations were rejected before any application service access.

Before accepting live orders, resolve the 35 source review entries and choice labels, review restored illustrations, provide the restaurant's operational schedule/staff identities and approved merchant details, complete the existing menu/payment approval flow, and generate QR cards against the final public deployment. No real payment acceptance is claimed. Menu browsing and QR setup are separate from activation of ordering.

## Production preparation

The verified source bundle is staged at `/opt/production/trayza/eat-and-drink`, separate from the local test credentials. The encrypted pre-import database/asset backup is recorded in `/opt/production/trayza/eat-and-drink-backup.json`; its authenticated restore drill passed. The recovery key is kept separately under `/etc/trayza/` and is not in this repository. Build/scan logs are under `/opt/production/trayza/`. No email has been sent.

Production import variables: `HALL_EAT_PRODUCTION_ORIGIN=https://app.trayza.tech`, `HALL_EAT_SOURCE_ROOT=/onboarding`, and `HALL_EAT_OWNER_EMAIL` supplied by the user. Mount the source bundle read-only at `/onboarding`, its private `.hall-secrets` directory writable for container UID 1000, and the existing Trayza assets volume at `/data/assets`. Run the compiled `bootstrap-eat-and-drink.js` using the normal production environment. Never copy the local mock database or local credentials into production.

The production import completed successfully with seller browsing active, venue/vendor ordering closed, 35 pending source-review entries, and zero payment configurations. Local mock accounts/payments were not copied. The existing backend runtime was retained; the compiled onboarding script was mounted only for the one-off import.

## Production acceptance — 14 October 2026

`npm run verify:eat-and-drink -- --production` passed against the public HTTPS deployment: all 336 item prices/options, 614 registered asset checksums, all 12 table mappings, owner restaurant/platform logins and access scopes, desktop/mobile menu, exact original PDF, and the QR page's explicit ordering-paused notice. The standalone PNGs and two-page production QR PDF decoded correctly. All eight deployed smoke checks passed. Customer type checks and targeted lint passed. Backend compilation passed.

The released customer image is `trayza-web:eat-and-drink-20261014-r2` (`sha256:d43835be60998a098b2c3d6b0d7cc6b4b905b3768480991db52ce912fc60edad`). The existing backend image remains unchanged. Release/rollback evidence is `/opt/production/trayza/eat-and-drink-release.json`; the pre-import and post-import database/assets backups are encrypted. The pre-import backup passed an authenticated restore drill.

Release scanning found vulnerabilities in the previous customer dependencies. The release updates Next.js to 16.3.8, Sharp to 0.35.5 and source-map-js to 1.2.2. Root `npm audit` reports zero vulnerabilities; the released customer image scan reports zero high/critical findings and three medium findings. See [Next.js image optimization advisory](https://github.com/advisories/GHSA-cjq9-62q9-8jv4), [Next.js ImageResponse advisory](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) and [Sharp advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w). Scan reports are stored with the release evidence.

The initial owner can manage Eat & Drink and invite actual kitchen/runner staff. Before taking customer orders, complete the source review/choice labels, confirmed service schedule, menu approval by the required reviewers, and the restaurant's approved live payment configuration. No real payment or order was created during production verification.

## Cashier ordering — 14 October 2026

The owner requested online payment disabled and immediate kitchen preparation with payment at the cashier. This supersedes the earlier ordering-paused launch state for the published, priced menu. The cashier authorization workflow records the real actor, reason and a hash of the 336 published items and priced options. The 35 unresolved source entries remain in review; unknown options remain unavailable. This does not mark the source review approved or activate an online merchant. Changes to prices, required options or menu membership require renewed cashier authorization; availability changes do not.

Guests scan the same 12 table QR codes, choose food and place their order. Orders immediately enter the kitchen as `PLACED` / `unpaid`. No online provider or simulated charge is involved. At `/cashier`, the restaurant owner or venue manager selects an order and confirms the full amount received as cash or via the physical card terminal. This records an auditable in-person payment once, updates tracking and makes a receipt available. Before collection, the printable document is an order summary. Refunds for cashier payments are arranged directly at the restaurant; the online refund endpoint rejects them.

Cashier records use separate balanced memorandum accounts, with no online provider receivable or platform payout. Unpaid cancellations create no refund and unpaid orders create no capture journal. The database preserves order snapshots and only permits the unpaid-to-paid transition once a matching cashier collection exists. Duplicate submissions and collection retries are idempotent. A background recovery pass completes cashier attempts interrupted before order creation.

The menu uses full contained photographs, square card image areas, clearer prices, searchable categories, mobile category rails and a persistent basket. Pickup ordering patterns were reviewed against [Uber Eats' ordering guidance](https://help.uber.com/en-GB/ubereats/restaurants/article/c%C3%B3mo-solicitar-un-pedido-para-recoger?nodeId=51b6a2ab-4b92-4f1b-ad1e-53980e47b1e1), [Deliveroo's restaurant menu](https://deliveroo.ae/en/menu/dubai/sheikh-zayed-road/leila-downtown) and [Material card guidance](https://m1.material.io/components/cards.html).

Verification: `node scripts/verify-cashier-ui.mjs` exercises local mobile checkout, unpaid tracking, the cashier confirmation dialog and paid tracking; it never targets production. `npm run verify:eat-and-drink -- --production --cashier` checks the live source prices, assets, all QR codes, owner access and cashier presentation without placing an order. Backend integration tests cover concurrent duplicate orders/collections, unauthorized collection, wrong amounts, immutable snapshots, no fabricated online capture, balanced cashier accounting, unpaid cancellation and price authorization.

The backend release can reuse its existing dependency layer through `infra/Dockerfile.backend-overlay` when backend dependency manifests are unchanged. Compile first, copy only the clean `.medusa/server` output to an isolated `server/` build context, and pin `BASE_IMAGE` to the immutable previously deployed image. Do not include environment files, source credentials or local data. Both API and worker must use the new runtime after migrations; rolling back to an online-only backend with cashier orders present is unsupported. Restore only with a reviewed recovery plan, preserving payment evidence.

Release security limitation: the customer image has zero high/critical findings (three medium). The inherited backend runtime has 17 high and one critical dependency findings; its scan threshold did **not** pass. This cashier release does not change those dependencies. The [critical proxy-addr advisory](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) requires a malformed IPv6 trust-subnet configuration; this runtime uses numeric `trust proxy = 1`, and the application's guest/staff limits use the socket peer. The remaining findings require separate dependency maintenance and reachability review. The full results and inherited-layer evidence are in `/opt/production/trayza/cashier-backend-grype.json` and `cashier-inherited-dependency-findings.json`; no clean backend security scan is claimed.

Cashier production acceptance passed: 336 item prices/options, 614 served-image checksums, all 12 QR mappings, owner scopes, exact source PDF, desktop/mobile menu, cashier-only live basket at the exact AED 160 example price, staff cashier access, and all eight deployment smoke checks. No production order or payment was created. Local verification exercised actual order creation, immediate kitchen routing and cashier collection. API, worker and web are healthy. Images: backend `trayza-backend:cashier-20261014-r2` (`sha256:340991062b5c3186fad00232b0f64444358f95a9184342355eef7b61565d27fb`); customer `trayza-web:cashier-20261014-r1` (`sha256:ea9185d029e799df409a845f8babc00e8b647337f1428a01689da5026253a7d0`). Release evidence: `/opt/production/trayza/cashier-release.json`.

## Menu navigation and ordering entry — 19 October 2026

Eat & Drink now displays its published dishes in one continuous menu. Category buttons scroll to the matching section with an offset for the sticky search/category controls; search, price filters and display modes remain available. Other restaurant menus retain pagination.

The Eat & Drink route layout now provides the restaurant-scoped dining context for both its main menu and nested restaurant URL. This fixes the previously inactive basket and dish-order buttons. A visible **Start order** button opens the table connection dialog. Guests use their own table QR link, then continue with their selected dish and quantity to the existing cashier checkout. Cashier ordering was already enabled; this release changes the customer entry point, without changing restaurant authorization or payment configuration.

Regression command: `CHECK_ORIGIN=http://127.0.0.1:3100 EAT_TABLE_MANIFEST=/path/to/eat-and-drink-tables.json node scripts/verify-eat-menu-navigation.mjs`. Omit the manifest to check navigation and dialogs only. The optional table check adds a dish to a private guest basket and reaches the cashier checkout; checkout submission is blocked by the verifier, so it never places an order.

Released customer image: `trayza-web:menu-ordering-20261019-r3`. Live desktop/mobile category navigation, search, order buttons, table connection, selected quantity and cashier checkout passed, along with all eight deployment smoke checks. Type checking, targeted lint and the production build passed. The released image scan reports zero high/critical findings and three medium findings. Evidence and rollback details: `/opt/production/trayza/menu-ordering-release.json`. No test order or payment was submitted.

## Mobile category sidebar — 20 October 2026

On mobile screens up to 700px wide, **Categories** beside the horizontal category list opens a full-height sidebar. It lists every category with its dish count and highlights the selected category. Selecting one closes the sidebar and scrolls to its section below the sticky controls. The close button, backdrop and Escape dismiss it; focus remains within the open dialog and background scrolling is locked. Resizing to desktop closes the sidebar.

Customer image: `trayza-web:menu-categories-20261020-r1`. Candidate checks passed at 320px, 390px and 700px, with desktop navigation checked at 1440px. Existing desktop/mobile menu navigation, search and ordering-entry checks also passed. Type checking, targeted lint and the production build passed; the image scan reports zero high/critical findings and three medium findings. Release evidence and rollback configuration are recorded in `/opt/production/trayza/menu-categories-release.json`.
