/**
 * 公开对象存储 URL 转换成站内代理地址：
 *   https://xxx.supabase.co/storage/v1/object/public/uploads/a.png
 *   -> /supa-img/uploads/a.png
 *
 * 然后由香港服务器的 Nginx 反向代理到 Supabase，并做磁盘缓存。
 * 这样国内用户访问图片时走香港节点，不必每次跨海回源。
 */
const SUPABASE_URL = (process.env.COZE_SUPABASE_URL || '').replace(/\/+$/, '');
const PUBLIC_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/`;

export function publicObjectUrl(url?: string | null): string | null {
  if (!url) return null;
  if (SUPABASE_URL && url.startsWith(PUBLIC_PREFIX)) {
    return `/supa-img/${url.slice(PUBLIC_PREFIX.length)}`;
  }
  return url;
}

/** 批量转换对象里的指定字段（常见：image_url、icon、cover_image） */
export function mapPublicUrls<T extends Record<string, unknown>>(item: T, fields: string[]): T {
  if (!item) return item;
  const copy: Record<string, unknown> = { ...item };
  for (const field of fields) {
    const value = copy[field];
    if (typeof value === 'string') copy[field] = publicObjectUrl(value);
  }
  return copy as T;
}
