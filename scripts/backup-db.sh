#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
mkdir -p backups
chmod 700 backups
stamp="$(date +%Y%m%d-%H%M%S)"
output="backups/fiado-pro-${stamp}.sql.gz"
tmp="${output}.tmp"
trap 'rm -f "$tmp"' EXIT

docker compose exec -T db pg_dump -U "fiado_user" -d fiado_pro | gzip -c > "$tmp"
test -s "$tmp"
mv "$tmp" "$output"
chmod 600 "$output"
trap - EXIT
echo "Backup criado: $output"
