/**
 * 聊天图片地址统一处理：
 * 数据库里保存的是私有 bucket 的 key（如 chat/admin/xxx.jpg），
 * 前端统一通过 /api/chat-image 代理读取，不依赖会过期的签名 URL。
 */
export function isChatImageKey(value: string | null | undefined): boolean {
  if (!value) return false;
  const v = String(value).trim();
  if (!v) return false;
  return !/^(https?:|data:|blob:|\/)/i.test(v);
}

export function chatImageSrc(value: string | null | undefined): string {
  if (!value) return '';
  const v = String(value).trim();
  if (!v) return '';
  if (!isChatImageKey(v)) return v;
  return `/api/chat-image?key=${encodeURIComponent(v)}`;
}
