#!/usr/bin/env bash
# 惠抢券 · 服务器安全加固 + 日常巡检/备份（幂等，可重复执行）
# 用法：sudo bash deploy/security-hardening.sh
set -Eeuo pipefail
trap 'echo -e "\n\033[1;31m[error]\033[0m 脚本在第 $LINENO 行执行失败，请截图上面的输出" >&2' ERR

[[ $EUID -eq 0 ]] || { echo "请用 root 运行：sudo bash deploy/security-hardening.sh" >&2; exit 1; }

log() { echo -e "\n\033[1;32m[security]\033[0m $*"; }

log "安装 fail2ban / unattended-upgrades"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq fail2ban unattended-upgrades >/dev/null

log "配置 fail2ban（SSH 20935 + 登录接口爆破防护）"
cat > /etc/fail2ban/jail.d/huiqiang.local <<'EOF'
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 5
ignoreip = 127.0.0.1/8 ::1

[sshd]
enabled = true
port = 20935
mode = aggressive
maxretry = 4

[nginx-login]
enabled = true
filter = nginx-login
port = http,https
logpath = /var/log/nginx/access.log
maxretry = 5
bantime = 3600
EOF
cat > /etc/fail2ban/filter.d/nginx-login.conf <<'EOF'
[Definition]
failregex = ^<HOST> -.*"(POST|GET) /api/(auth|admin)/login[^"]*" (401|403|429)
ignoreregex =
EOF
systemctl enable fail2ban >/dev/null 2>&1 || true
systemctl restart fail2ban
fail2ban-client status | head -5 || true

log "开启仅安全补丁的自动更新"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
systemctl enable unattended-upgrades >/dev/null 2>&1 || true

log "配置 Nginx 限流 zone + 登录限流"
mkdir -p /etc/nginx/conf.d
cat > /etc/nginx/conf.d/huiqiang-ratelimit.conf <<'EOF'
server_tokens off;
limit_req_zone $binary_remote_addr zone=login_zone:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=api_zone:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=conn_zone:10m;
EOF

CONF=/etc/nginx/sites-available/huiqiang.conf
if [[ -f "$CONF" ]] && ! grep -q 'limit_req zone=login_zone' "$CONF"; then
  cp "$CONF" "/root/nginx-backup-before-security-$(date +%s).conf"
  python3 - "$CONF" <<'PY'
import io, sys
conf = sys.argv[1]
text = io.open(conf, encoding='utf-8').read()
login_block = '''    location = /api/auth/login {
        limit_req zone=login_zone burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /api/admin/login {
        limit_req zone=login_zone burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

'''
api_block = '''    # API 单独限流（静态资源/页面不限流）
    location /api/ {
        limit_req zone=api_zone burst=120 nodelay;
        limit_conn conn_zone 30;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

'''
anchor = '    location / {'
assert anchor in text
text = text.replace(anchor, login_block + api_block + anchor, 1)
io.open(conf, 'w', encoding='utf-8').write(text)
print('rate limit inserted (api only)')
PY
else
  log "Nginx 限流配置已存在，跳过"
fi
nginx -t && systemctl reload nginx

log "安装每日巡检 / 备份 / 清理任务"
cat > /usr/local/bin/huiqiang-healthcheck.sh <<'HEALTH'
#!/bin/bash
LOG=/var/log/huiqiang-health.log
DOMAIN="$(awk '/server_name/ {print $2; exit}' /etc/nginx/sites-available/huiqiang.conf 2>/dev/null | tr -d ';')"
DOMAIN="${DOMAIN:-huiqiangmall.com}"
{
  echo "=== $(date '+%F %T') ==="
  echo "domain=$DOMAIN"
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 15 "https://$DOMAIN/" || echo ERR)
  echo "site_http=$code"
  echo "container=$(docker inspect -f '{{.State.Health.Status}}' huiqiang-web 2>/dev/null || echo unknown)"
  echo "disk=$(df -h / | awk 'NR==2{print $5}')"
  echo "mem=$(free -m | awk '/Mem:/{print $3"/"$2"MB"}')"
  end=$(openssl s_client -servername "$DOMAIN" -connect "$DOMAIN:443" </dev/null 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
  if [ -n "$end" ]; then echo "cert_days=$(( ( $(date -d "$end" +%s) - $(date +%s) ) / 86400 ))"; fi
  echo "banned=$(fail2ban-client status sshd 2>/dev/null | awk -F: '/Banned IP list/{print $2}' | tr -d ' ')"
  echo "5xx=$(grep -c 'HTTP/1.1" 5' /var/log/nginx/access.log 2>/dev/null || echo 0)"
} >> "$LOG"
tail -n 3000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
HEALTH
chmod +x /usr/local/bin/huiqiang-healthcheck.sh

cat > /usr/local/bin/huiqiang-backup.sh <<'BACKUP'
#!/bin/bash
set -e
mkdir -p /opt/backups
chmod 700 /opt/backups
tar czf "/opt/backups/huiqiang-$(date +%F).tar.gz" -C /opt/huiqiang deploy/.env.production deploy/docker-compose.yml 2>/dev/null || true
cp /etc/nginx/sites-available/huiqiang.conf "/opt/backups/nginx-$(date +%F).conf" 2>/dev/null || true
chmod 600 /opt/backups/* 2>/dev/null || true
find /opt/backups -type f -mtime +14 -delete
BACKUP
chmod +x /usr/local/bin/huiqiang-backup.sh

cat > /etc/cron.d/huiqiang-maintenance <<'CRON'
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
17 4 * * * root /usr/local/bin/huiqiang-healthcheck.sh >/dev/null 2>&1
25 4 * * * root /usr/local/bin/huiqiang-backup.sh >/dev/null 2>&1
30 4 * * 0 root docker system prune -af --filter "until=168h" >/dev/null 2>&1; journalctl --vacuum-time=7d >/dev/null 2>&1
CRON
chmod 644 /etc/cron.d/huiqiang-maintenance

log "立即执行一次巡检与备份"
/usr/local/bin/huiqiang-healthcheck.sh || true
/usr/local/bin/huiqiang-backup.sh || true
tail -n 12 /var/log/huiqiang-health.log
ls -lh /opt/backups 2>/dev/null || true
log "安全加固完成 ✅"
