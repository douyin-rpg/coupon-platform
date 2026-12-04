#!/usr/bin/env bash
# 惠抢券 · 香港服务器一键部署脚本（Ubuntu 22.04/24.04）
# 用法：sudo bash deploy/install.sh
# 可选环境变量：DOMAIN=xxx.com EMAIL=you@example.com SKIP_CERTBOT=1
set -Eeuo pipefail
trap 'echo -e "\n\033[1;31m[error]\033[0m 部署脚本在第 $LINENO 行执行失败，请截图上面的输出" >&2' ERR

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_DIR="$REPO_ROOT/deploy"
ENV_FILE="$DEPLOY_DIR/.env.production"
NGINX_TEMPLATE="$DEPLOY_DIR/nginx/huiqiang.conf.template"

DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"
SKIP_CERTBOT="${SKIP_CERTBOT:-0}"

log() { echo -e "\n\033[1;32m[deploy]\033[0m $*"; }
warn() { echo -e "\033[1;33m[deploy]\033[0m $*"; }
die() { echo -e "\033[1;31m[error]\033[0m $*" >&2; exit 1; }

# 当前 SSH 端口（部分商家使用随机端口，避免开启 ufw 后把自己锁在门外）
# 注意：sshd -T 在部分系统可能失败，这里必须容错，不能让它中断整个脚本
detect_ssh_port() {
  local p=""
  p="$( (sshd -T 2>/dev/null || true) | awk '/^port /{print $2; exit}' )" || true
  if [[ -z "$p" ]]; then
    p="$( (ss -lntp 2>/dev/null || true) | awk '/sshd/ {print $4; exit}' | sed 's/.*://' )" || true
  fi
  echo "${p:-22}"
}
SSH_PORT="${SSH_PORT:-$(detect_ssh_port)}"

log "开始部署惠抢券（香港服务器）"

[[ $EUID -eq 0 ]] || die "请用 root 运行：sudo bash deploy/install.sh"
[[ -f "$REPO_ROOT/package.json" ]] || die "请在项目仓库根目录运行本脚本"

if [[ -z "$DOMAIN" && -f "$ENV_FILE" ]]; then
  DOMAIN="$( (grep -E '^SITE_DOMAIN=' "$ENV_FILE" || true) | cut -d= -f2 | tail -1)"
fi
if [[ -z "$DOMAIN" ]]; then
  read -rp "请输入已解析到本服务器的域名（如 huiqiang.example.com）: " DOMAIN
fi
[[ -n "$DOMAIN" ]] || die "域名不能为空"

if [[ -z "$EMAIL" && "$SKIP_CERTBOT" != "1" ]]; then
  read -rp "证书通知邮箱（Let's Encrypt）: " EMAIL
fi

log "安装系统依赖（Docker / Nginx / Certbot / UFW）"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git nginx certbot python3-certbot-nginx ufw openssl gettext-base

if ! command -v docker >/dev/null 2>&1; then
  log "安装 Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

log "检查环境变量文件"
if [[ ! -f "$ENV_FILE" ]]; then
  read -rp "Supabase URL（https://xxx.supabase.co）: " SB_URL
  read -rp "Supabase anon key: " SB_ANON
  read -rsp "Supabase service_role key: " SB_SERVICE
  echo
  if [[ -z "$SB_URL" || -z "$SB_ANON" || -z "$SB_SERVICE" ]]; then
    cp "$DEPLOY_DIR/.env.production.example" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    die "Supabase 配置不完整，已生成模板 $ENV_FILE，请填写后重新运行"
  fi

  ADMIN_PWD="$(openssl rand -base64 32 | tr -dc 'A-Za-z0-9' | head -c 20)"
  JWT_SECRET="$(openssl rand -base64 48 | tr -d '\n')"
  ADMIN_JWT_SECRET="$(openssl rand -base64 48 | tr -d '\n')"

  cat > "$ENV_FILE" <<EOF
COZE_SUPABASE_URL=$SB_URL
COZE_SUPABASE_ANON_KEY=$SB_ANON
COZE_SUPABASE_SERVICE_ROLE_KEY=$SB_SERVICE
JWT_SECRET=$JWT_SECRET
ADMIN_JWT_SECRET=$ADMIN_JWT_SECRET
ADMIN_PASSWORD=$ADMIN_PWD
ADMIN_PANEL_SLUG=admin777889
KEFU_PANEL_SLUG=kefu777889
NODE_ENV=production
COZE_PROJECT_ENV=PROD
PORT=3000
EOF
  chmod 600 "$ENV_FILE"
  echo ""
  echo "=============================================="
  echo " 管理员登录口令：$ADMIN_PWD"
  echo " 请立即保存，之后可在 $ENV_FILE 修改"
  echo "=============================================="
