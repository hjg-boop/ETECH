#!/usr/bin/env bash
set -euo pipefail
umask 077

backup_dir=${BACKUP_DIR:?Set BACKUP_DIR to a private backup directory}
service=${BACKUP_PG_SERVICE:?Set BACKUP_PG_SERVICE to a libpq service}
retention=${BACKUP_RETENTION_DAYS:-14}
if [[ ! $retention =~ ^[1-9][0-9]{0,3}$ ]]; then
  echo "BACKUP_RETENTION_DAYS must be a positive integer up to 9999" >&2
  exit 2
fi
mkdir -p -- "$backup_dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp -- "$backup_dir/.erp-$stamp.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
pg_dump --no-password --dbname "service=$service" --format=custom --file "$tmp"
pg_restore --list "$tmp" >/dev/null
pg_restore --file /dev/null "$tmp"
destination="$backup_dir/erp-$stamp-${tmp##*.}.dump"
mv -- "$tmp" "$destination"
printf '%s\n' "$destination"
find "$backup_dir" -maxdepth 1 -type f -name 'erp-????????T??????Z-????????.dump' -mtime "+$retention" -delete
