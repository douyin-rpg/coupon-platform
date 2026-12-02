import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { verifyToken, signToken, type JWTPayload, type TokenAudience } from './jwt';

export type { JWTPayload, TokenAudience };
export { signToken, verifyToken };

/** 读取当前用户（auth_token，aud=user） */
export async function getCurrentUser(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('auth_token')?.value;
  if (!token) return null;
  const payload = await verifyToken(token, 'user');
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
  return payload?.userId || null;
}

/** 校验管理员登录态：必须为 aud=admin 且 isAdmin === true */
export async function verifyAdminAuth(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get('admin_token')?.value;
  if (!token) return false;
  const payload = await verifyToken(token, 'admin');
  return payload?.isAdmin === true;
}
