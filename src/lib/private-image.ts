/**
 * 管理后台私有图片（身份证等）统一走站内代理：
 * 数据库存的是私有 bucket 的 key，直连 Supabase 签名地址在国内网络会加载失败/过期。
 * 这里只负责生成前端可用的同源地址，真正读取由 /api/admin/private-image 完成。
 */
export function privateImageSrc(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = String(value).trim();
  if (!v) return null;
  if (/^(data:|blob:|\/)/i.test(v)) return v;
  if (/^https?:/i.test(v)) return v;
  return `/api/admin/private-image?key=${encodeURIComponent(v)}`;
}
