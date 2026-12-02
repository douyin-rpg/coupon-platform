import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { verifyAdminAuth } from '@/lib/auth';
import {
  insertMessage,
  touchConversation,
  getConversationById,
  closeConversation,
  reopenConversation,
  listMessages,
  listMessagesAfter,
  closeStaleConversations,
  listAllConversations,
  listConversationsByStatus,
  getSupportSettings,
  updateSupportSettings,
  updateConversationTags,
  updateConversationRemark,
  describeDevice,
  type SupportSettings,
} from '@/lib/support';
import { notifyUserChatUpdate, notifyChatUpdate, notifyAllUsers } from '@/ws-handlers/chat';
import { resolvePrivateUrl } from '@/lib/private-storage';
import { broadcastChatSignal } from '@/lib/realtime-server';

// GET /api/admin/support - 会话列表（?status=open|closed|all）
// GET /api/admin/support?conversationId=xxx - 指定会话消息历史
export async function GET(request: NextRequest) {
  try {
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const conversationId = request.nextUrl.searchParams.get('conversationId');
    if (conversationId) {
      const conversation = await getConversationById(conversationId);
      const after = request.nextUrl.searchParams.get('after') || '';
      const messages = after
        ? await listMessagesAfter(conversationId, after)
        : await listMessages(conversationId);
      const supabase = getSupabaseClient();
      const userId = conversation?.user_id || '';
      const { data: user } = await supabase
        .from('users')
        .select('username, real_name, id, phone, created_at, verify_status, login_frozen, funds_frozen, balance, bank_bound, bank_name, bank_card_number, credit_score, payment_password_set')
        .eq('id', userId)
        .maybeSingle();
      const device = describeDevice(conversation?.visitor_ua);

      // ── 客户 360：待办数量统计（供客服工作台侧栏使用）──
      const [{ count: couponCount }, { count: pendingWithdrawals }, { count: pendingRedemptions }] = await Promise.all([
        supabase.from('user_coupons').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('withdrawals').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'pending'),
        supabase
          .from('redemption_requests')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('status', 'pending'),
      ]);
      const cardLast4 = user?.bank_card_number ? String(user.bank_card_number).slice(-4) : '';
      const resolvedMessages = await Promise.all(
        messages.map(async (m) =>
          m.msg_type === 'image' ? { ...m, image_url: await resolvePrivateUrl(m.image_url) } : m,
        ),
      );

      const customer = user
        ? {
            balance: Number(user.balance) || 0,
            credit_score: user.credit_score ?? null,
            bankBound: !!user.bank_bound,
            bankName: user.bank_name || '',
            bankCardLast4: cardLast4,
            paymentPasswordSet: !!user.payment_password_set,
            couponCount: couponCount || 0,
            pendingWithdrawals: pendingWithdrawals || 0,
            pendingRedemptions: pendingRedemptions || 0,
          }
        : null;

      return NextResponse.json({ conversation, messages: resolvedMessages, user: user || null, customer, device });
    }

    await closeStaleConversations();
    const status = request.nextUrl.searchParams.get('status') || 'all';
    const conversations =
      status === 'open'
        ? await listConversationsByStatus('open')
        : status === 'closed'
          ? await listConversationsByStatus('closed')
          : await listAllConversations();
    const settings = await getSupportSettings();
    return NextResponse.json({ conversations, settings });
  } catch {
    return NextResponse.json({ error: '获取会话失败' }, { status: 500 });
  }
}

// POST /api/admin/support - 发送/回复消息（支持图片）
export async function POST(request: NextRequest) {
  try {
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const body = await request.json();
    const conversationId = body?.conversationId;
    const content = (body?.content || '').trim();
    const msgType: 'text' | 'image' = body?.msgType === 'image' ? 'image' : 'text';
    const imageUrl = body?.imageUrl;
    if (!conversationId || !content) {
      return NextResponse.json({ error: '参数不完整' }, { status: 400 });
    }

    const conversation = await getConversationById(conversationId);
    if (!conversation) {
      return NextResponse.json({ error: '会话不存在' }, { status: 404 });
    }

    const message = await insertMessage(conversationId, 'admin', content, msgType, imageUrl);
    if (!message) {
      return NextResponse.json({ error: '发送失败' }, { status: 500 });
    }

    const updated = await touchConversation(conversation, message);
    if (updated) {
      try {
        const pushMessage =
          message.msg_type === 'image'
            ? { ...message, image_url: await resolvePrivateUrl(message.image_url) }
            : message;
        notifyUserChatUpdate(conversation.user_id, {
          type: 'chat:message',
          payload: { conversation: updated, message: pushMessage },
        });
        void broadcastChatSignal({ audience: `user:${conversation.user_id}`, type: 'message', conversationId });
        void broadcastChatSignal({ audience: 'admin', type: 'message', conversationId });
      } catch {
        // ignore
      }
    }

    const responseMessage =
      message.msg_type === 'image'
        ? { ...message, image_url: await resolvePrivateUrl(message.image_url) }
        : message;

    return NextResponse.json({
      message: responseMessage,
      conversation: updated || conversation,
    });
  } catch {
    return NextResponse.json({ error: '发送失败' }, { status: 500 });
  }
}

