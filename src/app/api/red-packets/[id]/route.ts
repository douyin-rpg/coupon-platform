import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { verifyAuth } from '@/lib/auth';
import { adjustBalance } from '@/lib/balance';

// 用户领取红包：CAS 领取 → 原子入账 → 写流水；任一步失败按逆序补偿
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { id } = await params;
    const supabase = getSupabaseClient();

    // 查询红包记录（必须是当前用户、待领取状态），用于取金额/备注
    const { data: packet, error: packetError } = await supabase
      .from('red_packets')
      .select('id, amount, note, status')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (packetError) {
      console.error('[red-packets] 查询红包失败:', packetError);
      return NextResponse.json({ error: '领取失败' }, { status: 500 });
    }
    if (!packet || packet.status !== 'pending') {
      return NextResponse.json({ error: '红包不存在或已领取' }, { status: 404 });
    }

    const numAmount = Number(packet.amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      console.error(`[red-packets] 红包金额异常 id=${id} amount=${String(packet.amount)}`);
      return NextResponse.json({ error: '红包数据异常' }, { status: 500 });
    }

    // 1. CAS 领取：仅当仍为 pending 且属于当前用户时才能改为 claimed；
    //    0 行 = 已被并发请求领取，直接返回“已领取”，绝不重复入账
    const { data: claimedRows, error: claimError } = await supabase
      .from('red_packets')
      .update({ status: 'claimed', claimed_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'pending')
      .select('id');

    if (claimError) {
      console.error('[red-packets] 更新红包状态失败:', claimError);
      return NextResponse.json({ error: '领取失败' }, { status: 500 });
    }
    if (!claimedRows || claimedRows.length === 0) {
      return NextResponse.json({ error: '红包不存在或已领取' }, { status: 400 });
    }

    // 2. 原子入账（乐观 CAS）；失败则把红包状态改回 pending
    const credit = await adjustBalance(supabase, userId, numAmount);
    if (!credit.success) {
      console.error(
        `[red-packets] 入账失败 id=${id} userId=${userId} amount=${numAmount}:`,
        credit.message
      );
      await restorePacketPending(supabase, id, userId);
      return NextResponse.json({ error: '领取失败' }, { status: 500 });
    }

    // 3. 记录交易流水；失败则逆序补偿：扣回余额 + 红包状态改回 pending
    const transactionNo = `RP${Date.now()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const { error: txnError } = await supabase.from('transaction_logs').insert({
      user_id: userId,
      transaction_no: transactionNo,
      type: 'red_packet',
      amount: numAmount,
      balance_after: credit.balance,
      description: packet.note ? `红包领取(${packet.note})` : '红包领取',
      reference_type: 'red_packet',
      reference_id: id,
    });

    if (txnError) {
      console.error('[red-packets] 写入交易流水失败:', txnError);
      const reverse = await adjustBalance(supabase, userId, -numAmount);
      if (!reverse.success) {
        console.error(
          `[red-packets] 补偿失败：扣回红包金额失败 id=${id} userId=${userId} amount=${numAmount}，需人工核对:`,
          reverse.message
        );
      }
      await restorePacketPending(supabase, id, userId);
      return NextResponse.json({ error: '领取失败，请重试' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `领取成功，余额已增加 ¥${numAmount.toFixed(2)}`,
      newBalance: credit.balance.toFixed(2),
    });
  } catch (error) {
    console.error('Claim red packet error:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/** 失败补偿：把红包状态改回 pending（尽力而为 + 留痕） */
async function restorePacketPending(
  supabase: ReturnType<typeof getSupabaseClient>,
  id: string,
  userId: string
): Promise<void> {
  const { error } = await supabase
    .from('red_packets')
    .update({ status: 'pending', claimed_at: null })
    .eq('id', id)
    .eq('user_id', userId)
    .eq('status', 'claimed');
  if (error) {
    console.error(`[red-packets] 补偿失败：回滚红包 ${id} 状态到 pending 失败:`, error.message);
  }
}
