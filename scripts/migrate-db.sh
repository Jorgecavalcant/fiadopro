#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 -q -c "CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW());"
for migration in /migrations/*.sql; do
  [ -f "$migration" ] || continue
  name="$(basename "$migration")"
  applied="$(psql -tAc "SELECT 1 FROM schema_migrations WHERE filename = '$name'")"
  if [ "$applied" != "1" ]; then
    echo "Aplicando migration $name"
    psql -v ON_ERROR_STOP=1 -q -f "$migration"
    psql -v ON_ERROR_STOP=1 -q -c "INSERT INTO schema_migrations (filename) VALUES ('$name')"
  fi
done

if [ -n "${DB_APP_PASSWORD:-}" ]; then
  psql -v ON_ERROR_STOP=1 -q -f /create-app-db-user.sql
  psql -v ON_ERROR_STOP=1 -q -v app_password="$DB_APP_PASSWORD" -c "ALTER ROLE fiado_app PASSWORD :'app_password'"
fi
