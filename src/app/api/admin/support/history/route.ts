import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminAuth } from '@/lib/auth';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';

/**
 * GET /api/admin/support/history?keyword=xxx&limit=50
 * 客服工作台「消息记录」：跨会话搜索聊天内容（含用户/客服消息），返回可点击跳转的会话
 */
export async function GET(request: NextRequest) {
  try {
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) return NextResponse.json({ error: '未授权' }, { status: 401 });

    const keyword = (request.nextUrl.searchParams.get('keyword') || '').trim();
    const limit = Math.min(Number(request.nextUrl.searchParams.get('limit') || 50), 100);
    const sender = request.nextUrl.searchParams.get('sender') || 'all';
    const range = request.nextUrl.searchParams.get('range') || 'all';

    const supabase = getSupabaseAdminClient();
    let query = supabase
      .from('chat_messages')
      .select(
        'id, conversation_id, sender, content, created_at, chat_conversations(user_id, users(username, real_name))',
      )
      .order('created_at', { ascending: false })
      .limit(limit);

    if (keyword) query = query.ilike('content', `%${keyword}%`);
    if (sender === 'user' || sender === 'admin') query = query.eq('sender', sender);

    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (range === 'today') {
      query = query.gte('created_at', startOfToday.toISOString());
    } else if (range === '7d') {
      query = query.gte('created_at', new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString());
    } else if (range === '30d') {
      query = query.gte('created_at', new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString());
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: '查询失败' }, { status: 500 });

    type Row = {
      id: string;
      conversation_id: string;
      sender: string;
      content: string;
      created_at: string;
      chat_conversations?: {
        user_id?: string;
        users?: { username?: string; real_name?: string } | null;
      } | null;
    };

    const messages = ((data || []) as Row[]).map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      sender: row.sender,
      content: row.content.slice(0, 200),
      createdAt: row.created_at,
      userName:
        row.chat_conversations?.users?.real_name ||
        row.chat_conversations?.users?.username ||
        '访客',
    }));

    return NextResponse.json({ messages });
  } catch {
    return NextResponse.json({ error: '查询失败' }, { status: 500 });
  }
}
