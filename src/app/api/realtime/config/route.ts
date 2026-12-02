import { NextResponse } from 'next/server';

/**
 * 前端获取 Supabase Realtime 连接配置（anon key 本身是公开的，可安全下发）
 * 未配置 Supabase 时返回 enabled:false，前端自动退回轮询。
 */
export async function GET() {
  const url = process.env.COZE_SUPABASE_URL || '';
  const anonKey = process.env.COZE_SUPABASE_ANON_KEY || '';
  if (!url || !anonKey) {
    return NextResponse.json({ enabled: false });
  }
  return NextResponse.json({ enabled: true, url, anonKey });
}
