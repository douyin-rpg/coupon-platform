import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

/**
 * Token 受众：用户 Token 与管理员 Token 分离签发/校验，禁止跨类型混用。
 * - 用户 Token 使用 JWT_SECRET，aud = 'user'，有效期 7 天
 * - 管理员 Token 使用 ADMIN_JWT_SECRET（未配置时回退 JWT_SECRET），aud = 'admin'，有效期 8 小时
 */
export type TokenAudience = 'user' | 'admin';

export interface JWTPayload {
  userId: string;
  username: string;
  isAdmin?: boolean;
  /** 由 verifyToken 返回，标识 Token 受众 */
  aud?: TokenAudience;
}

const ISSUER = 'coupon-platform';
const MIN_SECRET_LENGTH = 32;
const USER_TOKEN_TTL = '7d';
const ADMIN_TOKEN_TTL = '8h';

// 仅供开发/测试环境使用的兜底密钥。生产环境（NODE_ENV==='production'）缺失或不达标时直接抛错，
// 绝不使用本常量签发/校验 Token。
const DEV_FALLBACK_SECRET = 'coupon-platform-dev-only-secret-key-do-not-use-in-production';

let devWarningIssued = false;

function encodeSecret(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

function warnDevFallbackOnce(): void {
  if (devWarningIssued) return;
  devWarningIssued = true;
  console.warn(
    '[jwt] 当前为非生产环境且 JWT_SECRET/ADMIN_JWT_SECRET 未配置或长度不足 32 位，已使用内置开发密钥；' +
      '生产环境（NODE_ENV=production）会直接抛错，禁止依赖兜底密钥。'
  );
}

/**
 * 获取指定受众的签名密钥。
 * 生产环境 fail-fast：JWT_SECRET 缺失/长度 <32 直接抛错；
 * 管理员密钥优先 ADMIN_JWT_SECRET，未配置时回退 JWT_SECRET。
 */
function getSecret(audience: TokenAudience): Uint8Array {
  const isProduction = process.env.NODE_ENV === 'production';
  const userSecret = process.env.JWT_SECRET?.trim();
  const adminSecret = process.env.ADMIN_JWT_SECRET?.trim();
  const userSecretValid = Boolean(userSecret && userSecret.length >= MIN_SECRET_LENGTH);
  const adminSecretValid = Boolean(adminSecret && adminSecret.length >= MIN_SECRET_LENGTH);

  if (isProduction) {
    if (!userSecretValid) {
      throw new Error(
        '[jwt] 生产环境必须配置长度不少于 32 位的 JWT_SECRET，已拒绝签发/校验 Token'
      );
    }
    if (audience === 'admin') {
      if (adminSecret && !adminSecretValid) {
        throw new Error('[jwt] 生产环境 ADMIN_JWT_SECRET 长度不足 32 位，已拒绝签发/校验管理员 Token');
      }
      return encodeSecret(adminSecretValid ? (adminSecret as string) : (userSecret as string));
    }
    return encodeSecret(userSecret as string);
  }

  // 开发/测试环境：优先使用真实配置；仅在确实缺失时使用开发兜底密钥并告警
  if (audience === 'admin') {
    if (adminSecretValid) return encodeSecret(adminSecret as string);
    if (userSecretValid) return encodeSecret(userSecret as string);
    warnDevFallbackOnce();
    return encodeSecret(DEV_FALLBACK_SECRET);
  }
  if (userSecretValid) return encodeSecret(userSecret as string);
  warnDevFallbackOnce();
  return encodeSecret(DEV_FALLBACK_SECRET);
}

/**
 * 签发 Token。
 * - 未显式传 audience 时：isAdmin === true 按管理员签发，否则按用户签发（兼容既有调用方）。
 */
export async function signToken(payload: JWTPayload, audience?: TokenAudience): Promise<string> {
  const aud: TokenAudience = audience ?? (payload.isAdmin === true ? 'admin' : 'user');
  const secret = getSecret(aud);

  const claims: Record<string, unknown> = {
    userId: payload.userId,
    username: payload.username,
  };
  if (payload.isAdmin === true) claims.isAdmin = true;

  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(ISSUER)
    .setAudience(aud)
    .setIssuedAt()
    .setJti(randomUUID())
    .setExpirationTime(aud === 'admin' ? ADMIN_TOKEN_TTL : USER_TOKEN_TTL)
    .sign(secret);
}

/**
 * 校验 Token。
 * - 传 audience 时只接受该受众（auth.ts 内部一律显式传，防止用户/管理员 Token 混用）；
 * - 不传时依次尝试 user/admin（仅用于兼容未迁移的调用方，如 WS 握手）。
 */
export async function verifyToken(
  token: string,
  audience?: TokenAudience
): Promise<JWTPayload | null> {
  if (!token) return null;

  const audiences: TokenAudience[] = audience ? [audience] : ['user', 'admin'];
  for (const aud of audiences) {
    // 注意：配置缺失时 getSecret 会抛错，不能吞掉，否则生产环境会静默降级为“未登录”
    const secret = getSecret(aud);
    try {
      const { payload } = await jwtVerify(token, secret, {
        issuer: ISSUER,
        audience: aud,
      });
      const raw = payload as unknown as {
        userId?: unknown;
        username?: unknown;
        isAdmin?: unknown;
      };
      if (typeof raw.userId !== 'string' || raw.userId.length === 0) continue;
      return {
        userId: raw.userId,
        username: typeof raw.username === 'string' ? raw.username : '',
        ...(raw.isAdmin === true ? { isAdmin: true } : {}),
        aud,
      };
    } catch {
      // 该受众校验失败，继续尝试下一个受众（或最终返回 null）
    }
  }

  return null;
}
