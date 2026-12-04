import { NextResponse } from 'next/server';
import { readFileSync } from 'fs';
import { join } from 'path';

export const dynamic = 'force-dynamic';

/**
 * 返回当前服务器构建版本号。
 * 前端用它在发版后自动检测版本变化，强制刷新旧页面，避免缓存旧 JS 导致白屏。
 */
export async function GET() {
  let buildId = process.env.NEXT_BUILD_ID || '';
  try {
    buildId = readFileSync(join(process.cwd(), '.next', 'BUILD_ID'), 'utf8').trim();
  } catch {
    // 读取失败时回退为环境变量或空
  }
  return NextResponse.json(
    { buildId },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
  );
}
