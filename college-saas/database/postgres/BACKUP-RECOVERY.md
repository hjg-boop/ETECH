# PostgreSQL backup and recovery

## Scheduled logical backup

Install the PostgreSQL clients compatible with the server. Configure a private libpq service for the application database and use an OS-managed password file or secret injection. Restrict the backup account and backup destination to platform operators. Store a second encrypted copy in a separate failure domain.

Set `BACKUP_DIR`, `BACKUP_PG_SERVICE`, and optionally `BACKUP_RETENTION_DAYS` in the scheduler environment. Run the following command from the release directory under the dedicated backup account.

```bash
backend/scripts/backup/dump.sh
```

The script writes a custom-format archive, verifies the archive can be read, publishes it only after verification, then prunes its expired archives from the designated directory. It defaults to 14 days of local retention. Schedule it at the recovery interval required for the installation and alert on a failed invocation or missing recent archive.

## Restore exercise

Create a fresh disposable target database. Configure a separate libpq service and set `RESTORE_PG_SERVICE` to that service. Run the restore check with a completed archive.

```bash
backend/scripts/backup/restore-check.sh /path/to/erp-archive.dump
```

The script rejects a target with existing application objects. It restores in one transaction and displays the college, user, student and applied migration counts. Compare counts to the backup manifest or source metrics. Test app login and sample seeded workflows against the restored database before accepting a recovery drill.

## Offline cluster copy for self-hosted PostgreSQL

For a maintenance-window backup, stop PostgreSQL cleanly and keep its service stopped throughout the operation. Use the same PostgreSQL major version and compatible operating system for a restore. The helper rejects a live cluster and data directories with external tablespace or WAL symlinks.

```bash
backend/scripts/backup/cold-copy.sh /private/postgres/data /private/backups/erp-cluster.tar.gz
```

Restore a trusted archive into a fresh private directory, set ownership to the PostgreSQL service user and start the restored instance on an isolated port. Check application data before switching any deployment. A cold-copy restore was verified locally. Managed PostgreSQL installations should use the logical path or their provider's supported backup and restore tooling.

## Migration recovery and access

If an upgrade migration fails, halt the rollout and preserve the error and database state. Restore the pre-migration backup to a separate instance and verify it with the previous release. Switch traffic only after verification. Restoring a pre-migration snapshot also rolls back writes after that snapshot, so coordinate the recovery window before switching. Keep uploaded files and object storage backups aligned with the database recovery point.

A full backup contains multiple colleges and confidential records. Platform operators own this process. College admins use the tenant-scoped export from the application.
