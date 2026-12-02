import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth';
import {
  getOrCreateConversation,
  insertMessage,
  touchConversation,
  updateConversationRemark,
} from '@/lib/support';
import { notifyChatUpdate } from '@/ws-handlers/chat';
import { broadcastChatSignal } from '@/lib/realtime-server';

// POST /api/user/support/rating - 会话满意度评价（1-5 星 + 是否解决 + 建议）
export async function POST(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) return NextResponse.json({ error: '未登录' }, { status: 401 });

    const body = await request.json();
    const score = Number(body?.score);
    const resolved = body?.resolved === true;
    const comment = String(body?.comment || '').trim().slice(0, 300);
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return NextResponse.json({ error: '请选择 1-5 星' }, { status: 400 });
    }

    const conversation = await getOrCreateConversation(userId);
    if (!conversation) return NextResponse.json({ error: '会话不存在' }, { status: 404 });

    const content = `[满意度评价] ${score} 星 · ${resolved ? '已解决' : '未解决'}${comment ? ` · ${comment}` : ''}`;
    const message = await insertMessage(conversation.id, 'user', content, 'text');
    if (!message) return NextResponse.json({ error: '评价提交失败' }, { status: 500 });
    await touchConversation(conversation, message);
    await updateConversationRemark(conversation.id, `满意度：${score} 星${resolved ? '（已解决）' : '（未解决）'}`);

    try {
      notifyChatUpdate({
        type: 'chat:message',
        payload: { conversation, message },
      });
    } catch {
      // ignore
    }
    void broadcastChatSignal({ audience: 'admin', type: 'message', conversationId: conversation.id });

    return NextResponse.json({ success: true, message });
  } catch {
    return NextResponse.json({ error: '评价提交失败' }, { status: 500 });
  }
}
