/**
 * 轻量进程内缓存：用于公开只读数据（抵扣券/轮播图/分类/场次/文章）。
 * 目的：避免每个访客请求都跨海查 Supabase，降低首屏延迟。
 * 注意：单容器进程内缓存，TTL 到期自动失效；后台修改数据最多延迟 TTL 后生效。
 */
type CacheEntry = { value: unknown; expiresAt: number };

const MAX_ENTRIES = 300;
const store = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }

  const pending = inflight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = loader()
    .then((value) => {
      // 缓存上限保护：攻击者用随机参数刷接口时不会把内存撑爆
      if (!store.has(key) && store.size >= MAX_ENTRIES) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise as Promise<T>;
}

/** 主动清空公开缓存（后台修改数据后可调用） */
export function clearPublicCache(prefix?: string) {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
