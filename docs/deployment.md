# Deployment

Current deployment: https://app.trayza.tech (customer) and https://api.trayza.tech (restricted API), managed by `/opt/production/trayza/compose.yaml`. Eat & Drink is imported with its menu and 12 QR tables; table ordering is enabled with payment at the cashier. See [Eat & Drink release evidence and handoff](eat-and-drink.md).

The bilingual landing page, plan enquiries and interactive demo were deployed to https://trayza.tech on 21 October 2026. Staff and restaurant links use the application host. See [marketing release evidence, image versions and rollback configuration](marketing.md#production-release--21-october-2026). Recurring subscription billing remains assisted.

The billing application was deployed on 22 October 2026. Platform administrators can add Stripe credentials at https://app.trayza.tech/billing-settings. See [billing deployment evidence and rollback configuration](marketing.md#production-billing-release--22-october-2026). Self-service subscriptions are deployed at https://app.trayza.tech/subscribe and have passed real Stripe sandbox acceptance. The configured key and billing mode are sandbox; live API/webhook credentials and a deliberate switch of API/worker billing mode are required for real charges. See [self-service deployment evidence](marketing.md#production-self-service-release--22-october-2026).

Local dependencies: npm run dev:infra. Project name unified-food-hall, isolated volumes and loopback ports 25432/26379. The production deployment uses separate private data services and secrets under `/etc/trayza/`; local development is isolated. Require HTTPS/domain/secret manager/private data services and versioned release with migration rollback evidence. Do not deploy this local-password Compose file to production.

## Staff lifecycle configuration

Local API port is 29100 (9100 is occupied by another workspace). Development Compose now includes Mailpit at loopback SMTP 21025 and inbox 28025. Do not deploy that test inbox publicly. Approved production mail requires `HALL_STAFF_ORIGIN` (HTTPS), `HALL_SMTP_HOST`, `HALL_SMTP_PORT`, `HALL_SMTP_SECURE`, optional SMTP authentication secrets and `HALL_MAIL_FROM`. TLS is mandatory for configured external SMTP. Keep protocol logging disabled. The project does not contain live sender credentials.

Back up `HALL_MFA_ENCRYPTION_KEY` with the secret manager: it protects native authenticator factors and, with purpose separation, pending staff email payloads. A deliberate key rotation plan is required before production. Staff link tokens must be excluded from error-report request bodies. Do not enable persisted input logging for the consume-link workflow. The staff-mail job retries pending delivery and deletes expired throttling/MFA replay counters; the deployment must run and monitor scheduled jobs.

Local menu assets now default to `apps/backend/packages/api/private/hall-assets`, excluded from the development watcher. Existing uploads have been copied locally; production must configure an absolute persistent `HALL_ASSET_DIR`. Assets are served through scoped application routes, not the static file provider.

## Container deployment

Production-oriented manifests now live in `infra/compose.pilot.yaml`, with separate backend/web Dockerfiles, a Caddy edge and secret-file examples. The local rehearsal is reachable at `https://hall.localhost:9443` on this machine only, using Caddy's local CA. This is not an Internet deployment. Public hosting/DNS and merchant credentials are still required.

1. Install Docker/Compose and the pinned Node runtime on the selected host. Build the backend, customer, edge and PostgreSQL Dockerfiles and record immutable image digests. Run the security workflow against the exact images.
2. Prepare `db-password`, `backend.env`, `web.env` and `monitor.env` outside Git using the examples. Use different random keys for authentication, cookies, MFA, payment encryption, monitoring and backups. The payment key is 64 hex characters. Secret files must be readable by container UID 1000, protected from other host users, and stored through the deployment secret manager. Keep bootstrap secrets temporary.
3. Configure `HALL_WEB_HOST`, `HALL_API_HOST`, the image references and an absolute `HALL_SECRET_DIR` in the Compose environment. Point both DNS names at the host. Expose only 80/443. Database/cache services publish no ports. TLS verification is required for external databases; `sslmode=disable` is restricted to the private Compose `postgres` service.
4. Start PostgreSQL/Valkey, run the `migrate` service once, then start API/worker/web/edge with `--wait`. The migration service may write only its ephemeral container layer; application containers use read-only filesystems and temporary directories. Caddy obtains/renews public certificates when real DNS is configured.
5. Run the `migrate` service with command `exec ./src/scripts/provision-pilot.js` and temporary `HALL_BOOTSTRAP_EMAIL`, `HALL_BOOTSTRAP_PASSWORD`, `HALL_BOOTSTRAP_VENUE_NAME`, `HALL_BOOTSTRAP_VENUE_NAME_AR` settings. It creates one empty, closed venue and one administrator. Enroll MFA at `/staff`, then remove bootstrap secrets. Do not run fictional seed/bootstrap scripts in production.
6. Use the staff UI to create vendors, invite staff, configure real menus/tables/branding, fees, terms and the approved payment adapter. Live activation remains gated by provider evidence. Configure approved email/SMS credentials as needed.
7. Configure hourly encrypted backups and off-host replication, then run an authenticated restore drill. Enable the `monitoring` profile after its SMTP recipient and backup mount are configured. Add an external uptime probe from outside this host; the co-hosted monitor alone cannot detect total host loss.
8. Complete the release/pilot checklists, controlled provider capture/refund rehearsal and end-of-day reconciliation before opening ordering.

Typical command prefix: `docker compose --env-file /etc/hall/compose.env -f infra/compose.pilot.yaml`. Use `up -d --wait postgres redis`, `run --rm migrate`, then `up -d --wait api worker web edge`. No production seed data, domain credentials or payment secrets are baked into images.

Build commands (run from the repository root; replace the candidate tag with your reviewed release):

```sh
docker build -f infra/Dockerfile.backend -t hall-backend:pilot-local .
docker build -f infra/Dockerfile.customer -t hall-customer:pilot-local .
docker build -f infra/Dockerfile.edge -t hall-edge:pilot-local .
docker build -f infra/Dockerfile.postgres -t hall-postgres:pilot-local .
```

The edge pins Caddy and Go dependencies; the PostgreSQL image keeps the upstream entrypoint with Alpine's native privilege switcher. Rescan every rebuilt image. Existing Caddy volumes created by the upstream root image require a one-time ownership change to UID/GID 1000 during migration; fresh volumes inherit the image ownership. Never change unrelated host/volume ownership.

Application rollback: close new ordering in the venue UI, retain existing kitchen service, take an encrypted backup, record current image IDs and restore the previously tested backend/web image references in the Compose environment. Run `up -d --wait api worker web edge` and verify readiness, staff access and open-order convergence. Only use this for schema-compatible changes. Never run destructive down-migrations over captured transactions. For an incompatible migration, restore into a separate database and compare all provider captures/refunds since the backup before changing traffic; follow the recovery runbook. A database rollback is not permission to repeat a charge. Keep old images until the service and reconciliation rehearsal passes.

The CI workflows execute builds/tests/security checks when pushed to a configured Git host. Remote CI/CD is not configured in this checkout. The Eat & Drink customer release was built, scanned, backed up and deployed directly on the existing Trayza host; its production acceptance is recorded in the restaurant handoff.
