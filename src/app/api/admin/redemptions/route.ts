import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getAdminUser } from '@/lib/auth';
import { processRedemptionOne, parseRedemptionAction } from '@/lib/redemption-approve';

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
    const action = parseRedemptionAction(body?.action);
    const adminNote = typeof body?.adminNote === 'string' ? body.adminNote : undefined;

    if (!id || !action) {
      return NextResponse.json({ error: '缺少必要参数或无效的操作' }, { status: 400 });
    }

    const outcome = await processRedemptionOne(getSupabaseClient(), id, action, adminNote);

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
    const action = parseRedemptionAction(body?.action);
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
      const outcome = await processRedemptionOne(client, item.id, action);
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
