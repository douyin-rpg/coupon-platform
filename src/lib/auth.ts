import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { verifyToken, signToken, type JWTPayload, type TokenAudience } from './jwt';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';

// 用户冻结状态缓存：冻结登录后最多 15 秒内让现有登录态失效
const frozenCache = new Map<string, { at: number; frozen: boolean }>();
const FROZEN_CACHE_TTL = 15_000;

/** 后台冻结/解冻用户后主动清缓存，立即生效 */
export function invalidateUserAuthCache(userId: string) {
  frozenCache.delete(userId);
}

async function isUserLoginFrozen(userId: string): Promise<boolean> {
  const now = Date.now();
  const hit = frozenCache.get(userId);
  if (hit && now - hit.at < FROZEN_CACHE_TTL) return hit.frozen;
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('users')
      .select('login_frozen')
      .eq('id', userId)
      .maybeSingle();
    // 数据库异常时放行，避免误伤正常用户；明确查到已删除用户则按冻结处理
    if (error) return false;
    const frozen = data ? !!data.login_frozen : true;
    frozenCache.set(userId, { at: now, frozen });
    return frozen;
  } catch {
    return false;
  }
}

export type { JWTPayload, TokenAudience };
export { signToken, verifyToken };

/** 读取当前用户（auth_token，aud=user） */
export async function getCurrentUser(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('auth_token')?.value;
  if (!token) return null;
  const payload = await verifyToken(token, 'user');
  if (!payload?.userId) return null;
  if (await isUserLoginFrozen(payload.userId)) return null;
  return payload;
}

/** 读取当前管理员（admin_token，aud=admin） */
export async function getAdminUser(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_token')?.value;
  if (!token) return null;
  const payload = await verifyToken(token, 'admin');
  return payload;
}

/** 校验用户登录态，返回 userId */
export async function verifyAuth(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get('auth_token')?.value;
  if (!token) return null;
  const payload = await verifyToken(token, 'user');
  if (!payload?.userId) return null;
  if (await isUserLoginFrozen(payload.userId)) return null;
  return payload.userId;
}

/** 校验管理员登录态：必须为 aud=admin 且 isAdmin === true */
export async function verifyAdminAuth(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get('admin_token')?.value;
  if (!token) return false;
  const payload = await verifyToken(token, 'admin');
  return payload?.isAdmin === true;
}
