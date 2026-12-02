import { getSupabaseAdminClient } from '@/storage/database/supabase-client';

/**
 * 用户头像（不新增表结构）：存于 system_settings 的 `user_avatar:<userId>`。
 * 头像文件存放在公开 bucket `uploads/avatars/...`，URL 可长期直接访问。
 */

const KEY_PREFIX = 'user_avatar:';

function keyOf(userId: string) {
  return `${KEY_PREFIX}${userId}`;
}

export async function getUserAvatar(userId: string): Promise<string | null> {
  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', keyOf(userId))
      .maybeSingle();
    const value = (data as { value?: string } | null)?.value;
    return value && /^https?:\/\//i.test(value) ? value : null;
  } catch {
    return null;
  }
}

export async function setUserAvatar(userId: string, url: string): Promise<boolean> {
  try {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase
      .from('system_settings')
      .upsert(
        { key: keyOf(userId), value: url, updated_at: new Date().toISOString() },
        { onConflict: 'key' },
      );
    return !error;
  } catch {
    return false;
  }
}

export async function clearUserAvatar(userId: string): Promise<boolean> {
  try {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.from('system_settings').delete().eq('key', keyOf(userId));
    return !error;
  } catch {
    return false;
  }
}

/** 上传头像文件到公开 bucket，返回公开 URL（失败抛错） */
export async function uploadAvatarFile(
  userId: string,
  buffer: Buffer,
  contentType: string,
  ext: string,
): Promise<string> {
  const supabase = getSupabaseAdminClient();
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b: { name: string }) => b.name === 'uploads')) {
    await supabase.storage.createBucket('uploads', { public: true });
  }
  const path = `avatars/${userId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from('uploads')
    .upload(path, buffer, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from('uploads').getPublicUrl(path);
  return data.publicUrl;
}
