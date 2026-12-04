/**
 * 轻量级单实例接口限流。
 * 目的：防止脚本刷注册/抢券/回兑等写接口，制造脏数据或拖垮数据库。
 * 注意：多实例部署时需要在网关层（Nginx/Cloudflare）做统一限流。
 */
const buckets = new Map<string, number[]>();
let lastCleanup = 0;

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();

  // 每 5 分钟清理一次过期 key，避免 Map 无限膨胀
  if (now - lastCleanup > 5 * 60 * 1000) {
    lastCleanup = now;
    for (const [k, times] of buckets) {
      const alive = times.filter((t) => now - t < windowMs);
      if (alive.length === 0) buckets.delete(k);
      else buckets.set(k, alive);
    }
  }

  const times = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (times.length >= max) {
    buckets.set(key, times);
    return false;
  }
  times.push(now);
  buckets.set(key, times);
  return true;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}
