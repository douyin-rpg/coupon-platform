import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminAuth } from '@/lib/auth';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';

/**
 * 管理后台私有图片代理（身份证正反面等）
 * - 仅管理员可访问
 * - 从私有 bucket 读取，返回图片字节，不暴露 Supabase 签名地址
 */
export async function GET(request: NextRequest) {
  try {
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const key = request.nextUrl.searchParams.get('key') || '';
    if (!key || key.includes('..') || key.length > 300) {
      return NextResponse.json({ error: '参数无效' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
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
