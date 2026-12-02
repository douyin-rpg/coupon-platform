# 香港服务器部署指南（Docker + Nginx + HTTPS）

> 适用于：国内网络访问 Vercel 不稳定、希望尽快有一个国内可正常打开的入口。
> 香港服务器**不需要备案**，域名解析到香港 IP 一般可正常访问；但运营商拦截/反诈提示等风险仍存在（见文末）。

---

## 一、准备

1. **买一台香港服务器**（阿里云/腾讯云/华为云「香港轻量应用服务器」均可）
   - 配置：2 核 2G 起（推荐 2C2G，40GB SSD）
   - 系统：**Ubuntu 22.04 或 24.04**
   - 价格参考：约 ¥24-60/月
2. **绑定域名**
   - 在域名 DNS 里加一条 **A 记录**：`你的域名 → 香港服务器公网 IP`
   - 建议用阿里云 DNS / 腾讯云 DNSPod；先不要开国内 CDN（未备案不能用）
3. **服务器安全组 / 防火墙放行端口**：`22`、`80`、`443`
4. 本地准备：SSH 客户端（Windows 自带 ssh，或 Xshell/FinalShell）

---

## 二、一键部署（3 条命令）

SSH 登录服务器（root）：

```bash
# 1. 装 git（一般已自带；没有就执行）
apt-get update -y && apt-get install -y git

# 2. 拉代码（换成你的仓库地址）
git clone https://github.com/douyin-rpg/coupon-platform.git /opt/huiqiang
cd /opt/huiqiang

# 3. 一键部署（按提示输入域名、邮箱、Supabase 配置）
sudo bash deploy/install.sh
```

脚本会自动完成：

- 安装 Docker / Nginx / Certbot
- 生成 `.env.production`（自动生成 JWT 密钥和随机管理员口令）
- 构建并启动应用容器（首次 3-8 分钟）
- 配置 Nginx（含 WebSocket 客服聊天转发）
- 申请 Let's Encrypt 免费 HTTPS 证书
- 配置防火墙

完成后会输出：

```
网站：      https://你的域名
管理后台：  https://你的域名/admin777889
客服工作台：https://你的域名/kefu777889
管理员口令：脚本输出（也可查看 deploy/.env.production）
```

> 非交互运行示例：
> `DOMAIN=huiqiang.example.com EMAIL=you@example.com sudo -E bash deploy/install.sh`

---

## 三、日常运维

```bash
cd /opt/huiqiang

# 更新代码并重新部署
bash deploy/update.sh

# 查看日志
cd deploy && docker compose logs -f

# 重启
cd deploy && docker compose restart

# 查看容器状态
cd deploy && docker compose ps

# 修改环境变量后生效
vi deploy/.env.production
cd deploy && docker compose up -d
```

### 备份

- 业务数据在 Supabase（数据库/存储），服务器上只需要备份 `deploy/.env.production` 和代码
- 建议定期在 Supabase 控制台做数据库备份；`.env.production` 请离线保存一份

---

## 四、常见问题

| 问题 | 处理 |
|---|---|
| HTTPS 证书申请失败 | 确认域名 A 记录已生效（`ping 你的域名` 应返回服务器 IP）、安全组放行 80；修复后执行 `certbot --nginx -d 你的域名 --email 你的邮箱 --agree-tos --redirect` |
| 构建很慢 / 拉依赖失败 | 脚本默认用 npmmirror 镜像；可在 `deploy/docker-compose.yml` 改 `NPM_REGISTRY` |
| 内存不足（构建时 OOM） | 加 2G swap：`fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile` |
| 端口 80/443 被占用 | 停掉占用进程：`ss -lntp \| grep -E ':80\|:443'`；或卸载 apache |
| 客服聊天连不上 | Nginx 配置里 `/ws/` 的 Upgrade 头是否生效；`docker compose logs` 看 ws 日志 |
| 更新后打不开 | `docker compose logs --tail=100 app` 看报错，必要时回滚：`git log` 找到上一个提交 `git checkout <commit>` 再 `bash deploy/update.sh` |
| 国内访问仍然慢 | 数据库 Supabase 在海外，API 延迟高；建议把数据库迁到香港/国内 PostgreSQL，或加香港 CDN（腾讯云 EdgeOne 国际版等） |

---

## 五、重要风险提醒（务必看）

1. **未备案域名 + 香港服务器**属于合规灰色地带：
   - 大陆访问一般可用，但仍可能被运营商、微信/QQ、反诈系统拦截
   - 不建议长期作为面向大陆用户的主站，**建议尽快备案并迁移国内云**
2. **业务模式风险**：抢券 + 回兑返现 + 充值提现的模式容易被举报/判定为资金盘或诈骗，可能导致域名被反诈拦截、支付通道受限，甚至法律风险。建议先做合规评估，页面避免"稳赚/返利/日入过万"等诱导表述。
3. **域名被浏览器/微信拦截**时：
   - 腾讯安全申诉 `urlsec.qq.com`、360 `fuwu.360.cn/shensu`、百度 `bsb.baidu.com`
   - 微信安全中心域名申诉；国家反诈中心 96110 反馈
4. **安全**：
   - 上线后修改默认隐藏入口（`ADMIN_PANEL_SLUG` / `KEFU_PANEL_SLUG`）
   - 管理员口令用强随机串；`deploy/.env.production` 权限 600，不要提交仓库
   - 服务器只暴露 22/80/443，3000 端口已绑定 127.0.0.1，不对外

---

## 六、目录说明

```
Dockerfile                        # 多阶段构建镜像
.dockerignore
deploy/
  install.sh                      # 一键部署脚本
  update.sh                       # 更新脚本
  docker-compose.yml              # 应用容器编排
  .env.production.example         # 环境变量示例
  nginx/huiqiang.conf.template    # Nginx 站点配置模板（含 WebSocket）
  README.md                       # 本文档
```