else
  log "使用现有环境变量文件：$ENV_FILE"
fi

# 记录站点域名，后续 update.sh / add-image-cache.sh 可复用
if ! grep -q '^SITE_DOMAIN=' "$ENV_FILE"; then
  echo "SITE_DOMAIN=$DOMAIN" >> "$ENV_FILE"
fi

log "检查域名解析"
SERVER_IP="$(curl -fsS https://api.ipify.org 2>/dev/null || true)"
DOMAIN_IP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}' || true)"
if [[ -n "$SERVER_IP" && -n "$DOMAIN_IP" && "$SERVER_IP" != "$DOMAIN_IP" ]]; then
  warn "域名解析 IP（$DOMAIN_IP）与本机公网 IP（$SERVER_IP）不一致，HTTPS 证书可能申请失败"
fi

log "构建并启动应用容器（首次约 3-8 分钟）"
cd "$DEPLOY_DIR"
docker compose build --pull
docker compose up -d

log "等待应用启动..."
READY=0
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/ 2>/dev/null; then
    READY=1
    break
  fi
  sleep 3
done
if [[ "$READY" != "1" ]]; then
  warn "应用 3 分钟内未就绪，最近日志如下："
  docker compose logs --tail=80 app || true
  die "启动失败，请根据日志排查后重新运行"
fi

log "配置 Nginx（含 Supabase 图片代理缓存）"
mkdir -p /var/www/html /var/cache/nginx/supabase
chown -R www-data:www-data /var/cache/nginx 2>/dev/null || true
cat > /etc/nginx/conf.d/huiqiang-cache.conf <<'CACHEEOF'
proxy_cache_path /var/cache/nginx/supabase levels=1:2 keys_zone=supabase_img:20m max_size=2g inactive=7d use_temp_path=off;
CACHEEOF
SUPABASE_HOST="$(grep -E '^COZE_SUPABASE_URL=' "$ENV_FILE" | cut -d= -f2 | tail -1 | sed -E 's#^https?://##; s#/.*$##')"
cat > /etc/nginx/conf.d/huiqiang-ratelimit.conf <<'RATELIMITEOF'
server_tokens off;
limit_req_zone $binary_remote_addr zone=login_zone:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=api_zone:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=conn_zone:10m;
RATELIMITEOF

sed -e "s|\${DOMAIN}|$DOMAIN|g" -e "s|\${SUPABASE_HOST}|$SUPABASE_HOST|g" "$NGINX_TEMPLATE" > /etc/nginx/sites-available/huiqiang.conf
ln -sf /etc/nginx/sites-available/huiqiang.conf /etc/nginx/sites-enabled/huiqiang.conf
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx
systemctl reload nginx

if [[ "$SKIP_CERTBOT" != "1" ]]; then
  log "申请 HTTPS 证书（Let's Encrypt）"
  if ! certbot --nginx -d "$DOMAIN" --email "$EMAIL" --agree-tos --redirect --non-interactive; then
    warn "证书申请失败：请确认域名已解析到本机、80 端口已放行；网站暂以 HTTP 可用"
    warn "修复后手动重试：certbot --nginx -d $DOMAIN --email $EMAIL --agree-tos --redirect"
  fi
fi

log "配置防火墙（放行 SSH 端口 $SSH_PORT / 80 / 443）"
ufw allow "$SSH_PORT"/tcp >/dev/null 2>&1 || true
if [[ "$SSH_PORT" != "22" ]]; then
  ufw allow 22/tcp >/dev/null 2>&1 || true
fi
ufw allow 80/tcp >/dev/null 2>&1 || true
ufw allow 443/tcp >/dev/null 2>&1 || true
ufw --force enable >/dev/null 2>&1 || true

ADMIN_SLUG="$( (grep -E '^ADMIN_PANEL_SLUG=' "$ENV_FILE" || true) | cut -d= -f2 | tail -1)"
ADMIN_SLUG="${ADMIN_SLUG:-admin777889}"

cat <<EOF

============================================================
 ✅ 部署完成

 网站：      https://$DOMAIN
 管理后台：  https://$DOMAIN/$ADMIN_SLUG
 客服工作台：https://$DOMAIN/kefu777889

 管理员口令：见上方输出或 $ENV_FILE 中的 ADMIN_PASSWORD

 常用命令：
   查看日志： cd $DEPLOY_DIR && docker compose logs -f
   重启应用： cd $DEPLOY_DIR && docker compose restart
   更新代码： bash $REPO_ROOT/deploy/update.sh

 ⚠️ 未备案域名解析到香港/海外服务器可正常访问，但仍有
    运营商拦截、反诈提示风险；建议尽快备案并迁移国内云。
============================================================
EOF
