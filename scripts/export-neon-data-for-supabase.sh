#!/usr/bin/env bash
set -euo pipefail

: "${NEON_SOURCE_DATABASE_URL:?Set NEON_SOURCE_DATABASE_URL in your private shell environment}"
: "${SUPABASE_TARGET_DATABASE_URL:?Set SUPABASE_TARGET_DATABASE_URL in your private shell environment}"

if [[ "${CONFIRM_SCHEMA_MATCH:-}" != "YES" ]]; then
  echo "Refusing data transfer: set CONFIRM_SCHEMA_MATCH=YES only after comparing every source and target table, column, constraint, index, and encryption dependency."
  exit 2
fi

command -v pg_dump >/dev/null || { echo "pg_dump is required"; exit 1; }
command -v pg_restore >/dev/null || { echo "pg_restore is required"; exit 1; }

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dump_file="${1:-xedrion-neon-data-${stamp}.dump}"

echo "Creating a non-destructive, data-only Neon export..."
pg_dump --format=custom --data-only --no-owner --no-privileges \
  --file="$dump_file" "$NEON_SOURCE_DATABASE_URL"

echo "Export created: $dump_file"
echo "No target rows have been written."
echo "Review the dump and compare source/target row counts before restoring."
echo "When the schema and encryption compatibility review is signed off, restore with:"
printf 'pg_restore --data-only --no-owner --no-privileges --single-transaction --dbname="$SUPABASE_TARGET_DATABASE_URL" %q\n' "$dump_file"
