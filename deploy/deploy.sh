#!/usr/bin/env bash
# Kéo code mới nhất của một nhánh và dựng lại toàn bộ container trên EC2.
# Chạy trên máy chủ, từ bất kỳ đâu:
#   ~/app/deploy/deploy.sh            # nhánh main
#   ~/app/deploy/deploy.sh ten-nhanh  # thử một nhánh khác
set -euo pipefail

BRANCH="${1:-main}"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE=(docker compose -f "$REPO_DIR/deploy/docker-compose.yml" --env-file "$REPO_DIR/deploy/.env")

# Thể lệ cấm cập nhật bản đang chạy ở link đã nộp sau 23:59 ngày 03/12/2026
FREEZE_AT=$(date -d "2026-12-03 23:59:59 +07:00" +%s)
if [ "$(date +%s)" -gt "$FREEZE_AT" ] && [ "${ALLOW_AFTER_FREEZE:-}" != "yes" ]; then
  echo "Đã qua hạn nộp 03/12. Không deploy lại code."
  echo "Máy sập thì chỉ khởi động lại: ${COMPOSE[*]} up -d"
  exit 1
fi

if [ ! -f "$REPO_DIR/deploy/.env" ]; then
  echo "Thiếu deploy/.env. Chép từ deploy/.env.example rồi điền giá trị." >&2
  exit 1
fi

cd "$REPO_DIR"
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

export BUILD_COMMIT
BUILD_COMMIT="$(git rev-parse --short HEAD)"
echo "== Dựng bản $BUILD_COMMIT ($BRANCH)"

"${COMPOSE[@]}" up -d --build --remove-orphans
docker image prune -f >/dev/null

echo "== Chờ backend sẵn sàng"
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1/api/health >/dev/null 2>&1; then
    echo "OK: /api/health trả 200, bản $BUILD_COMMIT đang chạy."
    exit 0
  fi
  sleep 2
done

echo "Backend chưa trả lời sau 60 giây. Xem log:" >&2
echo "  ${COMPOSE[*]} logs --tail=100 backend" >&2
exit 1
