import { getSupabaseAdminClient } from '@/storage/database/supabase-client';

/**
 * 私有上传存储：
 * - 实名身份证照片、聊天图片等敏感文件存入私有 bucket `uploads-private`
 * - 数据库只保存 storage key（如 `id-card/<uid>/123.jpg`），不保存公开 URL
 * - 读取时由服务端换取短期签名 URL（默认 1 小时）
 * - 旧的公开 URL（历史数据）原样返回，保证兼容
 */

export const PRIVATE_BUCKET = 'uploads-private';

let bucketEnsured = false;

/** 确保私有 bucket 存在且为 private（首次上传/读取时自动执行） */
export async function ensurePrivateBucket(): Promise<void> {
  if (bucketEnsured) return;
  try {
    const supabase = getSupabaseAdminClient();
    const { data: bucket } = await supabase.storage.getBucket(PRIVATE_BUCKET);
    if (!bucket) {
      await supabase.storage.createBucket(PRIVATE_BUCKET, { public: false });
    } else if ((bucket as { public?: boolean }).public) {
      await supabase.storage.updateBucket(PRIVATE_BUCKET, { public: false });
    }
    bucketEnsured = true;
  } catch {
    // 忽略：bucket 权限/网络问题不阻塞主流程
  }
}

export interface PrivateUploadResult {
  key: string;
  signedUrl: string;
}

/** 上传文件到私有 bucket，返回 storage key 与临时签名 URL */
export async function uploadPrivateFile(
  buffer: Buffer,
  contentType: string,
  key: string,
): Promise<PrivateUploadResult> {
  await ensurePrivateBucket();
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .upload(key, buffer, { contentType, upsert: false });
  if (error) throw error;
  const { data } = await supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(key, 60 * 60);
  return { key, signedUrl: data?.signedUrl || '' };
}

/** 从历史公开 URL 中提取 bucket 与对象路径 */
function parseStorageUrl(value: string): { bucket: string; path: string } | null {
  const match = value.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/);
  if (!match) return null;
  return { bucket: match[1], path: decodeURIComponent(match[2]) };
}

/** 把数据库里的值（key / 旧 URL / 外链 / dataURL）解析为可展示的 URL */
export async function resolvePrivateUrl(
  value: string | null | undefined,
  expiresIn = 60 * 60,
): Promise<string> {
  if (!value) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:')) return raw;

  // 历史公开 URL：旧 uploads bucket 里的对象保持原样（迁移脚本可转私有）
  const parsed = parseStorageUrl(raw);
  if (parsed) {
    if (parsed.bucket !== PRIVATE_BUCKET) return raw;
    // 私有 bucket 的 URL（含过期签名）→ 重新签发
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(parsed.path, expiresIn);
    return data?.signedUrl || '';
  }

  // 外部链接（http/https）直接返回
  if (/^https?:\/\//i.test(raw)) return raw;

  // 视为 storage key
  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(raw, expiresIn);
    return data?.signedUrl || '';
  } catch {
    return '';
  }
}

/** 批量解析（对象数组里的指定字段） */
export async function resolvePrivateUrlsInList<T>(
  list: T[],
  pick: (item: T) => string | null | undefined,
  apply: (item: T, url: string) => T,
): Promise<T[]> {
  return Promise.all(
    list.map(async (item) => {
      const url = await resolvePrivateUrl(pick(item));
      return apply(item, url);
    }),
  );
}
