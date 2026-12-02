import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 余额原子调整（乐观 CAS）。
 *
 * 实现方式：读取当前余额 → 以「读到的余额原值」作为 UPDATE 条件（`.eq('balance', oldValue)`）
 * → 通过 `.select('id')` 判断是否真的更新到行：
 *   - 命中 1 行：本次调整成功，返回新余额；
 *   - 命中 0 行：余额已被并发请求修改，重新读取并重试（最多 5 次）；
 *   - 重试耗尽：返回 conflict，由调用方决定如何提示/补偿。
 *
 * 严禁使用「读出余额 → 写回绝对值」的覆盖式写法，避免并发下丢更新。
 */
export type AdjustBalanceFailure =
  | 'invalid_delta'
  | 'user_not_found'
  | 'insufficient_balance'
  | 'conflict'
  | 'db_error';

export type AdjustBalanceResult =
  | { success: true; balance: number; newBalance: string }
  | { success: false; failure: AdjustBalanceFailure; message: string };

const MAX_CAS_RETRIES = 5;

/** 金额统一以「分」为单位做整数运算，避免浮点误差 */
function toCents(value: number): number {
  return Math.round(value * 100);
}

export async function adjustBalance(
  client: SupabaseClient,
  userId: string,
  delta: number,
  options: { maxRetries?: number } = {}
): Promise<AdjustBalanceResult> {
  if (!userId) {
    return { success: false, failure: 'user_not_found', message: '缺少用户 ID' };
  }
  if (typeof delta !== 'number' || !Number.isFinite(delta)) {
    return { success: false, failure: 'invalid_delta', message: '调整金额非法' };
  }

  const deltaCents = toCents(delta);
  const maxRetries = options.maxRetries ?? MAX_CAS_RETRIES;

  // delta 为 0：仅读取当前余额返回
  const readBalance = async (): Promise<
    { ok: true; raw: string; cents: number } | { ok: false; result: AdjustBalanceResult }
  > => {
    const { data: user, error } = await client
      .from('users')
      .select('id, balance')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        result: { success: false, failure: 'db_error', message: `查询用户余额失败: ${error.message}` },
      };
    }
    if (!user) {
      return { ok: false, result: { success: false, failure: 'user_not_found', message: '用户不存在' } };
    }

    const raw = String(user.balance ?? '0');
    const cents = toCents(Number.parseFloat(raw));
    if (!Number.isFinite(cents)) {
      return {
        ok: false,
        result: { success: false, failure: 'db_error', message: `用户余额数据异常: ${raw}` },
      };
    }
    return { ok: true, raw, cents };
  };

  if (deltaCents === 0) {
    const current = await readBalance();
    if (!current.ok) return current.result;
    return {
      success: true,
      balance: current.cents / 100,
      newBalance: (current.cents / 100).toFixed(2),
    };
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const current = await readBalance();
    if (!current.ok) return current.result;

    const nextCents = current.cents + deltaCents;
    if (nextCents < 0) {
      return { success: false, failure: 'insufficient_balance', message: '余额不足' };
    }

    // 以「读到的余额原值」作为 CAS 条件，保证不会覆盖并发写入
    const { data: updatedRows, error: updateError } = await client
      .from('users')
      .update({
        balance: (nextCents / 100).toFixed(2),
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .eq('balance', current.raw)
      .select('id');

    if (updateError) {
      return {
        success: false,
        failure: 'db_error',
        message: `更新用户余额失败: ${updateError.message}`,
      };
    }

    if (updatedRows && updatedRows.length > 0) {
      return {
        success: true,
        balance: nextCents / 100,
        newBalance: (nextCents / 100).toFixed(2),
      };
    }

    // 0 行：余额在本轮读取后被其它请求修改，重试
  }

  return {
    success: false,
    failure: 'conflict',
    message: `余额变动冲突（并发写入），已重试 ${maxRetries} 次`,
  };
}
