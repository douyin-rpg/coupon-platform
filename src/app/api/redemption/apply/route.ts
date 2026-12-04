import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCurrentUser } from '@/lib/auth';
import bcrypt from 'bcryptjs';
import { rateLimit } from '@/lib/rate-limit';

export async function POST(request: Request) {
  try {
    const payload = await getCurrentUser();
    if (!payload) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }
    if (!rateLimit(`redeem:${payload.userId}`, 10, 60_000)) {
      return NextResponse.json({ error: '操作太频繁，请稍后再试' }, { status: 429 });
    }

    const body = await request.json();
    const { paymentPassword } = body;
    const rawIds: unknown[] = Array.isArray(body.userCouponIds) ? body.userCouponIds : [body.userCouponId];
    const userCouponIds = [...new Set(rawIds.filter((x): x is string => typeof x === 'string' && x.length > 0))];

    if (!userCouponIds.length || !paymentPassword) {
      return NextResponse.json({ error: '请选择券并输入支付密码' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 验证支付密码
    const { data: user, error: userError } = await client
      .from('users')
      .select('payment_password_hash, funds_frozen')
      .eq('id', payload.userId)
      .maybeSingle();

    if (userError) throw new Error(`查询用户失败: ${userError.message}`);
    if (!user?.payment_password_hash) {
      return NextResponse.json({ error: '请先设置支付密码' }, { status: 400 });
    }

    const match = await bcrypt.compare(paymentPassword, user.payment_password_hash);
    if (!match) {
      return NextResponse.json({ error: '支付密码错误' }, { status: 400 });
    }

    if (user.funds_frozen) {
      return NextResponse.json({ error: '您的资金已被冻结，无法申请回收' }, { status: 400 });
    }

    // 查询用户券（支持单张/批量）
    const { data: userCoupons, error: couponError } = await client
      .from('user_coupons')
      .select('id, status, payment_amount, user_id')
      .in('id', userCouponIds)
      .eq('user_id', payload.userId);

    if (couponError) throw new Error(`查询券失败: ${couponError.message}`);
    if (!userCoupons || userCoupons.length !== userCouponIds.length) {
      return NextResponse.json({ error: '部分券不存在或不属于当前账户' }, { status: 404 });
    }

    // 只有待使用的券才能申请回收
    const invalid = userCoupons.filter((c) => c.status !== 'pending_use');
    if (invalid.length > 0) {
      return NextResponse.json({ error: '部分券当前状态无法申请回收，请刷新后重试' }, { status: 400 });
    }

    // 批量更新券状态为待回收
    const { error: updateError } = await client
      .from('user_coupons')
      .update({
        status: 'pending_redemption',
        updated_at: new Date().toISOString(),
      })
      .in('id', userCouponIds);

    if (updateError) throw new Error(`更新券状态失败: ${updateError.message}`);

    // 批量创建回兑申请
    const { error: insertError } = await client
      .from('redemption_requests')
      .insert(
        userCouponIds.map((id) => ({
          user_coupon_id: id,
          user_id: payload.userId,
          status: 'pending',
        })),
      );

    if (insertError) throw new Error(`创建回兑申请失败: ${insertError.message}`);

    // 创建后台通知（合并为一条）
    const totalAmount = userCoupons.reduce((sum, c) => sum + Number(c.payment_amount || 0), 0);
    await client.from('admin_notifications').insert({
      type: 'redemption',
      title: '新回收申请',
      content: `用户 ${payload.username} 申请回收 ${userCouponIds.length} 张券，合计 ¥${totalAmount.toFixed(2)}`,
      is_read: false,
    });

    return NextResponse.json({
      success: true,
      count: userCouponIds.length,
      message: `已提交 ${userCouponIds.length} 张券的回收申请，等待审核`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '申请回收失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
