#!/usr/bin/env bash
# 更新代码并重新部署（在服务器项目目录执行：bash deploy/update.sh）
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_DIR="$REPO_ROOT/deploy"

log() { echo -e "\n\033[1;32m[deploy]\033[0m $*"; }

[[ $EUID -eq 0 ]] || echo "提示：非 root 运行，若 docker 需要 sudo 请自行加 sudo"

cd "$REPO_ROOT"
log "拉取最新代码"
git pull --ff-only

cd "$DEPLOY_DIR"
log "重新构建镜像"
docker compose build --pull
log "滚动重启容器"
docker compose up -d

# 更新 Nginx 图片代理缓存（幂等；无 nginx 时跳过）
if command -v nginx >/dev/null 2>&1; then
  echo ""
  echo "[deploy] 更新 Nginx 图片缓存代理..."
  if ! bash "$DEPLOY_DIR/add-image-cache.sh"; then
    echo "[警告] Nginx 图片缓存更新失败，请手动执行：sudo bash $DEPLOY_DIR/add-image-cache.sh"
  fi
fi
log "清理旧镜像"
docker image prune -f >/dev/null 2>&1 || true

for _ in $(seq 1 40); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/ 2>/dev/null; then
    log "更新完成 ✅"
    exit 0
  fi
  sleep 3
done

echo "⚠️ 应用未在预期时间内就绪，请查看日志：cd $DEPLOY_DIR && docker compose logs -f"
exit 1
