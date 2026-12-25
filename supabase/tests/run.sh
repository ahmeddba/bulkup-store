#!/usr/bin/env bash
# Applies every migration to a throwaway Supabase Postgres container and checks
# the access rules. Needs Docker. Never touches the live database.
set -euo pipefail
cd "$(dirname "$0")/.."

name="bulkup-db-test-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" -e POSTGRES_PASSWORD=postgres \
  supabase/postgres:17.4.1.032 >/dev/null

sql() { docker exec -i -e PGPASSWORD=postgres "$name" psql -h 127.0.0.1 -U "$1" -d postgres -qtA -v ON_ERROR_STOP=1; }

for _ in $(seq 60); do
  # The TCP port only opens once the image has finished its own setup.
  if echo 'select 1' | sql postgres >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "${ready:-}" ] || { echo "Database did not start" >&2; exit 1; }

sql postgres < tests/baseline.sql
for file in migrations/*.sql; do
  echo "Applying $file"
  sql postgres < "$file"
done
sql postgres < tests/access_rules.sql | grep 'Access rules OK'
sql postgres < tests/admin_products.sql | grep 'Admin products OK'
sql postgres < tests/save_checkout.sql | grep 'Checkout saving OK'
