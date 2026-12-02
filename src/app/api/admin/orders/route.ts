import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getAdminUser } from '@/lib/auth';

// GET: List all orders (user_coupons)
export async function GET(request: NextRequest) {
  try {
    const payload = await getAdminUser();
    if (!payload?.isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const client = getSupabaseClient();
    const { searchParams } = request.nextUrl;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') || '50')));
    const status = searchParams.get('status') || '';
    const sortParam = searchParams.get('sort') || 'created_at';
    const sort = ['created_at', 'payment_amount'].includes(sortParam) ? sortParam : 'created_at';
    const order = searchParams.get('order') === 'asc' ? 'asc' : 'desc';
    const from = (page - 1) * pageSize;
    let query = client
      .from('user_coupons')
      .select('id, user_id, coupon_id, status, payment_amount, created_at, verification_code, paid_at, updated_at, coupons(id, name, price, image_url), users(id, username, real_name)', { count: 'exact' })
      .order(sort, { ascending: order === 'asc' })
      .range(from, from + pageSize - 1);
    if (status && status !== 'all') query = query.eq('status', status);
    const { data: orders, error, count } = await query;

    if (error) throw new Error(`查询订单失败: ${error.message}`);

    return NextResponse.json({ orders: orders || [], total: count || 0, page, pageSize, sort, order });
  } catch (err) {
    const message = err instanceof Error ? err.message : '查询订单失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
