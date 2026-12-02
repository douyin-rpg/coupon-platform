import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { signToken } from '@/lib/auth';

/**
 * 管理员登录限流（内存实现，单实例有效）。
 *
 * 局限说明：Next.js 若以多实例 / Serverless 方式部署，每个实例各自计数，
 * 限流与锁定只能在本实例内生效。生产环境如需严格的跨实例限流，应替换为
 * Redis / 数据库实现（如滑动窗口或 TTL 计数），本实现仅作为最低限度的防爆破兜底。
 */
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 分钟统计窗口
const LOCKOUT_MS = 15 * 60 * 1000; // 锁定时长 15 分钟

interface FailureRecord {
  count: number;
  windowStart: number;
  lockedUntil: number;
}

const loginFailures = new Map<string, FailureRecord>();

function getClientIP(request: Request): string {
  // 注意：优先取反向代理注入的 XFF 第一个值；若应用直接暴露公网，XFF 可被客户端伪造，
  // 生产环境必须由可信反向代理覆盖/清洗该头（详见审计 P1-4）。
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first;
  }
  const realIP = request.headers.get('x-real-ip');
  if (realIP) return realIP.trim();
  return 'unknown';
}

function getLockRemainingMs(record: FailureRecord | undefined): number {
  if (!record) return 0;
  return Math.max(0, record.lockedUntil - Date.now());
}

function recordFailure(ip: string): FailureRecord {
  const now = Date.now();
  const existing = loginFailures.get(ip);
  let record: FailureRecord;

  if (!existing || now - existing.windowStart > FAILURE_WINDOW_MS) {
    // 新窗口
    record = { count: 1, windowStart: now, lockedUntil: 0 };
  } else {
    record = { ...existing, count: existing.count + 1 };
    if (record.count >= MAX_FAILURES) {
      record.lockedUntil = now + LOCKOUT_MS;
    }
  }

  loginFailures.set(ip, record);

  // 顺带清理过期记录，避免 Map 无限增长
  for (const [key, value] of loginFailures) {
    if (value.lockedUntil > 0 && value.lockedUntil < now) {
      loginFailures.delete(key);
    } else if (value.lockedUntil === 0 && now - value.windowStart > FAILURE_WINDOW_MS) {
      loginFailures.delete(key);
    }
  }

  return record;
}

/** 恒定时间比较，避免时序侧信道 */
function safeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest();
  const hashB = createHash('sha256').update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

interface AdminCredential {
  type: 'hash' | 'plain';
  value: string;
}

/**
 * 读取管理员口令配置：
 * - ADMIN_PASSWORD_HASH（bcrypt 散列）优先；
 * - 否则明文 ADMIN_PASSWORD；
 * - 生产环境两者都缺失时直接报错（拒绝登录），开发环境回退 admin123 并告警。
 */
function resolveAdminCredential(): AdminCredential {
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const plain = process.env.ADMIN_PASSWORD;
  const isProduction = process.env.NODE_ENV === 'production';

  if (hash) return { type: 'hash', value: hash };
  if (plain) return { type: 'plain', value: plain };

  if (isProduction) {
    throw new Error(
      '[admin/login] 生产环境必须配置 ADMIN_PASSWORD_HASH（推荐）或 ADMIN_PASSWORD，已拒绝登录'
    );
  }

  console.warn(
    '[admin/login] 开发环境未配置 ADMIN_PASSWORD_HASH/ADMIN_PASSWORD，使用默认开发口令 admin123；生产环境会直接拒绝登录。'
  );
  return { type: 'plain', value: 'admin123' };
}

export async function POST(request: Request) {
  try {
    const clientIP = getClientIP(request);

    // 1. 先检查锁定状态（锁定期间即使口令正确也拒绝，避免爆破窗口内试探）
    const existing = loginFailures.get(clientIP);
    const remainingMs = getLockRemainingMs(existing);
    if (remainingMs > 0) {
      const remainingMinutes = Math.ceil(remainingMs / 60000);
      return NextResponse.json(
        { error: `登录失败次数过多，请 ${remainingMinutes} 分钟后再试` },
        { status: 429 }
      );
    }

    // 2. 读取配置（生产缺失时抛错 → 500，不回退默认口令）
    let credential: AdminCredential;
    try {
      credential = resolveAdminCredential();
    } catch (configError) {
      console.error(
        '[admin/login] 管理员口令未配置:',
        configError instanceof Error ? configError.message : configError
      );
      return NextResponse.json(
        {
          error:
            '服务端未配置管理员登录口令（ADMIN_PASSWORD_HASH 或 ADMIN_PASSWORD），已拒绝登录，请联系运维',
        },
        { status: 500 }
      );
    }

    const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!password) {
      return NextResponse.json({ error: '请输入管理密码' }, { status: 400 });
    }

    let passwordMatch = false;
    if (credential.type === 'hash') {
      try {
        passwordMatch = await bcrypt.compare(password, credential.value);
      } catch (err) {
        console.error('[admin/login] 校验 ADMIN_PASSWORD_HASH 失败（hash 格式可能非法）:', err);
        return NextResponse.json({ error: '管理员登录配置异常，请联系运维' }, { status: 500 });
      }
    } else {
      passwordMatch = safeEqual(password, credential.value);
    }

    if (!passwordMatch) {
      const record = recordFailure(clientIP);
      const locked = getLockRemainingMs(record) > 0;
      return NextResponse.json(
        {
          error: locked
            ? '登录失败次数过多，账号已锁定 15 分钟'
            : `管理密码错误，还可尝试 ${Math.max(0, MAX_FAILURES - record.count)} 次`,
        },
        { status: locked ? 429 : 401 }
      );
    }

    // 登录成功，清除失败记录
    loginFailures.delete(clientIP);

    const token = await signToken(
      {
        userId: 'admin',
        username: 'admin',
        isAdmin: true,
      },
      'admin'
    );

    const response = NextResponse.json({ success: true });

    response.cookies.set('admin_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 8, // 管理员 Token 有效期 8 小时
      path: '/',
    });

    return response;
  } catch (err) {
    console.error('[admin/login] 登录异常:', err);
    return NextResponse.json({ error: '登录失败，请稍后重试' }, { status: 500 });
  }
}
