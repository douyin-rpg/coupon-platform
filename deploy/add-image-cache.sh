#!/usr/bin/env bash
# 给已部署的服务器补充/更新 Supabase 图片代理缓存（幂等，可重复执行）
# 用法：sudo bash deploy/add-image-cache.sh [域名]
set -Eeuo pipefail
trap 'echo -e "\n\033[1;31m[error]\033[0m 脚本在第 $LINENO 行执行失败，请截图上面的输出" >&2' ERR

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DEPLOY_DIR/.env.production"
NGINX_CONF="/etc/nginx/sites-available/huiqiang.conf"
CACHE_DIR="/var/cache/nginx/supabase"
CACHE_CONF="/etc/nginx/conf.d/huiqiang-cache.conf"

log() { echo -e "\n\033[1;32m[nginx-cache]\033[0m $*"; }
die() { echo -e "\033[1;31m[error]\033[0m $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "请用 root 运行：sudo bash deploy/add-image-cache.sh"

log "开始配置 Supabase 图片缓存代理"
DOMAIN="${1:-${DOMAIN:-}}"
if [[ -z "$DOMAIN" && -f "$ENV_FILE" ]]; then
  DOMAIN="$( (grep -E '^SITE_DOMAIN=' "$ENV_FILE" || true) | cut -d= -f2 | tail -1)"
fi
if [[ -z "$DOMAIN" && -f "$NGINX_CONF" ]]; then
  DOMAIN="$( (awk '/server_name/ {print $2; exit}' "$NGINX_CONF" 2>/dev/null || true) | tr -d ';')"
fi
[[ -n "$DOMAIN" ]] || die "找不到域名，请传参：sudo bash deploy/add-image-cache.sh 你的域名"

SUPABASE_URL=""
if [[ -f "$ENV_FILE" ]]; then
  SUPABASE_URL="$( (grep -E '^COZE_SUPABASE_URL=' "$ENV_FILE" || true) | cut -d= -f2 | tail -1)"
fi
SUPABASE_HOST="$(echo "$SUPABASE_URL" | sed -E 's#^https?://##; s#/.*$##')"
[[ -n "$SUPABASE_HOST" ]] || die "环境变量 COZE_SUPABASE_URL 为空"

log "准备缓存目录"
mkdir -p "$CACHE_DIR"
chown -R www-data:www-data /var/cache/nginx 2>/dev/null || true

cat > "$CACHE_CONF" <<EOF
proxy_cache_path $CACHE_DIR levels=1:2 keys_zone=supabase_img:20m max_size=2g inactive=7d use_temp_path=off;
EOF

if [[ -f "$NGINX_CONF" ]] && grep -q "location /supa-img/" "$NGINX_CONF"; then
  log "站点配置已包含 /supa-img/ 代理，跳过"
else
  [[ -f "$NGINX_CONF" ]] || die "找不到 $NGINX_CONF，请先完成首次部署"
  log "向现有站点配置插入 /supa-img/ 图片代理"
  python3 - "$NGINX_CONF" "$SUPABASE_HOST" <<'PY'
import sys, io
conf, host = sys.argv[1], sys.argv[2]
text = io.open(conf, encoding='utf-8').read()
block = f'''    # Supabase 公开图片代理 + 磁盘缓存（国内访问加速）
    location /supa-img/ {{
        proxy_pass https://{host}/storage/v1/object/public/;
        proxy_ssl_server_name on;
        proxy_set_header Host {host};
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache supabase_img;
        proxy_cache_valid 200 7d;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
        proxy_cache_lock on;
        proxy_ignore_headers Cache-Control Expires Set-Cookie;
        add_header X-Cache-Status $upstream_cache_status;
        expires 7d;
    }}

'''
anchor = '    location / {'
if anchor not in text:
    anchor = 'location / {'
if anchor not in text:
    raise SystemExit('未找到 location / 块，无法插入')
text = text.replace(anchor, block + anchor, 1)
io.open(conf, 'w', encoding='utf-8').write(text)
print('已插入 /supa-img/ 配置')
PY
fi

log "校验并重载 Nginx"
nginx -t
systemctl reload nginx

log "完成。测试图片加速："
echo "  curl -I https://$DOMAIN/supa-img/uploads/coupons/1783676204177_5000.png"
