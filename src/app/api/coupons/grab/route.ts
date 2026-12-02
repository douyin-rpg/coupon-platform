import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUser } from '@/lib/auth';
import bcrypt from 'bcryptjs';
import { getBeijingMinutes } from '@/lib/utils';

/** 单次抢券数量上限（防止恶意批量） */
const MAX_QUANTITY = 20;

/** 判断某个场次在给定分钟数下是否开放（左闭右开，与前端一致） */
function isSessionActive(
  session: { start_time: string; end_time: string; is_active: boolean } | null | undefined,
  minutes: number
): boolean {
  if (!session || !session.is_active) return false;
  const [sh, sm] = session.start_time.split(':').map(Number);
  const [eh, em] = session.end_time.split(':').map(Number);
  return minutes >= sh * 60 + sm && minutes < eh * 60 + em;
}

export async function POST(request: Request) {
  try {
    const payload = await getCurrentUser();
    if (!payload) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { couponId, paymentPassword, quantity: rawQuantity } = await request.json();
    const quantity = Math.max(1, Math.min(MAX_QUANTITY, Number.isFinite(Number(rawQuantity)) ? Math.floor(Number(rawQuantity)) : 1));

    if (!couponId || !paymentPassword) {
      return NextResponse.json({ error: '请选择优惠券并输入支付密码' }, { status: 400 });
    }
    if (typeof paymentPassword !== 'string' || paymentPassword.length < 6) {
      return NextResponse.json({ error: '支付密码格式不正确' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 1. 用户校验
    const { data: user, error: userError } = await client
      .from('users')
      .select('verify_status, payment_password_hash, balance, funds_frozen, login_frozen')
      .eq('id', payload.userId)
      .maybeSingle();

    if (userError) throw new Error(`查询用户失败: ${userError.message}`);
    if (!user) return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    if (user.login_frozen) return NextResponse.json({ error: '账号已被冻结，请联系客服' }, { status: 403 });
    if (user.funds_frozen) return NextResponse.json({ error: '资金已被冻结，无法抢券' }, { status: 403 });
    if (user.verify_status !== 'verified') {
      return NextResponse.json({ error: '请先完成实名认证' }, { status: 400 });
    }
    if (!user.payment_password_hash) {
      return NextResponse.json({ error: '请先设置支付密码' }, { status: 400 });
    }
    const passwordMatch = await bcrypt.compare(paymentPassword, user.payment_password_hash);
    if (!passwordMatch) {
      return NextResponse.json({ error: '支付密码错误' }, { status: 400 });
    }

    // 2. 优惠券校验
    const { data: coupon, error: couponError } = await client
      .from('coupons')
      .select('id, name, price, remaining_quantity, sold_count, is_active, session_id')
      .eq('id', couponId)
      .maybeSingle();

    if (couponError) throw new Error(`查询优惠券失败: ${couponError.message}`);
    if (!coupon || !coupon.is_active) {
      return NextResponse.json({ error: '优惠券不存在或已下架' }, { status: 400 });
    }
    if (coupon.remaining_quantity < quantity) {
      return NextResponse.json({ error: '优惠券库存不足' }, { status: 400 });
    }

    // 3. 场次校验：优先校验「本券所属场次」，避免跨场次抢券
    const currentMinutes = getBeijingMinutes();
    let activeSessionName: string | null = null;
    if (coupon.session_id) {
      const { data: session, error: sessionError } = await client
        .from('grab_sessions')
        .select('name, start_time, end_time, is_active')
        .eq('id', coupon.session_id)
        .maybeSingle();
      if (sessionError) throw new Error(`查询场次失败: ${sessionError.message}`);
      if (!isSessionActive(session, currentMinutes)) {
        return NextResponse.json(
          { error: session ? `本券场次未开放（${session.start_time}-${session.end_time}）` : '本券未绑定有效场次' },
          { status: 400 }
        );
      }
      activeSessionName = session!.name;
    } else {
      const { data: sessions, error: sessionsError } = await client
        .from('grab_sessions')
        .select('name, start_time, end_time, is_active')
        .eq('is_active', true);
      if (sessionsError) throw new Error(`查询场次失败: ${sessionsError.message}`);
      const active = (sessions ?? []).find((s) => isSessionActive(s, currentMinutes));
      if (!active) {
        return NextResponse.json({ error: '当前不在抢券时间内，请在活动时间段内抢购' }, { status: 400 });
      }
      activeSessionName = active.name;
    }

    // 4. 余额校验（支持一次抢多张，余额充足即可）
    const userBalance = parseFloat(user.balance || '0');
    const couponPrice = parseFloat(coupon.price);
    const totalPrice = couponPrice * quantity;
    if (userBalance < totalPrice) {
      return NextResponse.json({ error: `余额不足，本单需支付 ¥${totalPrice.toFixed(2)}` }, { status: 400 });
    }

    // 5. 余额扣减（CAS：以读取到的余额为条件，防止并发丢更新）
    const newBalance = (userBalance - totalPrice).toFixed(2);
    const { data: balanceUpdated, error: balanceError } = await client
      .from('users')
      .update({ balance: newBalance, updated_at: new Date().toISOString() })
      .eq('id', payload.userId)
      .eq('balance', user.balance)
      .select('id');
    if (balanceError) throw new Error(`扣减余额失败: ${balanceError.message}`);
    if (!balanceUpdated || balanceUpdated.length === 0) {
      return NextResponse.json({ error: '账户余额有变动，请刷新后重试' }, { status: 409 });
    }

    // 6. 库存扣减（CAS + 重试，防止超卖）
    let stockOk = false;
    let latestRemaining = coupon.remaining_quantity;
    for (let attempt = 0; attempt < 2 && !stockOk; attempt += 1) {
      if (latestRemaining < quantity) break;
      const { data: stockUpdated, error: stockError } = await client
        .from('coupons')
        .update({
          remaining_quantity: latestRemaining - quantity,
          sold_count: (coupon.sold_count || 0) + quantity,
          updated_at: new Date().toISOString(),
        })
        .eq('id', couponId)
        .eq('remaining_quantity', latestRemaining)
        .select('id');
      if (stockError) throw new Error(`更新库存失败: ${stockError.message}`);
      if (stockUpdated && stockUpdated.length > 0) {
        stockOk = true;
        break;
      }
      const { data: fresh } = await client
        .from('coupons')
        .select('remaining_quantity, sold_count')
        .eq('id', couponId)
        .maybeSingle();
      latestRemaining = fresh?.remaining_quantity ?? 0;
    }

    if (!stockOk) {
      await client
        .from('users')
        .update({ balance: user.balance, updated_at: new Date().toISOString() })
        .eq('id', payload.userId)
        .eq('balance', newBalance);
      return NextResponse.json({ error: '优惠券库存不足' }, { status: 400 });
    }

    // 7. 生成用户券（一次可抢多张）
    const makeCode = () => `${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const insertRows = Array.from({ length: quantity }, () => ({
      user_id: payload.userId,
      coupon_id: couponId,
      status: 'pending_use',
      payment_amount: coupon.price,
      verification_code: makeCode(),
      paid_at: new Date().toISOString(),
    }));

    const { data: userCoupons, error: insertError } = await client
      .from('user_coupons')
      .insert(insertRows)
      .select('id, verification_code');

    if (insertError) {
      await client
        .from('coupons')
        .update({ remaining_quantity: latestRemaining, sold_count: coupon.sold_count || 0, updated_at: new Date().toISOString() })
        .eq('id', couponId)
        .eq('remaining_quantity', latestRemaining - quantity);
      await client
        .from('users')
        .update({ balance: user.balance, updated_at: new Date().toISOString() })
        .eq('id', payload.userId)
        .eq('balance', newBalance);
      throw new Error(`抢券失败: ${insertError.message}`);
    }

    // 8. 交易流水（一次多张合并一条，便于对账）
    const txnNo = 'TXN' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const { error: txnError } = await client
      .from('transaction_logs')
      .insert({
        user_id: payload.userId,
        type: 'grab',
        amount: -totalPrice,
        balance_after: parseFloat(newBalance),
        description: `抢券 - ${coupon.name} ×${quantity}（${activeSessionName ?? '场次'}）`,
        reference_type: 'user_coupon',
        reference_id: userCoupons?.[0]?.id,
        transaction_no: txnNo,
      });
    if (txnError) console.error('[coupons/grab] 交易流水写入失败:', txnError.message, { userId: payload.userId });

    // 9. 后台通知（非关键）
    await client
      .from('admin_notifications')
      .insert({
        type: 'grab',
        title: '新抢券通知',
        content: `用户 ${payload.username} 抢购了 ${coupon.name} ×${quantity}，金额 ${totalPrice.toFixed(2)} 元`,
        is_read: false,
      })
      .then(({ error }: { error: { message: string } | null }) => {
        if (error) console.error('[coupons/grab] 后台通知写入失败:', error.message);
      });

    return NextResponse.json({
      success: true,
      quantity,
      userCouponIds: (userCoupons || []).map((row) => row.id),
      verificationCodes: (userCoupons || []).map((row) => row.verification_code),
      message: `抢券成功，共 ${quantity} 张！`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '抢券失败';
    console.error('[coupons/grab] 抢券失败:', message);
    return NextResponse.json({ error: '抢券失败，请稍后重试' }, { status: 500 });
  }
}
