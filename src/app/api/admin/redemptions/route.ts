import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getAdminUser } from '@/lib/auth';
import { adjustBalance } from '@/lib/balance';

type RedemptionAction = 'approve' | 'reject';

interface UserCouponInfo {
  user_coupon_id: string;
  user_id: string;
  payment_amount: number;
  coupon_name: string;
  /** 处理前的券状态，用于失败补偿 */
  original_coupon_status: string;
}

type ProcessOutcome =
  | { ok: true; alreadyProcessed: false; refundAmount: number; couponName: string }
  | { ok: true; alreadyProcessed: true }
  | { ok: false; error: string };

function toAction(value: unknown): RedemptionAction | null {
  return value === 'approve' || value === 'reject' ? value : null;
}

/** 失败补偿：把券状态改回处理前（尽力而为 + 留痕） */
async function restoreCouponStatus(
  client: SupabaseClient,
  userCouponId: string,
  originalStatus: string,
  expectedStatus: string
): Promise<void> {
  const { error } = await client
    .from('user_coupons')
    .update({ status: originalStatus, updated_at: new Date().toISOString() })
    .eq('id', userCouponId)
    .eq('status', expectedStatus);
  if (error) {
    console.error(
      `[redemptions] 补偿失败：回滚券 ${userCouponId} 状态到 ${originalStatus} 失败:`,
      error.message
    );
  }
}

/** 失败补偿：把申请状态改回 pending（尽力而为 + 留痕） */
async function restoreRequestPending(
  client: SupabaseClient,
  requestId: string,
  expectedStatus: string
): Promise<void> {
  const { error } = await client
    .from('redemption_requests')
    .update({ status: 'pending', admin_note: null, processed_at: null })
    .eq('id', requestId)
    .eq('status', expectedStatus);
  if (error) {
    console.error(
      `[redemptions] 补偿失败：回滚申请 ${requestId} 状态到 pending 失败:`,
      error.message
    );
  }
}

/**
 * 处理单条回兑申请（单条与批量审核共用）。
 *
 * 顺序：读取申请 → CAS 改申请状态（WHERE status='pending'）→ 改券状态 → adjustBalance(+refund) → 写流水。
 * 任何一步失败都按逆序补偿，避免出现“状态改了钱没到/钱到了状态没改”的半更新。
 * CAS 更新 0 行说明已被并发处理，直接跳过（不重复返款）。
 */
