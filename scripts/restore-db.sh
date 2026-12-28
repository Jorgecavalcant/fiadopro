#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
if [[ $# -ne 1 ]]; then
  echo "Uso: $0 ./backups/arquivo.sql.gz" >&2
  exit 2
fi
backup="$1"
[[ -f "$backup" ]] || { echo "Arquivo não encontrado: $backup" >&2; exit 1; }
gzip -t "$backup"
docker compose up -d db
for attempt in {1..30}; do
  if docker compose exec -T db pg_isready -U "fiado_user" -d fiado_pro >/dev/null 2>&1; then break; fi
  [[ "$attempt" -lt 30 ]] || { echo "Banco não ficou saudável." >&2; exit 1; }
  sleep 2
done
read -r -p "Isso substituirá os dados atuais de fiado_pro. Digite RESTAURAR para continuar: " confirmation
[[ "$confirmation" == RESTAURAR ]] || { echo "Restauração cancelada."; exit 1; }
docker compose stop api web
docker compose exec -T db dropdb --if-exists -U fiado_user fiado_pro
docker compose exec -T db createdb -U fiado_user -O fiado_user fiado_pro
gzip -dc "$backup" | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U "fiado_user" -d fiado_pro
docker compose up -d --build --force-recreate migrate api web
for attempt in {1..30}; do
  if docker compose exec -T api wget -qO- http://localhost:4000/api/health >/dev/null 2>&1; then
    echo "Restauração concluída; API saudável."
    exit 0
  fi
  sleep 2
done
echo "Banco restaurado, mas a API não ficou saudável." >&2
exit 1
