import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { cached } from '@/lib/public-cache';
import { publicObjectUrl } from '@/lib/public-storage-url';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const categoryId = searchParams.get('categoryId');
    const id = searchParams.get('id');

    // 非法/随机 ID 直接返回空，避免攻击者用随机参数反复打数据库
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (id && !uuidRe.test(id)) {
      return NextResponse.json({ coupons: [] }, {
        headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
      });
    }

    const cacheKey = `coupons:${id || ''}:${categoryId || ''}:${sessionId || ''}`;

    const result = await cached(cacheKey, id ? 15_000 : 20_000, async () => {
      const client = getSupabaseClient();

      if (id) {
        const { data: coupon, error } = await client
          .from('coupons')
          .select('*, grab_sessions(name, start_time, end_time)')
          .eq('id', id)
          .maybeSingle();
        if (error) throw new Error(`查询优惠券失败: ${error.message}`);
        return {
          coupons: coupon ? [{ ...coupon, image_url: publicObjectUrl(coupon.image_url) }] : [],
        };
      }

      let query = client
        .from('coupons')
        .select('id, name, description, price, original_price, discount, total_quantity, remaining_quantity, sold_count, image_url, session_id, category_id, is_active')
        .eq('is_active', true)
        .order('price', { ascending: true });

      // Note: session_id filter is not applied because all coupons are available in all sessions.
      // The session concept is only for time-based access control (can only grab during active session).
      if (categoryId) {
        query = query.eq('category_id', categoryId);
      }

      const { data: coupons, error } = await query;

      if (error) throw new Error(`查询优惠券失败: ${error.message}`);

      return {
        coupons: (coupons || []).map((coupon) => ({
          ...coupon,
          image_url: publicObjectUrl(coupon.image_url),
        })),
      };
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=15, stale-while-revalidate=30' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '查询优惠券失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