async function processOne(
  client: SupabaseClient,
  requestId: string,
  action: RedemptionAction,
  adminNote?: string
): Promise<ProcessOutcome> {
  const newStatus = action === 'approve' ? 'approved' : 'rejected';
  const couponNewStatus = action === 'approve' ? 'redeemed' : 'redemption_rejected';

  // 1. 读取申请与关联券信息（状态以 CAS 为准，这里只用于取金额/用户/券 ID）
  const { data: requestData, error: requestError } = await client
    .from('redemption_requests')
    .select('id, status, user_coupon_id, user_coupons(user_id, payment_amount, status, coupons(name))')
    .eq('id', requestId)
    .maybeSingle();

  if (requestError) {
    return { ok: false, error: `查询回兑申请失败: ${requestError.message}` };
  }
  if (!requestData) {
    return { ok: false, error: '回兑申请不存在' };
  }

  const rawUserCoupon = requestData.user_coupons as unknown as
    | { user_id: string; payment_amount: string | number; status: string; coupons?: { name?: string } | null }
    | null;
  const userCouponId = requestData.user_coupon_id as string | null;

  if (!rawUserCoupon || !userCouponId) {
    return { ok: false, error: '回兑申请缺少关联券信息' };
  }

  const paymentAmount = Number(rawUserCoupon.payment_amount);
  if (!Number.isFinite(paymentAmount) || paymentAmount < 0) {
    return { ok: false, error: `回兑金额异常: ${String(rawUserCoupon.payment_amount)}` };
  }

  const refundAmount = action === 'approve'
    ? Math.round(paymentAmount * 1.05 * 100) / 100
    : Math.round(paymentAmount * 100) / 100;
  const couponName = rawUserCoupon.coupons?.name || '优惠券';
  const originalCouponStatus = rawUserCoupon.status;
  const userCouponInfo: UserCouponInfo = {
    user_coupon_id: userCouponId,
    user_id: rawUserCoupon.user_id,
    payment_amount: paymentAmount,
    coupon_name: couponName,
    original_coupon_status: originalCouponStatus,
  };

  // 2. CAS 更新申请状态：只有仍为 pending 的申请能被处理，0 行 = 已被并发处理
  const { data: updatedRequests, error: updateRequestError } = await client
    .from('redemption_requests')
    .update({
      status: newStatus,
      admin_note: adminNote || null,
      processed_at: new Date().toISOString(),
    })
    .eq('id', requestId)
    .eq('status', 'pending')
    .select('id');

  if (updateRequestError) {
    return { ok: false, error: `更新回兑申请失败: ${updateRequestError.message}` };
  }
  if (!updatedRequests || updatedRequests.length === 0) {
    return { ok: true, alreadyProcessed: true };
  }

  // 3. 更新券状态；失败则回滚申请状态
  const { data: updatedCoupons, error: updateCouponError } = await client
    .from('user_coupons')
    .update({ status: couponNewStatus, updated_at: new Date().toISOString() })
    .eq('id', userCouponInfo.user_coupon_id)
    .select('id');

  if (updateCouponError || !updatedCoupons || updatedCoupons.length === 0) {
    console.error(
      `[redemptions] 更新券 ${userCouponInfo.user_coupon_id} 状态失败 request=${requestId}:`,
      updateCouponError?.message || '未匹配到券记录'
    );
    await restoreRequestPending(client, requestId, newStatus);
    return { ok: false, error: `更新券状态失败: ${updateCouponError?.message || '未匹配到券记录'}` };
  }

  // 4. 原子返款（乐观 CAS）；失败则回滚券状态 + 申请状态
  const credit = await adjustBalance(client, userCouponInfo.user_id, refundAmount);
  if (!credit.success) {
    console.error(
      `[redemptions] 返款失败 request=${requestId} user=${userCouponInfo.user_id} amount=${refundAmount}:`,
      credit.message
    );
    await restoreCouponStatus(client, userCouponInfo.user_coupon_id, originalCouponStatus, couponNewStatus);
    await restoreRequestPending(client, requestId, newStatus);
    return { ok: false, error: `更新用户余额失败: ${credit.message}` };
  }

  // 5. 写资金流水；失败则逆序补偿（扣回余额 → 回滚券状态 → 回滚申请状态）
  const txnNo = 'TXN' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  const logType = action === 'approve' ? 'redemption_approved' : 'redemption_rejected';
  const logDesc = action === 'approve'
    ? `回兑 - ${couponName} +${refundAmount.toFixed(2)}`
    : `回兑退回 - ${couponName} +${refundAmount.toFixed(2)}`;

  const { error: logError } = await client.from('transaction_logs').insert({
    user_id: userCouponInfo.user_id,
    type: logType,
    amount: refundAmount,
    balance_after: credit.balance,
    description: logDesc,
    reference_type: 'redemption',
    reference_id: requestId,
    transaction_no: txnNo,
  });

  if (logError) {
    console.error(
      `[redemptions] 写入资金流水失败 request=${requestId} user=${userCouponInfo.user_id}:`,
      logError
    );
    const reverse = await adjustBalance(client, userCouponInfo.user_id, -refundAmount);
    if (!reverse.success) {
      console.error(
        `[redemptions] 补偿失败：扣回返款失败 request=${requestId} user=${userCouponInfo.user_id} amount=${refundAmount}，需人工核对:`,
        reverse.message
      );
    }
    await restoreCouponStatus(client, userCouponInfo.user_coupon_id, originalCouponStatus, couponNewStatus);
    await restoreRequestPending(client, requestId, newStatus);
    return { ok: false, error: '写入资金流水失败' };
  }

  return { ok: true, alreadyProcessed: false, refundAmount, couponName };
}

