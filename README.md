# Trayza · Unified Food Hall

One QR code and one checkout, even when everyone orders from a different kitchen.

<p align="center">
  <img src="docs/portfolio/trayza.webp" width="552" alt="A layered burger and striped drink with a small green order confirmation flag.">
</p>

Scan a table code, add dishes from two kitchens and follow the order through checkout. Each kitchen sees its own items, while the runner sees what is ready for the table.

This repository contains the bilingual UAE pilot. The walkthrough uses simulated payments. The [domain model](docs/domain-model.md) explains how guest, kitchen and runner views share the order.

`TypeScript` · `Next.js` · `React` · `PostgreSQL` · `Redis`

[Watch the demo · 5:09](video/stakeholder-walkthrough.mp4) · [Run the pilot](#start-here)

## Project notes

One QR, multiple kitchens, one payment. UAE first-pilot implementation.

**Release status: verified local pilot candidate; public launch and Tap sandbox/live activation remain blocked by external setup.**

The implementation includes bilingual ordering, kitchens, runners, menus, venue operations, configurable Tap/mock payments, refunds, immutable settlement records and operational monitoring. See the [handoff](docs/pilot-handoff.md) for evidence, local URLs and the remaining launch inputs.

The bilingual Trayza landing page is at `/`, with plan enquiries, an isolated `/demo`, and a platform-admin inbox at `/enquiries`. The dining directory is at `/halls`. See [marketing and subscription intake](docs/marketing.md) for pricing, verification and deployment configuration.

## Start here

Use Node 24.21.0 (`nvm use`) and Docker Compose. Run `npm run dev:full` to install missing dependencies, create local secrets, start the isolated PostgreSQL, Redis and local Mailpit inbox, migrate and seed fictional data, then start the API, admin/vendor panels and guest/staff web application. Press `Ctrl+C` to stop the application servers; Docker infrastructure remains running. `npm run check:baseline` verifies the repository contract. To control services individually, run `npm run dev:infra`, `npm ci --prefix apps/backend`, then `npm run dev`; seed fictional kitchens with `npm run db:seed` after setup. The connected food-hall workspaces run in the guest/staff web application on port 3100; upstream panels are optional development tools.

Development ports: PostgreSQL 25432, Redis 26379, API 29100, admin/vendor Vite 7100/7101 and guest web 3100. Local test inbox: http://127.0.0.1:28025 (SMTP 21025). Services are separate from other projects on this host.

Research collections: [Reem Mall](http://127.0.0.1:3100/halls/reem-mall) and [Al Wahda Mall](http://127.0.0.1:3100/halls/al-wahda-mall). Add the separate Al Wahda hall with `npm run setup:al-wahda-mall`; see [account locations, menu sources and review requirements](docs/al-wahda-mall.md). Research imports never enable ordering.

Eat & Drink onboarding: `npm run setup:eat-and-drink` imports the supplied PDF into the isolated local environment with 12 table QR codes. The production menu is at https://app.trayza.tech/halls/eat-and-drink with table ordering and payment at the cashier. See [the restaurant handoff](docs/eat-and-drink.md) for menu/image review, owner access, production QR cards and activation inputs.

See [requirements](docs/product-requirements.md), [roadmap](docs/roadmap.md), [research](docs/research/competitive-analysis.md), and [release checklist](docs/release-checklist.md). No live credentials are required for local engineering. Do not enter payment secrets in chat or commit them.

## Verification

- `npm run test:domain`: exact fils/fee/commission/refund invariants
- `npm run test:integration`: disposable PostgreSQL databases, unpaid rejection, captured three-vendor checkout, concurrent replay, isolated vendor reads/edits and partial refund
- `npm run typecheck` and `npm run build:backend`: API type/build checks

Local API: http://localhost:29100/health. Upstream panels: /dashboard and /seller. Fictional vendor emails are ember@hall.example, squeeze@hall.example, crumb@hall.example and rice@hall.example. Their random local password is stored only in the ignored API `.env` as HALL_DEMO_PASSWORD; no password is committed. Run `npm run setup:operator` to create the local operator with an explicit role. Training checkout requires an owned guest session and explicit nonproduction mock enablement; production cannot use the mock outcome endpoint.

## Design reference

With Node 24 selected, run `npm ci` at the repository root, then `npm run dev:customer`. Open **http://127.0.0.1:3100/design** for the bilingual guest and operational references. These are explicitly labeled fictional prototypes. They do not initiate payments or update backend orders. The separate backend workspace retains its upstream React version; the guest workspace uses Next.js and React 19.

`npm run test:ui` checks the design journeys with Playwright and axe using Google Chrome (`CHROME_PATH` overrides the executable). `npm run build:customer` builds the customer reference. See [design system](docs/design/design-system.md), [journeys](docs/design/journeys.md) and [asset provenance](docs/design/assets.md).

## Staff authentication

Open **http://127.0.0.1:3100/staff** for real bilingual staff sign-in, authenticator enrollment/challenge and recovery codes. Run `npm run setup:operator` once, then use `operator@hall.example` with the local environment's generated demo password. Access tokens stay in HTTP-only cookies. The account and team screens connect to persisted staff assignments, scoped invitations, password recovery and server-side session revocation. Platform administrators must enroll and verify MFA before managing staff.

`npm run test:staff` exercises real local authentication plus the invitation → local email → staff sign-in → bilingual password-reset journey. It requires migrated/seeded local infrastructure and the operator account; it starts API/customer servers when needed. The design and staff paths serve distinct purposes: `/design` uses labeled fictional UI state, while `/staff` calls the backend. For production, configure server-only `HALL_API_URL` and `HALL_WEB_ORIGIN`, HTTPS, MFA key management and the remaining release gates.

Venue operations: open [the venue workspace](http://localhost:3100/venue) after signing in at `/staff`. The local `venue@hall.example` fixture uses the generated demo password and the Venue administration workspace. It can manage thirty seeded tables, two zones, venue settings and printable QR codes. Cards resolve to the connected bilingual menu, basket and hosted-checkout flow. Local training payments are available; live ordering remains gated. See [Phase 4 evidence](docs/evidence/phase-4.md).

Food menus: [menu management](http://localhost:3100/menu-management) supports bilingual items, modifiers, images, availability and kitchen service settings. Use the existing fictional vendor accounts or the venue manager. See [Phase 5 evidence](docs/evidence/phase-5.md) for implemented features and remaining gates.

Connected operations are available at `/kitchen`, `/runner`, `/routing` and `/track/<order-id>` (tracking requires its scoped link). To create an explicitly fictional paid training order locally, run `node scripts/backend.mjs training` with Node 24. This takes no real payment and also provisions the local `runner@hall.example` account using the ignored demo password. See the kitchen/operator guides for service workflows. Configurable payments are at `/payments`; vendor reports, refunds and reconciliation are at `/settlements`. Tap sandbox verification and production launch remain external gates.

Financial recovery after an upgrade: run `node scripts/backend.mjs ledger` after database migrations. Captures and refunds post immutable balanced journals. Daily statements use Dubai posting dates; late corrections appear in their posting day. See [payment and settlement](docs/payment-and-settlement.md).

## Production-oriented deployment and recovery

See [deployment](docs/deployment.md) for the four image builds and private Docker/HTTPS stack, [recovery](docs/disaster-recovery.md) for encrypted backups and off-host scheduling, and the [pilot runbook](docs/pilot-runbook.md) for setup and service operations. Production refuses demo credentials and mock payments. `/design` is unavailable in production. Source includes a Tap adapter; actual provider sandbox connectivity has not been demonstrated without approved credentials.
