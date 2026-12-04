import { getSupabaseAdminClient } from '@/storage/database/supabase-client';
import type { NextRequest } from 'next/server';

export interface ChatConversation {
  id: string;
  user_id: string;
  admin_id: string | null;
  status: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_user: number;
  unread_admin: number;
  created_at: string;
  updated_at: string;
  closed_by?: string | null;
  closed_at?: string | null;
  visitor_ip?: string | null;
  visitor_ua?: string | null;
  tags?: string[] | null;
  remark?: string | null;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender: 'user' | 'admin';
  content: string;
  is_read: boolean;
  created_at: string;
  msg_type?: 'text' | 'image';
  image_url?: string | null;
}

export interface AutoReplyRule {
  /** 关键词（多个用逗号分隔，命中任意一个即触发） */
  keyword: string;
  /** 自动回复内容 */
  reply: string;
}

export interface SupportSettings {
  online: 'online' | 'busy' | 'offline';
  work_start: string;
  work_end: string;
  auto_greeting: string;
  /** 客服头像（dataURL，可上传更换） */
  avatar: string;
  /** 常见问题自动回复规则（可在客服工作台设置里修改） */
  auto_replies: AutoReplyRule[];
}

export const DEFAULT_AUTO_REPLIES: AutoReplyRule[] = [
  {
    keyword: '抢券,抢不到,抢购失败,没抢到,库存',
    reply:
      '抢券失败常见原因：①未到本券场次时间 ②余额不足以支付 ③库存已抢完 ④未完成实名认证。\n请在券详情页核对场次与余额；如果确认都没问题，把券名发给我，我帮您查。',
  },
  {
    keyword: '回兑,回收,退款,返款,回兑进度',
    reply:
      '回兑提交后会进入人工审核，审核通过返还支付金额并额外奖励 5%，一般 1 个工作日内处理，可在【个人中心-快捷回兑】查看进度。\n如果超过 1 个工作日仍未处理，请把券名和申请时间发我。',
  },
  {
    keyword: '提现,到账,手续费,打款',
    reply:
      '提现申请提交后进入审核，审核通过后 1-3 个工作日到账；平台收取 1% 手续费，可在【个人中心-提现记录】查看进度。\n如需加急，请提供提现申请时间。',
  },
  {
    keyword: '绑卡,银行卡,收款账户,卡号',
    reply:
      '在【个人中心-设置-收款账户】输入卡号会自动识别银行，填写持卡人姓名和 6 位支付密码即可绑定。\n如需更换已绑定的银行卡，请联系在线客服处理。',
  },
  {
    keyword: '实名,认证,身份证',
    reply:
      '在【个人中心-设置-实名认证】上传身份证正反面并填写真实姓名即可提交，审核一般 1 个工作日内完成。\n认证通过后才能抢券和绑定收款账户。',
  },
];

const DEFAULT_SETTINGS: SupportSettings = {
  online: 'online',
  work_start: '09:00',
  work_end: '23:00',
  auto_greeting: '您好，欢迎来到惠抢券在线客服～请描述您遇到的问题，如：抢券失败、回兑进度、提现到账、账户绑定等，我们会尽快为您解答。',
  avatar: '',
  auto_replies: DEFAULT_AUTO_REPLIES,
};

function parseAutoReplies(raw: string | undefined): AutoReplyRule[] {
  if (!raw) return DEFAULT_AUTO_REPLIES;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_AUTO_REPLIES;
    const rules = parsed
      .map((item: unknown) => {
        const row = item as { keyword?: unknown; reply?: unknown };
        return {
          keyword: typeof row.keyword === 'string' ? row.keyword.trim() : '',
          reply: typeof row.reply === 'string' ? row.reply.trim() : '',
        };
      })
      .filter((rule) => rule.keyword && rule.reply)
      .slice(0, 30);
    return rules.length ? rules : DEFAULT_AUTO_REPLIES;
  } catch {
    return DEFAULT_AUTO_REPLIES;
  }
}

