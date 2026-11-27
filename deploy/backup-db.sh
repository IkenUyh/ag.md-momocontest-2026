#!/usr/bin/env bash
# Sao lưu Postgres ra ~/backups, giữ 7 bản gần nhất. Chạy tay hoặc qua cron:
#   crontab -e  rồi thêm dòng:
#   15 3 * * * /home/ubuntu/app/deploy/backup-db.sh >> /home/ubuntu/backups/backup.log 2>&1
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$HOME/backups"
mkdir -p "$OUT_DIR"

FILE="$OUT_DIR/momo_antiscam_$(date +%Y%m%d_%H%M).sql.gz"
docker compose -f "$REPO_DIR/deploy/docker-compose.yml" --env-file "$REPO_DIR/deploy/.env" \
  exec -T postgres pg_dump -U momo -d momo_antiscam | gzip > "$FILE"
echo "Đã lưu $FILE"

ls -1t "$OUT_DIR"/momo_antiscam_*.sql.gz | tail -n +8 | xargs -r rm --
