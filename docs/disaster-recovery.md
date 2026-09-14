# Backup and recovery

Local encrypted backup/restore tooling is implemented and rehearsed. Production off-host storage, monitoring and retention approval remain launch gates.

Use a separate random 32-byte hex `HALL_BACKUP_KEY` from the deployment secret manager. Keep its recoverable copy separately from the application host and backup storage. Never commit it or put it in command arguments. Retain the MFA/payment encryption keys and each historical provider credential version with equally controlled recovery access.

Run `node scripts/backup.mjs create` with the backup key loaded from an owner-readable environment file. The command creates authenticated encrypted database and asset archives plus a checksum manifest in `HALL_BACKUP_DIR`. Partial backups remain unpublished and are removed. For production Compose set `HALL_COMPOSE_FILE`, `HALL_COMPOSE_PROJECT`, `HALL_ASSET_SERVICE=api`, `HALL_ASSET_DIR=/data/assets` and load the deployment Compose environment. The database service is `postgres`; defaults are database/user `hall`. Database and Redis have no public ports.

Run `node scripts/backup.mjs drill /absolute/backup-directory`. Both archives must pass checksum and GCM authentication before database creation. The drill creates a uniquely named temporary database, restores schema/data, checks every ledger journal balances, reports row counts and removes only its own temporary database and files. It never overwrites the operational database. The latest local drill restored 30 fictional orders, 213 ledger entries and seven asset files in 9.623 seconds with no unbalanced journal. A modified archive was rejected before restore. Live data volume will change that timing.

Schedule backups hourly during the pilot and retain at least 35 days, subject to the owner's retention decision. Copy each completed directory to an encrypted, versioned off-host bucket using the hosting platform's backup agent or an approved storage client. Alert on failed copies and on the newest successfully replicated backup being older than the agreed RPO. The application monitor checks local backup age; successful off-host replication needs a separate storage alert. A backup present on the same host does not protect against host loss.

Proposed pilot objectives: RPO at most one hour and service restoration within one hour. These are targets until a production-like drill includes host provisioning, secret recovery, asset restore, provider reconciliation and venue verification.

Incident procedure:

1. Close ordering through the venue service desk if available. Display a staff-assisted ordering notice and preserve existing kitchen tickets.
2. Stop write traffic and workers. Record the release digest and incident time; preserve the old data volume.
3. Provision an isolated recovery environment and restore the latest authenticated backup. Restore assets from the matching archive into a new volume. Recover the configuration/encryption keys through the secret manager.
4. Compare provider captures and refunds since the backup cutoff against recovered payment attempts. Import/verify missing provider evidence through the supported payment recovery process. Never create manual duplicate charges to fill a gap.
5. Run ledger recovery, inspect unmatched payments/refunds and routing failures, and compare vendor statements. Stop if any journal is unbalanced or provider evidence is unresolved.
6. Reconnect kitchen tablets, reconcile open tickets from the database and confirm table/pickup destinations with staff.
7. Reopen ordering only after the operator verifies reconciliation and one controlled order/refund. Record the incident, actual RPO/RTO and any missing external records.

Application rollback uses the previously tested image digests with the forward-compatible schema. Do not automatically run down migrations after taking payments. A database rollback requires a reviewed recovery plan because it can discard financial events; compensating entries and forward fixes are preferred. Preserve old backups until the rollback and reconciliation window closes.

The supplied `infra/hall-backup.service` / `.timer` automate the hourly cycle on a Docker host with Node and rclone installed. Adapt `/opt/hall`, `/usr/local/bin/node` and `/var/backups/hall` to the deployment before installing the units. Keep `/etc/hall/backup.env` owner-readable only. `scripts/backup-cycle.mjs` requires an approved `HALL_BACKUP_REMOTE`, copies authenticated archives with checksums, writes a local replication receipt only after success, and prunes only old successfully replicated local backups (default 35 days). Configure remote bucket versioning/lifecycle separately. Failed replication returns a failed service; enable host-level failure alerting. This remote transport has not been executed because no storage account was supplied.

For an actual reviewed recovery, `node scripts/backup.mjs export /encrypted/backup /new/private/recovery-directory` authenticates and decrypts both archives into a newly created mode-0700 directory. It refuses an existing destination and removes incomplete exports. The output contains personal/financial records and must stay on the protected recovery host. Restore `database.dump` with PostgreSQL 17 `pg_restore --no-owner --no-acl --exit-on-error` into a **new** database, and extract `assets.tar` with `tar --no-same-owner --no-same-permissions` into a **new** private asset directory. Reconfigure the isolated recovery stack to those resources and run the provider/ledger comparison above before switching traffic. Remove the plaintext export after verified recovery using the hosting platform's retention procedure. The routine drill performs the same database restore and actual asset extraction in a disposable directory.
