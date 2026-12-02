import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth';
import {
  getOrCreateConversation,
  insertMessage,
  touchConversation,
  markConversationRead,
  listMessages,
  listMessagesAfter,
  listMessagesBefore,
  getUnreadTotal,
  maybeAutoReply,
  checkRateLimit,
  containsBlockedWords,
  isValidImageUrl,
  closeStaleConversations,
  getClientIp,
  getSupportSettings,
} from '@/lib/support';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';
import { notifyChatUpdate, notifyUserChatUpdate } from '@/ws-handlers/chat';
import { resolvePrivateUrl } from '@/lib/private-storage';
import { broadcastChatSignal } from '@/lib/realtime-server';

function getUa(request: NextRequest): string {
  return request.headers.get('user-agent') || '';
}

// GET /api/user/support - 获取我的会话（不存在则创建）与消息历史 + 客服状态
export async function GET(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const ip = getClientIp(request);
    const ua = getUa(request);
    await closeStaleConversations(userId);
    const conversation = await getOrCreateConversation(userId, { ip, ua });
    if (!conversation) {
      return NextResponse.json({ error: '创建会话失败' }, { status: 500 });
    }

    // 增量拉取：after=最后一条消息时间；分页：before=最早一条消息时间
    const after = request.nextUrl.searchParams.get('after') || '';
    const before = request.nextUrl.searchParams.get('before') || '';
    let messages = after
      ? await listMessagesAfter(conversation.id, after)
      : before
        ? await listMessagesBefore(conversation.id, before)
        : await listMessages(conversation.id);
    // 倒序游标返回时统一按时间正序
    messages = [...messages].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    const settings = await getSupportSettings();
    const unread = await getUnreadTotal(userId);

    // 图片消息存的是私有 storage key → 下发前换成短期签名 URL
    const resolvedMessages = await Promise.all(
      messages.map(async (m) =>
        m.msg_type === 'image'
          ? { ...m, image_url: await resolvePrivateUrl(m.image_url) }
          : m,
      ),
    );

    return NextResponse.json({ conversation, messages: resolvedMessages, settings, unread });
  } catch {
    return NextResponse.json({ error: '获取会话失败' }, { status: 500 });
  }
}

// POST /api/user/support - 发送消息（WS 不可用时的 REST 兜底）
export async function POST(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    const content = (body?.content || '').trim();
    const msgType: 'text' | 'image' = body?.msgType === 'image' ? 'image' : 'text';
    const imageUrl = body?.imageUrl;
    if (!content) {
      return NextResponse.json({ error: '消息不能为空' }, { status: 400 });
    }
    if (msgType === 'text' && content.length > 2000) {
      return NextResponse.json({ error: '消息过长（最多2000字）' }, { status: 400 });
    }

    // 防刷屏：同一用户每分钟最多 12 条
    if (!checkRateLimit(`support:${userId}`, 12, 60_000)) {
      return NextResponse.json({ error: '发送太频繁，请稍后再试' }, { status: 429 });
    }
    if (msgType === 'text' && containsBlockedWords(content)) {
      return NextResponse.json({ error: '消息包含违规内容，请修改后重试' }, { status: 400 });
    }
    if (msgType === 'image' && !isValidImageUrl(imageUrl)) {
      return NextResponse.json({ error: '图片地址无效' }, { status: 400 });
    }

    const ip = getClientIp(request);
    const ua = getUa(request);
    const conversation = await getOrCreateConversation(userId, { ip, ua });
    if (!conversation) {
      return NextResponse.json({ error: '创建会话失败' }, { status: 500 });
    }

    const message = await insertMessage(conversation.id, 'user', content, msgType, imageUrl);
    if (!message) {
      return NextResponse.json({ error: '发送失败' }, { status: 500 });
    }

    const updated = await touchConversation(conversation, message);

    // 实时推送（兜底：WS 断开场景下仍尝试推送在线管理员）
    try {
      notifyChatUpdate({
        type: 'chat:message',
        payload: { conversation: updated || conversation, message },
      });
    } catch {
      // ignore
    }
    void broadcastChatSignal({ audience: 'admin', type: 'message', conversationId: conversation.id, userId });

    // 常见问题自动回复（机器人）
    let autoReply = null;
    try {
      autoReply = await maybeAutoReply(conversation.id, content);
      if (autoReply) {
        const latestConversation = await getOrCreateConversation(userId, { ip, ua });
        if (latestConversation) {
          notifyUserChatUpdate(userId, {
            type: 'chat:message',
            payload: { conversation: latestConversation, message: autoReply },
          });
          void broadcastChatSignal({ audience: `user:${userId}`, type: 'message', conversationId: conversation.id });
          void broadcastChatSignal({ audience: 'admin', type: 'message', conversationId: conversation.id });
        }
      }
    } catch {
      // 自动回复失败不影响用户消息
    }

    const responseMessage =
      message.msg_type === 'image'
        ? { ...message, image_url: await resolvePrivateUrl(message.image_url) }
        : message;

    return NextResponse.json({
      message: responseMessage,
      conversation: updated || conversation,
      autoReply,
    });
  } catch {
    return NextResponse.json({ error: '发送失败' }, { status: 500 });
  }
}