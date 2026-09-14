# License inventory

Source inventory and local image SBOMs, updated 2026-09-10. The security workflow generates CycloneDX inventories for every deployed image; locally generated archives are listed in the pilot handoff. Transitive licenses remain attached to their packages. Public source redistribution requires the owner to choose the project license.

| Component                             | Version/source              | License                            | Usage                                                                         |
| ------------------------------------- | --------------------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| Mercur basic application starter      | create-mercur-app 2.3.3     | MIT                                | API/admin/vendor workspace; upstream license retained in apps/backend/LICENSE |
| Mercur core/client/dashboard packages | 2.3.3                       | MIT per upstream repository        | Marketplace foundation                                       |
| Medusa commerce/framework             | 2.18.0                      | MIT per upstream repository        | Commerce persistence/workflows                                                |
| PostgreSQL                            | 17.11 pilot image | PostgreSQL License                 | Private pilot datastore                                                      |
| Valkey                                | 9.1.2-alpine pilot image    | BSD-3-Clause                       | Redis-compatible production queues/cache/locks            |

Sources: https://github.com/mercurjs/mercur and https://github.com/medusajs/medusa, accessed 2026-09-09. New project source ownership/license must be chosen by the owner before public distribution. No competitor source or visual assets copied. Current seed uses no external images. This document is not a completed dependency audit.

Staff lifecycle additions: Nodemailer 10.0.1 (MIT-0) for SMTP, and the development-only Mailpit v1.27.8 container (MIT). Production uses the approved external SMTP service, not the local test inbox. See ADR 0004 for reviewed sources.

Phase 4: qrcode 1.5.4 and @types/qrcode 1.5.6 are MIT licensed. See [node-qrcode](https://github.com/soldair/node-qrcode), accessed 2026-09-09.

Phase 5: sharp 0.35.4 is Apache-2.0; native libvips/platform packages have separate licenses to include in the release SBOM. Official source: https://github.com/lovell/sharp (accessed 2026-09-09).

Runtime/build additions: Next.js 16.3.4 and React 19 (MIT), Node 24.21.0 (MIT with bundled third-party notices), Caddy 2.11.4 (Apache-2.0), Go 1.27.1 (BSD-style), and Alpine packages under their individual licenses. libvips and BusyBox have separate copyleft notices; retain corresponding source/license availability when distributing container images. The Valkey pilot image avoids depending on the development Redis image's licensing choice. Official release references accessed 2026-09-10: [PostgreSQL 17.11](https://www.postgresql.org/docs/17/release-17-11.html), [Go releases](https://go.dev/doc/devel/release), [Valkey source/license](https://github.com/valkey-io/valkey/blob/unstable/COPYING), [Caddy source/license](https://github.com/caddyserver/caddy/blob/master/LICENSE). Scanner output is an inventory, not a legal license approval.