/** 从请求中解析访客 IP（优先 x-forwarded-for，其次真实 IP 头） */
export function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  const real = request.headers.get('x-real-ip');
  if (real) return real.trim();
  return '';
}

/** 解析 User-Agent 为可读设备描述 */
export function describeDevice(ua: string | null | undefined): {
  device: string;
  os: string;
  browser: string;
} {
  if (!ua) return { device: '未知设备', os: '', browser: '' };
  const u = ua;
  let device = '电脑';
  if (/iPad/i.test(u)) device = 'iPad';
  else if (/iPhone/i.test(u)) device = 'iPhone';
  else if (/Android/i.test(u)) {
    device = /Mobile/i.test(u) ? '安卓手机' : '安卓平板';
  } else if (/Windows Phone/i.test(u)) device = 'Windows 手机';
  else if (/Macintosh/i.test(u)) device = 'Mac';
  else if (/Windows/i.test(u)) device = 'Windows 电脑';

  let os = '';
  if (/Windows NT 11/i.test(u)) os = 'Windows 11';
  else if (/Windows NT 10/i.test(u)) os = 'Windows 10';
  else if (/Windows NT 6\.1/i.test(u)) os = 'Windows 7';
  else if (/Android (\d+[\.\d]*)/i.test(u)) os = `Android ${RegExp.$1}`;
  else if (/iPhone OS (\d+[_\d]*)/i.test(u)) os = `iOS ${RegExp.$1.replace(/_/g, '.')}`;
  else if (/Mac OS X (\d+[_\d]*)/i.test(u)) os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;

  let browser = '';
  if (/YaBrowser/i.test(u)) browser = 'Yandex';
  else if (/Edg\//i.test(u)) browser = 'Edge';
  else if (/OPR\//i.test(u)) browser = 'Opera';
  else if (/Chrome\/(\d+)/i.test(u)) browser = `Chrome ${RegExp.$1}`;
  else if (/Firefox\/(\d+)/i.test(u)) browser = `Firefox ${RegExp.$1}`;
  else if (/Safari\/(\d+)/i.test(u)) browser = `Safari`;

  return { device, os, browser };
}

export async function getOrCreateConversation(
  userId: string,
  meta?: { ip?: string; ua?: string },
): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();

  const { data: existing } = await supabase
    .from('chat_conversations')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'open')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    // 有 open 会话则更新访客 IP/设备（实时刷新设备信息）
    if (meta?.ip || meta?.ua) {
      await supabase
        .from('chat_conversations')
        .update({
          visitor_ip: meta.ip || existing.visitor_ip || '',
          visitor_ua: meta.ua || existing.visitor_ua || '',
        })
        .eq('id', existing.id);
      return {
        ...(existing as ChatConversation),
        visitor_ip: meta.ip || existing.visitor_ip || '',
        visitor_ua: meta.ua || existing.visitor_ua || '',
      };
    }
    return existing as ChatConversation;
  }

  const { data: created, error } = await supabase
    .from('chat_conversations')
    .insert({
      user_id: userId,
      status: 'open',
      unread_user: 0,
      unread_admin: 0,
      visitor_ip: meta?.ip || '',
      visitor_ua: meta?.ua || '',
    })
    .select('*')
    .single();

  if (error) {
    const { data: retry } = await supabase
      .from('chat_conversations')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'open')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return (retry as ChatConversation) || null;
  }

  return created as ChatConversation;
}

export async function getConversationById(id: string): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  return (data as ChatConversation) || null;
}

export async function insertMessage(
  conversationId: string,
  sender: 'user' | 'admin',
  content: string,
  msgType: 'text' | 'image' = 'text',
  imageUrl?: string,
): Promise<ChatMessage | null> {
  const supabase = getSupabaseAdminClient();
  const row: Record<string, unknown> = { conversation_id: conversationId, sender, content };
  if (msgType === 'image') {
    row.msg_type = 'image';
    row.image_url = imageUrl || '';
  } else {
    row.msg_type = 'text';
  }
  const { data, error } = await supabase
    .from('chat_messages')
    .insert(row)
    .select('*')
    .single();
  if (error) return null;
  return data as ChatMessage;
}

