import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { verifyAuth } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('cart_items')
      .select('id, user_id, coupon_id, quantity, created_at, coupons(id, name, price, image_url)')
      .eq('user_id', userId);

    if (error) throw error;
    return NextResponse.json({ items: data || [] });
  } catch {
    return NextResponse.json({ error: '获取购物车失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }
    const body = await request.json().catch(() => null);
    const couponId = typeof body?.couponId === 'string' ? body.couponId : '';
    const quantityRaw = Number(body?.quantity ?? 1);
    const quantity = Number.isFinite(quantityRaw) ? Math.floor(quantityRaw) : 1;
    if (!couponId) {
      return NextResponse.json({ error: '缺少优惠券ID' }, { status: 400 });
    }
    if (quantity < 1 || quantity > 20) {
      return NextResponse.json({ error: '单次数量需在 1-20 之间' }, { status: 400 });
    }

    const supabase = getSupabaseClient();
    const { data: coupon } = await supabase
      .from('coupons')
      .select('id, is_active')
      .eq('id', couponId)
      .maybeSingle();
    if (!coupon || !coupon.is_active) {
      return NextResponse.json({ error: '优惠券不存在或已下架' }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from('cart_items')
      .select('id, quantity')
      .eq('user_id', userId)
      .eq('coupon_id', couponId)
      .maybeSingle();

    if (existing) {
      const nextQuantity = Math.min(20, Number(existing.quantity || 0) + quantity);
      const { error } = await supabase
        .from('cart_items')
        .update({ quantity: nextQuantity })
        .eq('id', existing.id)
        .eq('user_id', userId);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('cart_items')
        .insert({ user_id: userId, coupon_id: couponId, quantity });
      if (error) throw error;
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '加入购物车失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }
    const { id, quantity } = await request.json();
    const nextQuantity = Math.floor(Number(quantity));
    if (!id || !Number.isFinite(nextQuantity) || nextQuantity < 1 || nextQuantity > 20) {
      return NextResponse.json({ error: '数量需在 1-20 之间' }, { status: 400 });
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('cart_items')
      .update({ quantity: nextQuantity })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '更新购物车失败' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const supabase = getSupabaseClient();

    if (id) {
      const { error } = await supabase
        .from('cart_items')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      if (error) throw error;
    } else {
      // Clear all
      const { error } = await supabase
        .from('cart_items')
        .delete()
        .eq('user_id', userId);
      if (error) throw error;
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '删除购物车失败' }, { status: 500 });
  }
}