export async function GET(request: Request) {
  try {
    const payload = await getAdminUser();
    if (!payload?.isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') || '50')));
    const status = searchParams.get('status') || '';
    const idsOnly = searchParams.get('idsOnly') === '1';
    const sortParam = searchParams.get('sort') || 'created_at';
    const sort = ['created_at', 'status'].includes(sortParam) ? sortParam : 'created_at';
    const order = searchParams.get('order') === 'asc' ? 'asc' : 'desc';
    const from = (page - 1) * pageSize;

    const { count: pendingCount } = await client
      .from('redemption_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending');

    if (idsOnly) {
      const { data: pendingRows, error: idsError } = await client
        .from('redemption_requests')
        .select('id')
        .eq('status', 'pending');
      if (idsError) throw new Error(`查询回兑申请失败: ${idsError.message}`);
      return NextResponse.json({ ids: (pendingRows || []).map((r: { id: string }) => r.id), pendingCount: pendingCount || 0 });
    }

    let query = client
      .from('redemption_requests')
      .select('*, user_coupons(payment_amount, coupons(name, price)), users(username, real_name)', { count: 'exact' })
      .order(sort, { ascending: order === 'asc' })
      .range(from, from + pageSize - 1);
    if (status && status !== 'all') query = query.eq('status', status);
    const { data: requests, error, count } = await query;

    if (error) throw new Error(`查询回兑申请失败: ${error.message}`);

    return NextResponse.json({ requests: requests || [], total: count || 0, page, pageSize, sort, order, pendingCount: pendingCount || 0 });
  } catch (err) {
    console.error('[redemptions] GET 查询失败:', err);
    return NextResponse.json({ error: '查询回兑申请失败' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const payload = await getAdminUser();
    if (!payload?.isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id : '';
    const action = toAction(body?.action);
    const adminNote = typeof body?.adminNote === 'string' ? body.adminNote : undefined;

    if (!id || !action) {
      return NextResponse.json({ error: '缺少必要参数或无效的操作' }, { status: 400 });
    }

    const outcome = await processOne(getSupabaseClient(), id, action, adminNote);

    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: 500 });
    }
    if (outcome.alreadyProcessed) {
      return NextResponse.json({ error: '该申请已处理' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      refundAmount: outcome.refundAmount.toFixed(2),
      message: action === 'approve' ? '已通过，返还金额含5%奖励' : '已拒绝，返还支付金额',
    });
  } catch (err) {
    console.error('[redemptions] PUT 处理失败:', err);
    return NextResponse.json({ error: '处理回兑申请失败' }, { status: 500 });
  }
}

// POST: 批量处理所有待审核回兑申请；逐条独立处理，失败的记录 errors 并保留可重试
export async function POST(request: Request) {
  try {
    const payload = await getAdminUser();
    if (!payload?.isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const action = toAction(body?.action);
    if (!action) {
      return NextResponse.json({ error: '无效的操作，必须为 approve 或 reject' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data: pendingRequests, error: fetchError } = await client
      .from('redemption_requests')
      .select('id')
      .eq('status', 'pending');

    if (fetchError) throw new Error(`查询待审核回兑失败: ${fetchError.message}`);

    if (!pendingRequests || pendingRequests.length === 0) {
      return NextResponse.json({ success: true, processed: 0, message: '没有待处理的回兑申请' });
    }

    let processed = 0;
    let skipped = 0;
    const errors: string[] = [];

    // 每条独立处理：processOne 内部保证 CAS + 失败补偿，不会出现半更新
    for (const item of pendingRequests as Array<{ id: string }>) {
      const outcome = await processOne(client, item.id, action);
      if (!outcome.ok) {
        errors.push(`申请 ${item.id} 处理失败: ${outcome.error}`);
        continue;
      }
      if (outcome.alreadyProcessed) {
        skipped++;
        continue;
      }
      processed++;
    }

    return NextResponse.json({
      success: true,
      processed,
      skipped,
      total: pendingRequests.length,
      errors: errors.length > 0 ? errors : undefined,
      message: `已${action === 'approve' ? '通过' : '拒绝'} ${processed}/${pendingRequests.length} 条回兑申请${skipped > 0 ? `，${skipped} 条已被处理跳过` : ''}${errors.length > 0 ? `，${errors.length} 条失败（可重试）` : ''}`,
    });
  } catch (err) {
    console.error('[redemptions] POST 批量处理失败:', err);
    return NextResponse.json({ error: '批量处理失败' }, { status: 500 });
  }
}
