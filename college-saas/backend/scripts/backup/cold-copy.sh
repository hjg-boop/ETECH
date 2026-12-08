#!/usr/bin/env bash
set -euo pipefail
umask 077

source_dir=$(realpath -- "${1:?Pass a stopped PostgreSQL data directory}")
archive=$(realpath -m -- "${2:?Pass a new archive filename}")
if [[ $archive == "$source_dir"/* || -e $archive ]]; then
  echo "Choose a new archive outside PostgreSQL's data directory" >&2
  exit 2
fi
if [[ ! -f $source_dir/PG_VERSION || -e $source_dir/postmaster.pid ]]; then
  echo "Use a PostgreSQL data directory after a clean shutdown" >&2
  exit 2
fi
if [[ -n $(find "$source_dir" -type l -print -quit) ]]; then
  echo "Use a cluster-aware backup for external WAL or tablespaces" >&2
  exit 2
fi
tmp=$(mktemp -- "${archive}.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
tar -czf "$tmp" -C "$source_dir" .
tar -tzf "$tmp" >/dev/null
if [[ -e $source_dir/postmaster.pid ]]; then
  echo "PostgreSQL started during the copy" >&2
  exit 2
fi
mv -- "$tmp" "$archive"
printf '%s\n' "$archive"