export async function touchConversation(
  conversation: ChatConversation,
  message: ChatMessage,
): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();
  const unreadUser =
    message.sender === 'admin' ? conversation.unread_user + 1 : conversation.unread_user;
  const unreadAdmin =
    message.sender === 'user' ? conversation.unread_admin + 1 : conversation.unread_admin;

  const { data, error } = await supabase
    .from('chat_conversations')
    .update({
      last_message: message.msg_type === 'image' ? '[图片]' : message.content,
      last_message_at: new Date().toISOString(),
      unread_user: unreadUser,
      unread_admin: unreadAdmin,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversation.id)
    .select('*')
    .single();

  if (error) return null;
  return { ...(data as ChatConversation), unread_user: unreadUser, unread_admin: unreadAdmin };
}

export async function markConversationRead(conversationId: string, role: 'user' | 'admin') {
  const supabase = getSupabaseAdminClient();
  const patch = role === 'admin' ? { unread_admin: 0 } : { unread_user: 0 };
  await supabase
    .from('chat_conversations')
    .update(patch)
    .eq('id', conversationId);
  await supabase
    .from('chat_messages')
    .update({ is_read: true })
    .eq('conversation_id', conversationId)
    .eq('sender', role === 'admin' ? 'user' : 'admin');
}

export async function closeConversation(
  conversationId: string,
  by: 'admin' | 'user',
): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('chat_conversations')
    .update({
      status: 'closed',
      closed_by: by,
      closed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversationId)
    .eq('status', 'open')
    .select('*')
    .single();
  if (error) return null;
  return data as ChatConversation;
}

export async function reopenConversation(conversationId: string): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('chat_conversations')
    .update({
      status: 'open',
      closed_by: null,
      closed_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversationId)
    .select('*')
    .single();
  if (error) return null;
  return data as ChatConversation;
}

export async function listUserConversations(userId: string): Promise<ChatConversation[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_conversations')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(50);
  return (data as ChatConversation[]) || [];
}

export async function listAllConversations(): Promise<
  (ChatConversation & { users: { username: string; real_name: string } | null })[]
> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_conversations')
    .select('*, users(username, real_name)')
    .order('updated_at', { ascending: false })
    .limit(200);
  return (data as (ChatConversation & { users: { username: string; real_name: string } | null })[]) || [];
}

export async function listConversationsByStatus(
  status: 'open' | 'closed',
): Promise<(ChatConversation & { users: { username: string; real_name: string } | null })[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_conversations')
    .select('*, users(username, real_name)')
    .eq('status', status)
    .order('updated_at', { ascending: false })
    .limit(200);
  return (data as (ChatConversation & { users: { username: string; real_name: string } | null })[]) || [];
}

export async function listMessages(
  conversationId: string,
  limit = 200,
): Promise<ChatMessage[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit);
  return (data as ChatMessage[]) || [];
}

// ─── 客服设置（30s 内存缓存，降低高频轮询的数据库压力） ─────────────────────────────────
let settingsCache: { value: SupportSettings; at: number } | null = null;
const SETTINGS_CACHE_TTL = 30_000;

export async function getSupportSettings(): Promise<SupportSettings> {
  if (settingsCache && Date.now() - settingsCache.at < SETTINGS_CACHE_TTL) {
    return settingsCache.value;
  }
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.from('system_settings').select('key, value');
  if (error) return DEFAULT_SETTINGS;
  const map: Record<string, string> = {};
  (data || []).forEach((r: { key: string; value: string }) => {
    map[r.key] = r.value;
  });
  const settings: SupportSettings = {
    online: (map['support_online'] as SupportSettings['online']) || DEFAULT_SETTINGS.online,
    work_start: map['support_work_start'] || DEFAULT_SETTINGS.work_start,
    work_end: map['support_work_end'] || DEFAULT_SETTINGS.work_end,
    auto_greeting: map['support_auto_greeting'] || DEFAULT_SETTINGS.auto_greeting,
    avatar: map['support_avatar'] || '',
    auto_replies: parseAutoReplies(map['support_auto_replies']),
  };
  settingsCache = { value: settings, at: Date.now() };
  return settings;
}

