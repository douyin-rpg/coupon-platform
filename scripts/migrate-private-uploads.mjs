/**
 * 历史图片迁移脚本：把旧的公开 bucket（uploads）中的敏感图片迁移到私有 bucket（uploads-private），
 * 并把数据库里的公开 URL 替换为 storage key（之后由服务端签名访问）。
 *
 * 用法（在本地/服务器上，配好服务端环境变量后执行）：
 *   COZE_SUPABASE_URL=... COZE_SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate-private-uploads.mjs
 *   加 --delete 参数会在迁移成功后删除旧公开对象（确认无误后再用）
 *
 * 覆盖范围：users.id_card_front / users.id_card_back、chat_messages.image_url
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.COZE_SUPABASE_URL;
const key = process.env.COZE_SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('缺少 COZE_SUPABASE_URL / COZE_SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const deleteOld = process.argv.includes('--delete');
const supabase = createClient(url, key, { auth: { persistSession: false } });
const PRIVATE = 'uploads-private';
const PUBLIC = 'uploads';

function parsePublicUrl(value) {
  if (!value || typeof value !== 'string') return null;
  const m = value.match(/\/storage\/v1\/object\/public\/uploads\/(.+?)(?:\?|$)/);
  return m ? decodeURIComponent(m[1]) : null;
}

async function migrateObject(oldPath, newKey) {
  const { data: blob, error } = await supabase.storage.from(PUBLIC).download(oldPath);
  if (error || !blob) {
    console.warn('  下载失败，跳过:', oldPath, error?.message || '');
    return false;
  }
  const contentType = blob.type || 'image/jpeg';
  const { error: upErr } = await supabase.storage
    .from(PRIVATE)
    .upload(newKey, blob, { contentType, upsert: true });
  if (upErr) {
    console.warn('  上传私有桶失败，跳过:', newKey, upErr.message);
    return false;
  }
  if (deleteOld) {
    await supabase.storage.from(PUBLIC).remove([oldPath]);
  }
  return true;
}

async function main() {
  try {
    const { data: bucket } = await supabase.storage.getBucket(PRIVATE);
    if (!bucket) await supabase.storage.createBucket(PRIVATE, { public: false });
  } catch {
    await supabase.storage.createBucket(PRIVATE, { public: false }).catch(() => {});
  }

  let migrated = 0;
  let skipped = 0;

  // 1) 实名身份证照片
  const { data: users, error: usersErr } = await supabase
    .from('users')
    .select('id, id_card_front, id_card_back')
    .or('id_card_front.not.is.null,id_card_back.not.is.null');
  if (usersErr) throw usersErr;
  for (const user of users || []) {
    for (const field of ['id_card_front', 'id_card_back']) {
      const oldPath = parsePublicUrl(user[field]);
      if (!oldPath) { skipped++; continue; }
      const newKey = `id-card/${user.id}/${Date.now()}_${oldPath.split('/').pop()}`;
      if (await migrateObject(oldPath, newKey)) {
        await supabase.from('users').update({ [field]: newKey }).eq('id', user.id);
        migrated++;
        console.log(`用户 ${user.id} ${field} 已迁移`);
      }
    }
  }

  // 2) 聊天图片
  const { data: messages, error: msgErr } = await supabase
    .from('chat_messages')
    .select('id, image_url')
    .eq('msg_type', 'image')
    .not('image_url', 'is', null);
  if (msgErr) throw msgErr;
  for (const msg of messages || []) {
    const oldPath = parsePublicUrl(msg.image_url);
    if (!oldPath) { skipped++; continue; }
    const newKey = `chat/legacy/${Date.now()}_${oldPath.split('/').pop()}`;
    if (await migrateObject(oldPath, newKey)) {
      await supabase.from('chat_messages').update({ image_url: newKey }).eq('id', msg.id);
      migrated++;
      console.log(`消息 ${msg.id} 图片已迁移`);
    }
  }

  console.log(`完成：迁移 ${migrated} 个对象，跳过 ${skipped} 个（非公开 URL 或不可下载）`);
  console.log('提示：确认无误后可加 --delete 重新执行，清理旧公开对象；或手动清空 uploads bucket 中的敏感文件');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
