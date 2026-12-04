import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminAuth, verifyAuth } from '@/lib/auth';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';

/**
 * 聊天图片代理：
 * - 数据库只保存私有 bucket key，不暴露 key、不依赖 1 小时签名 URL
 * - 管理员可直接查看；普通用户只能查看自己会话里的图片
 */
export async function GET(request: NextRequest) {
  try {
    const key = request.nextUrl.searchParams.get('key') || '';
    if (!key || !key.startsWith('chat/') || key.includes('..') || key.length > 300) {
      return NextResponse.json({ error: '参数无效' }, { status: 400 });
    }

    const isAdmin = await verifyAdminAuth(request);
    const userId = await verifyAuth(request);
    if (!isAdmin && !userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const admin = getSupabaseAdminClient();

    if (!isAdmin && userId) {
      // 校验这张图片确实属于当前用户的会话
      const { data: messages } = await admin
        .from('chat_messages')
        .select('conversation_id')
        .eq('image_url', key);
      const conversationIds = [...new Set((messages || []).map((m) => m.conversation_id).filter(Boolean))];
      if (!conversationIds.length) {
        return NextResponse.json({ error: '图片不存在' }, { status: 404 });
      }
      const { data: owned } = await admin
        .from('chat_conversations')
        .select('id')
        .in('id', conversationIds)
        .eq('user_id', userId)
        .limit(1);
      if (!owned || owned.length === 0) {
        return NextResponse.json({ error: '无权查看' }, { status: 403 });
      }
    }

    const { data, error } = await admin.storage.from('uploads-private').download(key);
    if (error || !data) {
      return NextResponse.json({ error: '图片不存在' }, { status: 404 });
    }

    const buffer = Buffer.from(await data.arrayBuffer());
    const ext = key.split('.').pop()?.toLowerCase() || '';
    const contentType =
      ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg';

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ error: '图片加载失败' }, { status: 500 });
  }
}