export async function updateSupportSettings(
  patch: Partial<SupportSettings>,
): Promise<SupportSettings> {
  const supabase = getSupabaseAdminClient();
  const entries: [string, string][] = [];
  if (patch.online !== undefined) entries.push(['support_online', patch.online]);
  if (patch.work_start !== undefined) entries.push(['support_work_start', patch.work_start]);
  if (patch.work_end !== undefined) entries.push(['support_work_end', patch.work_end]);
  if (patch.auto_greeting !== undefined) entries.push(['support_auto_greeting', patch.auto_greeting]);
  if (patch.avatar !== undefined) entries.push(['support_avatar', patch.avatar]);
  if (patch.auto_replies !== undefined) {
    entries.push(['support_auto_replies', JSON.stringify(patch.auto_replies.slice(0, 30))]);
  }

  for (const [key, value] of entries) {
    if (value === '') {
      // 空值（如清除头像）→ 删除该键
      await supabase.from('system_settings').delete().eq('key', key);
    } else {
      await supabase
        .from('system_settings')
        .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    }
  }
  settingsCache = null;
  return getSupportSettings();
}

// ─── 会话客户标签 / 备注 ───────────────────
export async function updateConversationTags(
  conversationId: string,
  tags: string[],
): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('chat_conversations')
    .update({ tags })
    .eq('id', conversationId)
    .select('*')
    .maybeSingle();
  if (error) return null;
  return data as ChatConversation;
}

export async function updateConversationRemark(
  conversationId: string,
  remark: string,
): Promise<ChatConversation | null> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('chat_conversations')
    .update({ remark })
    .eq('id', conversationId)
    .select('*')
    .maybeSingle();
  if (error) return null;
  return data as ChatConversation;
}

// ─── 快捷话术库 ──────────────────────────
export interface QuickReply {
  id: string;
  content: string;
  category: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export async function listQuickReplies(): Promise<QuickReply[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('quick_replies')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(200);
  return (data as QuickReply[]) || [];
}

const QUICK_REPLY_TITLE_SEP = '\u001F';

export async function createQuickReply(input: {
  content: string;
  category?: string;
  title?: string;
  sort_order?: number;
}): Promise<QuickReply | null> {
  const supabase = getSupabaseAdminClient();
  const category = input.category || '通用';
  const encodedCategory = input.title?.trim()
    ? `${category}${QUICK_REPLY_TITLE_SEP}${input.title.trim()}`
    : category;
  const { data, error } = await supabase
    .from('quick_replies')
    .insert({
      content: input.content,
      category: encodedCategory,
      sort_order: input.sort_order ?? 0,
    })
    .select('*')
    .single();
  if (error) return null;
  return data as QuickReply;
}

export async function deleteQuickReply(id: string): Promise<boolean> {
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from('quick_replies').update({ is_active: false }).eq('id', id);
  return !error;
}

// ─── 未读数 / 增量消息 / 分页 ────────────────────
export async function getUnreadTotal(userId: string): Promise<number> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_conversations')
    .select('unread_user')
    .eq('user_id', userId)
    .eq('status', 'open');
  return (data || []).reduce((sum, row: { unread_user: number | null }) => sum + (row.unread_user || 0), 0);
}

export async function listMessagesAfter(
  conversationId: string,
  afterIso: string,
  limit = 100,
): Promise<ChatMessage[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .gt('created_at', afterIso)
    .order('created_at', { ascending: true })
    .limit(limit);
  return (data as ChatMessage[]) || [];
}

export async function listMessagesBefore(
  conversationId: string,
  beforeIso: string,
  limit = 50,
): Promise<ChatMessage[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .lt('created_at', beforeIso)
    .order('created_at', { ascending: false })
    .limit(limit);
  return ((data as ChatMessage[]) || []).reverse();
}

