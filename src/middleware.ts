import { NextRequest, NextResponse } from 'next/server';

/**
 * 隐藏后台入口：
 * - 管理后台只能通过 /admin777889（可用 ADMIN_PANEL_SLUG 覆盖）进入
 * - 客服工作台只能通过 /kefu777889（可用 KEFU_PANEL_SLUG 覆盖）进入
 * - 直接访问 /admin、/kefu 会返回 404（除非本次浏览器会话已从隐藏入口进入过）
 * - 进入隐藏入口后写入 httpOnly cookie，后续站内跳转（/admin/xxx）正常，刷新/新标签同会话有效
 */

const DEFAULT_ADMIN_SLUG = 'admin777889';
const DEFAULT_KEFU_SLUG = 'kefu777889';
const ENTRY_COOKIE_MAX_AGE = 60 * 60 * 12; // 12 小时

function notFoundResponse() {
  return new NextResponse('404 Not Found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function isUnderPath(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const adminSlug = (process.env.ADMIN_PANEL_SLUG || DEFAULT_ADMIN_SLUG).replace(/^\/+|\/+$/g, '');
  const kefuSlug = (process.env.KEFU_PANEL_SLUG || DEFAULT_KEFU_SLUG).replace(/^\/+|\/+$/g, '');

  const adminEntry = `/${adminSlug}`;
  const kefuEntry = `/${kefuSlug}`;

  const hasEntry = request.cookies.get('panel_entry')?.value === '1';

  const rewriteWithEntryCookie = (targetBase: string) => {
    const suffix = pathname.slice(targetBase === '/admin' ? adminEntry.length : kefuEntry.length);
    const url = request.nextUrl.clone();
    url.pathname = `${targetBase}${suffix}`;
    const response = NextResponse.rewrite(url);
    response.headers.set('x-robots-tag', 'noindex, nofollow');
    const cookieOptions = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: request.nextUrl.protocol === 'https:',
      path: '/',
      maxAge: ENTRY_COOKIE_MAX_AGE,
    };
    // 从任一隐藏入口进入，同时放行后台与客服（后台本身仍需密码登录）
    response.cookies.set('panel_entry', '1', cookieOptions);
    return response;
  };

  // 隐藏入口 → 内部真实路由
  if (isUnderPath(pathname, adminEntry)) return rewriteWithEntryCookie('/admin');
  if (isUnderPath(pathname, kefuEntry)) return rewriteWithEntryCookie('/kefu');

  // 直接访问真实路由：没有入口 cookie 一律 404
  if (isUnderPath(pathname, '/admin') && !hasEntry) return notFoundResponse();
  if (isUnderPath(pathname, '/kefu') && !hasEntry) return notFoundResponse();

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|api|images|data|favicon.ico|robots.txt|.*\\..*).*)'],
};
