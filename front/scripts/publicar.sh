#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${AGENDALY_WEB_ROOT:-/var/www/agendaly}"

cd "$ROOT"
npm run build

mkdir -p "$DEST"
# O .env em /var/www não entra no build do Vite; --exclude evita que o --delete o apague.
rsync -a --delete --exclude '.env' "$ROOT/dist/" "$DEST/"

echo "Front publicado em $DEST"