/** 关闭超过 30 分钟无消息的 open 会话（用户要求：对话 30 分钟自动结束） */
let lastStaleCloseAt = 0;
export async function closeStaleConversations(userId?: string): Promise<void> {
  // 客服/用户端每次拉列表都会调用；限制为每分钟最多一次，避免高频 UPDATE 拖慢接口
  const now = Date.now();
  if (now - lastStaleCloseAt < 60_000) return;
  lastStaleCloseAt = now;
  const supabase = getSupabaseAdminClient();
  const cutoff = new Date(now - 30 * 60 * 1000).toISOString();
  let query = supabase
    .from('chat_conversations')
    .update({
      status: 'closed',
      closed_by: 'system',
      closed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('status', 'open')
    .lt('updated_at', cutoff);
  if (userId) query = query.eq('user_id', userId);
  await query;
}

// ─── 关键词自动回复（常见问题） ────────────────────


/** 命中常见问题关键词时自动回复一次（同一会话同一回复不重复） */
export async function maybeAutoReply(
  conversationId: string,
  userContent: string,
): Promise<ChatMessage | null> {
  const settings = await getSupportSettings();
  const rules = settings.auto_replies.length ? settings.auto_replies : DEFAULT_AUTO_REPLIES;

  // 归一化：去掉空格和常见标点，方便「怎么抢券」「抢券怎么办」等口语化输入也能命中
  const normalized = userContent
    .toLowerCase()
    .replace(/[\s,，。.!！?？、;；:：'"“”‘’()（）【】\[\]]/g, '');

  const hit = rules.find((rule) => {
    const keywords = rule.keyword
      .split(/[,，、\s]+/)
      .map((k) => k.trim().toLowerCase().replace(/[\s,，。.!！?？、;；:："'“”‘’()（）【】\[\]]/g, ''))
      .filter(Boolean);
    return keywords.some((k) => normalized.includes(k) || (normalized.length >= 2 && k.includes(normalized)));
  });

  // 没命中关键词也兜底回复一次（只回复一次，避免每条消息都刷屏）
  const FALLBACK_REPLY = '您好，已收到您的问题，客服会尽快回复您。您也可以点击上方常见问题快速查看答案～';
  const replyContent = hit ? hit.reply : FALLBACK_REPLY;

  const supabase = getSupabaseAdminClient();
  const { data: exists } = await supabase
    .from('chat_messages')
    .select('id')
    .eq('conversation_id', conversationId)
    .eq('sender', 'admin')
    .eq('content', replyContent)
    .limit(1)
    .maybeSingle();
  if (exists) return null;

  const conversation = await getConversationById(conversationId);
  if (!conversation) return null;
  const message = await insertMessage(conversationId, 'admin', replyContent, 'text');
  if (!message) return null;
  await touchConversation(conversation, message);
  return message;
}

// ─── 消息限流 / 内容安全检查 ─────────────────────
const RATE_BUCKETS = new Map<string, number[]>();

/** 简单内存限流（同一 key 在 windowMs 内最多 max 条）；多实例部署时各自计数，足够防刷屏 */
export function checkRateLimit(key: string, max = 12, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = (RATE_BUCKETS.get(key) || []).filter((t) => now - t < windowMs);
  if (bucket.length >= max) {
    RATE_BUCKETS.set(key, bucket);
    return false;
  }
  bucket.push(now);
  RATE_BUCKETS.set(key, bucket);
  return true;
}

const BLOCKED_WORDS = ['代刷', '套现', '洗钱', '赌博', '色情', '发票代开', '博彩'];

export function containsBlockedWords(content: string): boolean {
  return BLOCKED_WORDS.some((word) => content.includes(word));
}

/** 校验图片地址：允许上传后的 https 地址或历史 dataURL（限制体积） */
export function isValidImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  if (value.startsWith('data:image/')) return value.length <= 2 * 1024 * 1024;
  return /^https?:\/\//i.test(value) && value.length <= 2048;
}
