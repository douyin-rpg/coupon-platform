import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth';
import { getUnreadTotal } from '@/lib/support';

// GET /api/user/support/unread - 用户客服未读数（底部导航红点 / 浏览器通知）
export async function GET(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) return NextResponse.json({ error: '未登录' }, { status: 401 });
    const unread = await getUnreadTotal(userId);
    return NextResponse.json({ unread });
  } catch {
    return NextResponse.json({ unread: 0 });
  }
}
