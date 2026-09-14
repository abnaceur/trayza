# Restaurant themes and QR print designs

Implemented original Modern Market hall styling and four version-one restaurant themes: Fresh (default), Street, Signature and Café. Existing editorial images are retained; vendor-owned uploaded logos/covers override them after publishing. No third-party template code or newly scraped images were imported.

## Vendor setup

- Admin: Operations → Vendors → Add vendor includes the initial theme. A new restaurant still starts closed; a theme does not approve or open it.
- Vendor: Food hall menu → Make this restaurant yours. Alternatively, Menu management → Appearance in the shared staff workspace.
- Choose theme, accent, logo and cover; preview mobile/desktop and English/Arabic direction. Preview cards are explicitly illustrative, not fabricated menu products.
- Save draft persists privately. Publish requires branding/image-rights confirmation. Uploads use the existing image re-encoding and ownership validation.
- The published theme is used on the public restaurant page and when that vendor is selected in table-QR ordering. Prices, cart, checkout, fulfilment, category scrolling and sticky/mobile filters retain their existing behaviour.

Themes are allowlisted; colours require at least 4.5:1 contrast against white. No arbitrary CSS or image URLs are accepted. Invalid/legacy tokens fall back to Fresh. Appearance mutations use the existing scoped, versioned and idempotent menu workflow and audit trail. They do not change menu approval hashes or approval status. Menu-content changes continue to require the existing review process.

Native account registration is unchanged: hall provisioning remains admin-controlled. Theme selection is part of restaurant setup in the vendor's hall menu workspace, not a new public self-service registration system.

## QR table artwork

Venue → Tables → QR print design → Download printable cards. Choose an A6 two-sided table tent (print on A3, cut/fold and place in a holder) or a 90 × 120 mm sticker. The HTML file includes bilingual ordering instructions, venue branding, table identity, the original table link and a 600px QR image with four-module quiet zone. Configured venue logos are embedded for printing.

Only active tables in active zones with usable QR codes are exported. Existing QR tokens and table routing are unchanged. Print at 100% on matte stock and physically test multiple phones before rollout. A localhost URL cannot be scanned from another device; production cards need the configured publicly reachable web origin. The fallback address is the full durable table URL, not a separately implemented short-link service.

## Deployment

Run `npm run db:migrate` before deploying code that reads the new `appearance` and `appearance_draft` JSON columns (Migration20260912090000). The migration was applied to local development. Existing vendor menus default to Fresh without editing their menu content. Do not run a down migration unless intentionally discarding saved appearance settings.

## Verification

- Domain theme token/contrast tests.
- Backend menu integration: draft/publish, cross-vendor denial, unsafe themes/colours/assets, replay and stale version protection, unchanged approval snapshot and public theme response.
- Browser theme setup, narrow-screen overflow, RTL preview, accessibility and customer theme propagation.
- QR document escaping, unsafe URL rejection, two-sided layout and content fit.
- Existing two-hall mock checkout and sticky/mobile category regression tests.

Physical print/device certification and production deployment are separate rollout checks.
