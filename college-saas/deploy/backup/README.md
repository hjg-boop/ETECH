# One managed PostgreSQL database

Use one managed PostgreSQL database for all colleges. Configure the backend `DATABASE_URL` with the provider's application connection and TLS settings. Apply Prisma migrations once per release using the provider's direct database connection if the application URL uses a transaction pooler. Restore drills use a short-lived isolated database that the application does not connect to in production.

## Managed backups

Enable the provider's automated backups and record the actual retention and recovery window. These settings are managed in the hosting account. The optional portable backup below gives you a separate, restorable database archive.

## Nightly portable copy

The included systemd service runs at **02:00 IST** and retains **14 days** of archives by default. Use a Linux host with systemd and PostgreSQL client tools that can reach the managed database. If the application host cannot run systemd or provide durable storage, run this on a backup worker or configure the same command in your provider's scheduler.

1. Create a dedicated `college-backup` service account. Place the release at `/opt/college-erp` or update the unit's `ExecStart`. Run the provided service with the exact archive directory configured in the unit. For a different destination, adjust the unit's writable directory as well.
2. Copy `backup.env.example` and `pg_service.conf.example` to the indicated paths under `/etc/college-erp/`. Set the provider host, database, role, and CA certificate. Use a direct connection and a role with permission to read all required application data.
3. Put the provider passwords in the libpq password file with owner `college-backup` and mode `0600`. Restrict access to the service files and backup directory. Keep credentials out of the release ZIP.
4. Install the service and timer in `/etc/systemd/system/`. Run `systemctl daemon-reload`, then `systemctl start college-erp-backup.service` to run the first backup. Check its exit status and confirm a new archive exists. Enable the schedule with `systemctl enable --now college-erp-backup.timer`.
5. Copy completed archives to approved encrypted off-host storage, or use the provider's retained backups as the separate copy. Monitor the timer and archive freshness from outside the worker.

## Restore acceptance

Provision a fresh isolated database and set `RESTORE_PG_SERVICE=erp-restore-test`. Run `backend/scripts/backup/restore-check.sh /path/to/backup.dump` with the same libpq service-file settings. The script refuses a target that already contains application objects. Confirm its counts against a backup-time record or expected staging data, then smoke-test login and compare tenant-specific data before recording a pass. Remove the temporary database after verification. A logical archive covers a single database. Retain provider configuration, database roles and external files separately.

## File storage

The current app can keep small placement PDFs in PostgreSQL. The existing file storage configuration can continue using its current backend. If the host uses ephemeral disks, put local uploads on durable storage before accepting production uploads. Move high-volume photos and documents to object storage once usage or hosting constraints justify it. No object-storage service is required by the backup timer.

## PostgreSQL reference

- [SQL dump and restore scope](https://www.postgresql.org/docs/current/backup-dump.html)
- [pg_restore options and behavior](https://www.postgresql.org/docs/current/app-pgrestore.html)
