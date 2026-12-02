import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth';
import { getOrCreateConversation, markConversationRead } from '@/lib/support';
import { notifyChatUpdate } from '@/ws-handlers/chat';
import { broadcastChatSignal } from '@/lib/realtime-server';

// POST /api/user/support/read - 用户标记会话已读（轮询模式兜底）
export async function POST(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) return NextResponse.json({ error: '未登录' }, { status: 401 });
    const conversation = await getOrCreateConversation(userId);
    if (!conversation) return NextResponse.json({ error: '会话不存在' }, { status: 404 });
    await markConversationRead(conversation.id, 'user');
    try {
      notifyChatUpdate({
        type: 'chat:read',
        payload: { conversationId: conversation.id, role: 'user' },
      });
    } catch {
      // ignore
    }
    void broadcastChatSignal({ audience: 'admin', type: 'read', conversationId: conversation.id, userId });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '操作失败' }, { status: 500 });
  }
}
