#!/usr/bin/env bash
# 一键切换站点域名（保留原站点数据/应用，只改 Nginx + 证书）
# 用法：sudo bash deploy/switch-domain.sh 新域名.com
# 前置条件：新域名的 A 记录（@ 和 www）已解析到本机公网 IP
set -Eeuo pipefail
trap 'echo -e "\n\033[1;31m[error]\033[0m 脚本在第 $LINENO 行执行失败，请截图上面的输出" >&2' ERR

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DEPLOY_DIR/.env.production"
NGINX_TEMPLATE="$DEPLOY_DIR/nginx/huiqiang.conf.template"
NGINX_CONF="/etc/nginx/sites-available/huiqiang.conf"

NEW_DOMAIN="${1:-${DOMAIN:-}}"
if [[ $EUID -ne 0 ]]; then
  echo -e "\033[1;31m[error]\033[0m 请用 root 运行：sudo bash deploy/switch-domain.sh 新域名" >&2
  exit 1
fi

log() { echo -e "\n\033[1;32m[switch-domain]\033[0m $*"; }
die() { echo -e "\033[1;31m[error]\033[0m $*" >&2; exit 1; }

[[ -n "$NEW_DOMAIN" ]] || die "请传入新域名：sudo bash deploy/switch-domain.sh huiqiangmall.com"
[[ -f "$ENV_FILE" ]] || die "未找到 $ENV_FILE，请先完成首次部署"

OLD_DOMAIN="$( (grep -E '^SITE_DOMAIN=' "$ENV_FILE" || true) | cut -d= -f2 | tail -1)"
SUPABASE_HOST="$( (grep -E '^COZE_SUPABASE_URL=' "$ENV_FILE" || true) | cut -d= -f2 | tail -1 | sed -E 's#^https?://##; s#/.*$##')"
cat > /etc/nginx/conf.d/huiqiang-ratelimit.conf <<'RATELIMITEOF'
server_tokens off;
limit_req_zone $binary_remote_addr zone=login_zone:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=api_zone:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=conn_zone:10m;
RATELIMITEOF

[[ -n "$SUPABASE_HOST" ]] || die "COZE_SUPABASE_URL 为空，无法配置图片代理"

log "检查新域名解析"
NEW_IP="$(getent ahostsv4 "$NEW_DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')"
SERVER_IP="$(curl -fsS https://api.ipify.org 2>/dev/null || true)"
echo "  $NEW_DOMAIN -> ${NEW_IP:-未解析}"
if [[ -n "$SERVER_IP" && -n "$NEW_IP" && "$NEW_IP" != "$SERVER_IP" ]]; then
  die "新域名解析到 $NEW_IP，与本机公网 IP $SERVER_IP 不一致，请先修正 A 记录"
fi

log "更新环境变量 SITE_DOMAIN"
if grep -q '^SITE_DOMAIN=' "$ENV_FILE"; then
  sed -i "s|^SITE_DOMAIN=.*|SITE_DOMAIN=$NEW_DOMAIN|" "$ENV_FILE"
else
  echo "SITE_DOMAIN=$NEW_DOMAIN" >> "$ENV_FILE"
fi

log "更新 Nginx 配置（server_name = $NEW_DOMAIN / www.$NEW_DOMAIN）"
mkdir -p /var/www/html /var/cache/nginx/supabase
chown -R www-data:www-data /var/cache/nginx 2>/dev/null || true
cat > /etc/nginx/conf.d/huiqiang-cache.conf <<'CACHEEOF'
proxy_cache_path /var/cache/nginx/supabase levels=1:2 keys_zone=supabase_img:20m max_size=2g inactive=7d use_temp_path=off;
CACHEEOF
sed -e "s|\${DOMAIN}|$NEW_DOMAIN|g" -e "s|\${SUPABASE_HOST}|$SUPABASE_HOST|g" "$NGINX_TEMPLATE" > "$NGINX_CONF"
# 同时支持 www
sed -i "s|server_name $NEW_DOMAIN;|server_name $NEW_DOMAIN www.$NEW_DOMAIN;|" "$NGINX_CONF"
ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/huiqiang.conf
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

log "申请新域名证书（$NEW_DOMAIN + www.$NEW_DOMAIN）"
certbot --nginx -d "$NEW_DOMAIN" -d "www.$NEW_DOMAIN" --expand --redirect --non-interactive --agree-tos \
  || die "证书申请失败：请确认新域名解析已生效、80 端口可访问"

log "检查旧域名证书是否需要保留跳转（可选）"
if [[ -n "$OLD_DOMAIN" && "$OLD_DOMAIN" != "$NEW_DOMAIN" ]]; then
  echo "  旧域名：$OLD_DOMAIN（暂不自动跳转，如需保留可手动配置）"
fi

log "完成 ✅"
echo ""
echo "新网址：      https://$NEW_DOMAIN"
echo "管理后台：    https://$NEW_DOMAIN/admin777889"
echo "客服工作台：  https://$NEW_DOMAIN/kefu777889"
echo ""
echo "请用手机国内 5G 实测是否可访问。"