// PATCH /api/admin/support - 标记已读 / 关闭会话 / 重开会话 / 更新客服设置
export async function PATCH(request: NextRequest) {
  try {
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const body = await request.json();
    const { action } = body;

    // 更新客服设置
    if (action === 'settings') {
      const patch: Partial<SupportSettings> = {};
      if (body.online && ['online', 'busy', 'offline'].includes(body.online)) {
        patch.online = body.online;
      }
      if (typeof body.work_start === 'string') patch.work_start = body.work_start;
      if (typeof body.work_end === 'string') patch.work_end = body.work_end;
      if (typeof body.auto_greeting === 'string') patch.auto_greeting = body.auto_greeting;
      if (typeof body.avatar === 'string' && body.avatar.length <= 512 * 1024) {
        patch.avatar = body.avatar;
      }
      if (Array.isArray(body.auto_replies)) {
        patch.auto_replies = body.auto_replies
          .map((item: unknown) => {
            const row = item as { keyword?: unknown; reply?: unknown };
            return {
              keyword: typeof row.keyword === 'string' ? row.keyword.trim().slice(0, 80) : '',
              reply: typeof row.reply === 'string' ? row.reply.trim().slice(0, 800) : '',
            };
          })
          .filter((rule: { keyword: string; reply: string }) => rule.keyword && rule.reply)
          .slice(0, 30);
      }
      if (Object.keys(patch).length === 0) {
        return NextResponse.json({ error: '参数不完整' }, { status: 400 });
      }
      const settings = await updateSupportSettings(patch);
      try {
        notifyChatUpdate({ type: 'chat:settings:update', payload: { settings } });
        notifyAllUsers({ type: 'chat:status', payload: { settings } });
        void broadcastChatSignal({ audience: 'all', type: 'settings' });
      } catch {
        // ignore
      }
      return NextResponse.json({ settings });
    }

    const { conversationId } = body;
    if (!conversationId) {
      return NextResponse.json({ error: '参数不完整' }, { status: 400 });
    }

    const conversation = await getConversationById(conversationId);

    // 设置客户标签
    if (action === 'tags') {
      if (!Array.isArray(body.tags)) {
        return NextResponse.json({ error: '标签格式错误' }, { status: 400 });
      }
      const tags = body.tags
        .map((t: unknown) => (typeof t === 'string' ? t.trim() : ''))
        .filter((t: string) => t && t.length <= 20)
        .slice(0, 10);
      const updated = await updateConversationTags(conversationId, tags);
      if (!updated) {
        return NextResponse.json({ error: '设置标签失败' }, { status: 500 });
      }
      notifyChatUpdate({ type: 'chat:tags', payload: { conversation: updated } });
      return NextResponse.json({ conversation: updated });
    }

    // 设置客户备注
    if (action === 'remark') {
      const remark = typeof body.remark === 'string' ? body.remark.trim().slice(0, 200) : '';
      const updated = await updateConversationRemark(conversationId, remark);
      if (!updated) {
        return NextResponse.json({ error: '设置备注失败' }, { status: 500 });
      }
      notifyChatUpdate({ type: 'chat:remark', payload: { conversation: updated } });
      return NextResponse.json({ conversation: updated });
    }

    if (action === 'close') {
      const closed = await closeConversation(conversationId, 'admin');
      if (!closed) {
        return NextResponse.json({ error: '会话不存在或已关闭' }, { status: 400 });
      }
      try {
        notifyUserChatUpdate(conversation?.user_id || '', {
          type: 'chat:closed',
          payload: { conversation: closed, by: 'admin' },
        });
        notifyChatUpdate({
          type: 'chat:closed',
          payload: { conversation: closed, by: 'admin' },
        });
        void broadcastChatSignal({ audience: `user:${conversation?.user_id || ''}`, type: 'closed', conversationId });
        void broadcastChatSignal({ audience: 'admin', type: 'closed', conversationId });
      } catch {
        // ignore
      }
      return NextResponse.json({ conversation: closed });
    }

    if (action === 'reopen') {
      const reopened = await reopenConversation(conversationId);
      if (!reopened) {
        return NextResponse.json({ error: '会话不存在' }, { status: 400 });
      }
      try {
        notifyUserChatUpdate(reopened.user_id, {
          type: 'chat:reopen',
          payload: { conversation: reopened },
        });
        notifyChatUpdate({ type: 'chat:reopen', payload: { conversation: reopened } });
        void broadcastChatSignal({ audience: `user:${reopened.user_id}`, type: 'reopen', conversationId });
        void broadcastChatSignal({ audience: 'admin', type: 'reopen', conversationId });
      } catch {
        // ignore
      }
      return NextResponse.json({ conversation: reopened });
    }

    // 默认：标记已读
    const supabase = getSupabaseClient();
    await supabase.from('chat_conversations').update({ unread_admin: 0 }).eq('id', conversationId);
    await supabase
      .from('chat_messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .eq('sender', 'user');
    void broadcastChatSignal({ audience: `user:${conversation?.user_id || ''}`, type: 'read', conversationId });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '操作失败' }, { status: 500 });
  }
}