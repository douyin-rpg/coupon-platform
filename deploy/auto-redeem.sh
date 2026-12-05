#!/bin/bash
# 每分钟由 crontab 调用：场次结束后自动审核回兑
# 需要 /opt/huiqiang/deploy/.env.production 中存在 AUTO_REDEEM_SECRET
set -uo pipefail
ENV=/opt/huiqiang/deploy/.env.production
LOG=/var/log/huiqiang-auto-redeem.log
SECRET=$(grep -E '^AUTO_REDEEM_SECRET=' "$ENV" 2>/dev/null | tail -1 | cut -d= -f2- || true)
[ -z "$SECRET" ] && exit 0
RESP=$(curl -sS -m 30 -X POST -H "x-auto-redeem-secret: $SECRET" http://127.0.0.1:3000/api/internal/auto-redeem 2>/dev/null || true)
if echo "$RESP" | grep -q '"triggered":true'; then
  echo "$(date '+%F %T') $RESP" >> "$LOG"
  tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
  chmod 600 "$LOG" 2>/dev/null || true
fi