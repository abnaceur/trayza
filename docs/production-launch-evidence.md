# Production launch evidence

Code completion does not approve a restaurant, certify wallets, or authorize a payout.
Keep the following evidence in a private JSON file, not in source control. Run
`npm run check:production -- /absolute/path/release-evidence.json` with the
production environment loaded through your secret manager. The command is read-only,
prints failure codes only, and does not activate service.

The file requires `version: 1`, the exact clean release Git `commit`, `payout_model`
(`mall_manual` or `provider_split`), and `images` containing digest-pinned `backend`,
`customer`, `edge`, and `postgres` references. Each `signoffs` entry requires
`status: "passed"`, a named `reviewer`, an evidence `reference`, and `verified_at`
in ISO format within the last 30 days.

Required sign-offs:

- `remote_ci`: clean checkout, all suites, and production artifacts.
- `security_scan`: current artifact/SBOM and secrets scan, with residual risks reviewed.
- `load_test`: actual hall/menu scale, checkout and kitchen polling under expected concurrency.
- `merchant_acceptance`: merchant account, card authentication, failures, duplicates, refunds and reconciliation.
- `wallet_acceptance`: enabled Apple Pay/Google Pay merchant methods tested on compatible devices.
- `payout_operations`: agreed collection/payout model, approval responsibilities, transfers and reconciliation.
- `restaurant_authorizations`, `image_rights`, `menu_arabic_allergens`: actual branch-owner approval and evidence, not scraped data.
- `physical_devices`: tables, QR placement, kitchen/runner devices, browser/RTL/accessibility acceptance.
- `offhost_restore`: restore on a replacement host using separately recovered keys.
- `monitor_alerts`, `notification_delivery`: external monitoring and approved email/SMS delivery exercised.
- `owner_signoff`: named launch owner accepts the evidence and controlled launch window.

This validates the presence and freshness of records, not the truth of their claims.
The launch owner must inspect each referenced artifact. Never reuse test-fixture sign-offs.

## Multi-hall and publishing

Native admin: `/dashboard/food-halls`. New halls start inactive and ordering-disabled.
Operational workspaces retain the selected `venue_id`. Publishing a hall for browsing
is separate from enabling checkout. `HALL_MAX_ACTIVE_VENUES` and
`HALL_MAX_VENDORS_PER_VENUE` are optional capacity caps; zero/unset is uncapped.

Vendor advanced menu: `/menu-management`, with **Imported references** and **Approval** tabs.
Unknown prices remain nullable references. Converting one requires an explicit price
and a complete item; dismissals require an audit reason. Submission requires resolving
all pending references and confirming the verification checklist. A different venue
administrator approves the submitted snapshot. Content edits return approval to draft.
Production always requires approval; use `HALL_REQUIRE_MENU_APPROVAL=true` to exercise
the same gate locally. Approval does not open a kitchen or enable venue checkout.

## Native panels in production

Build both `infra/Dockerfile.customer` and `infra/Dockerfile.edge`. The edge includes
the static admin/vendor panels and serves them on the same HTTPS origin as the customer
and operational workspaces. Only designated authenticated panel APIs are exposed under
`/backend`; the payment callback host remains restricted. The web workspace forwards only
the native session cookie to its fixed backend when no separate staff token exists.
Backend session revocation, credential checks, MFA and hall/vendor permissions still apply.
Do not deploy the panels on unrelated origins and assume their cookies will be shared.

Real restaurant data, merchant credentials, remote CI/registry/hosting access and the
payout operating model must be supplied before production acceptance can finish.
