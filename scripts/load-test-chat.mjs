/**
 * 客服链路压测脚本
 *
 * 用法示例（先在本地/线上准备一个测试账号）：
 *   node scripts/load-test-chat.mjs --base http://127.0.0.1:5000 --users 50 --duration 60
 *   node scripts/load-test-chat.mjs --base https://coupon-platform110.vercel.app \
 *     --user demo_user --password 'xxx' --users 100 --duration 120 --message-every 30
 *
 * 可选参数：
 *   --base            站点地址（默认 http://127.0.0.1:5000）
 *   --user/--password 测试用户账号（自动登录拿 auth_token；不传则匿名请求，仅能测 401 链路）
 *   --admin-password  管理员口令（自动登录拿 admin_token，测客服工作台轮询）
 *   --users           模拟用户数（默认 20）
 *   --duration        压测秒数（默认 60）
 *   --interval        轮询间隔毫秒（默认 2500，与线上自适应轮询相近）
 *   --message-every   每 N 秒发一条消息（默认 0 = 只读，避免触发限流）
 *   --json            输出 JSON 结果
 *
 * 注意：真实压测建议用独立测试账号，且从小规模（10-20 并发）逐步加量，观察 Vercel/Supabase 指标。
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
function arg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}
const BASE = arg('base', 'http://127.0.0.1:5000').replace(/\/$/, '');
const USERS = Number(arg('users', '20'));
const DURATION = Number(arg('duration', '60'));
const INTERVAL = Number(arg('interval', '2500'));
const MESSAGE_EVERY = Number(arg('message-every', '0'));
const USERNAME = arg('user', '');
const PASSWORD = arg('password', '');
const ADMIN_PASSWORD = arg('admin-password', '');
const JSON_OUT = args.includes('--json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loginUser() {
  if (!USERNAME || !PASSWORD) return '';
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`用户登录失败: ${res.status}`);
  const cookies = res.headers.getSetCookie?.() || [];
  const token = cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('auth_token='));
  return token || '';
}

async function loginAdmin() {
  if (!ADMIN_PASSWORD) return '';
  const res = await fetch(`${BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  if (!res.ok) throw new Error(`管理员登录失败: ${res.status}`);
  const cookies = res.headers.getSetCookie?.() || [];
  const token = cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('admin_token='));
  return token || '';
}

const stats = {
  requests: 0,
  errors: 0,
  statuses: {},
  latencies: [],
  startedAt: Date.now(),
};

function record(status, latency) {
  stats.requests += 1;
  stats.latencies.push(latency);
  stats.statuses[status] = (stats.statuses[status] || 0) + 1;
  if (status === 0 || status >= 500) stats.errors += 1;
}

async function timedFetch(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
    const body = await res.text();
    record(res.status, performance.now() - start);
    return { status: res.status, body };
  } catch {
    record(0, performance.now() - start);
    return { status: 0, body: '' };
  }
}

async function virtualUser(id, cookie, stopAt) {
  let after = '';
  let lastMessageAt = 0;
  while (Date.now() < stopAt) {
    const url = `${BASE}/api/user/support${after ? `?after=${encodeURIComponent(after)}` : ''}`;
    const { status, body } = await timedFetch(url, { headers: cookie ? { cookie } : {} });
    if (status === 200) {
      try {
        const data = JSON.parse(body);
        const messages = data.messages || [];
        if (messages.length) {
          const latest = messages.reduce((a, m) => (m.created_at > a ? m.created_at : a), '');
          if (latest) after = latest;
        }
      } catch {
        // ignore
      }
    }
    // 可选：周期性发消息（会触发 12 条/分钟限流，属正常观察项）
    if (MESSAGE_EVERY > 0 && id === 0 && Date.now() - lastMessageAt > MESSAGE_EVERY * 1000) {
      lastMessageAt = Date.now();
      await timedFetch(`${BASE}/api/user/support`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
        body: JSON.stringify({ content: `压测消息 ${new Date().toISOString()}` }),
      });
    }
    await sleep(INTERVAL);
  }
}

async function virtualAdmin(cookie, stopAt) {
  while (Date.now() < stopAt) {
    await timedFetch(`${BASE}/api/admin/support?status=open`, { headers: cookie ? { cookie } : {} });
    await sleep(Math.max(500, INTERVAL));
  }
}

function percentile(list, p) {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx]);
}

async function main() {
  console.log(`压测目标: ${BASE}`);
  console.log(`模拟用户: ${USERS} | 时长: ${DURATION}s | 轮询间隔: ${INTERVAL}ms | 发消息: ${MESSAGE_EVERY ? `每 ${MESSAGE_EVERY}s` : '否'}`);

  let userCookie = '';
  let adminCookie = '';
  try {
    userCookie = await loginUser();
    if (userCookie) console.log('用户登录成功');
  } catch (e) {
    console.warn(String(e.message));
  }
  try {
    adminCookie = await loginAdmin();
    if (adminCookie) console.log('管理员登录成功');
  } catch (e) {
    console.warn(String(e.message));
  }

  const stopAt = Date.now() + DURATION * 1000;
  const tasks = [];
  for (let i = 0; i < USERS; i += 1) tasks.push(virtualUser(i, userCookie, stopAt));
  if (adminCookie) tasks.push(virtualAdmin(adminCookie, stopAt));
  await Promise.all(tasks);

  const elapsed = (Date.now() - stats.startedAt) / 1000;
  const result = {
    base: BASE,
    users: USERS,
    duration: elapsed,
    requests: stats.requests,
    errors: stats.errors,
    errorRate: stats.requests ? +(stats.errors / stats.requests * 100).toFixed(2) : 0,
    rps: +(stats.requests / elapsed).toFixed(2),
    p50: percentile(stats.latencies, 50),
    p95: percentile(stats.latencies, 95),
    p99: percentile(stats.latencies, 99),
    statuses: stats.statuses,
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(result, null, 2));
    const file = `load-test-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    fs.writeFileSync(file, JSON.stringify(result, null, 2));
    console.log('已保存:', file);
    return;
  }

  console.log('\n===== 压测结果 =====');
  console.log(`请求数: ${result.requests} | RPS: ${result.rps}`);
  console.log(`错误率: ${result.errorRate}% (网络错误 + 5xx)`);
  console.log(`延迟: p50=${result.p50}ms  p95=${result.p95}ms  p99=${result.p99}ms`);
  console.log('状态码分布:', JSON.stringify(result.statuses));
  console.log('\n判断参考: p95 < 1000ms 且错误率 < 1% 基本健康；p95 > 2000ms 或错误率 > 5% 需要加资源/改架构');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
