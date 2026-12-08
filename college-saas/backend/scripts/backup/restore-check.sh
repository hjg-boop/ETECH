#!/usr/bin/env bash
set -euo pipefail

archive=${1:?Pass the filename of the PostgreSQL archive}
target=${RESTORE_PG_SERVICE:?Set RESTORE_PG_SERVICE to a disposable PostgreSQL service}
if [[ $target == "${BACKUP_PG_SERVICE:-}" ]]; then
  echo "Choose a different service for the restore check" >&2
  exit 2
fi
db="service=$target"
objects=$(psql --no-password --dbname "$db" -XAt -v ON_ERROR_STOP=1 -c "
  SELECT count(*) FROM pg_class c
  JOIN pg_namespace n ON c.relnamespace = n.oid
  WHERE n.nspname NOT IN ('pg_catalog','information_schema')
    AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p','v','m','S')
")
if [[ $objects != 0 ]]; then
  echo "The restore target must be a fresh database" >&2
  exit 2
fi
pg_restore --no-password --dbname "$db" --single-transaction --exit-on-error --no-owner --no-privileges "$archive"
psql --no-password --dbname "$db" -X -v ON_ERROR_STOP=1 -c '
  SELECT (SELECT count(*) FROM tenants) AS colleges,
         (SELECT count(*) FROM users) AS users,
         (SELECT count(*) FROM students) AS students,
         (SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL) AS applied_migrations
'
