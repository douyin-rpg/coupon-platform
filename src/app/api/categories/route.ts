import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { cached } from '@/lib/public-cache';
import { publicObjectUrl } from '@/lib/public-storage-url';

export async function GET() {
  try {
    const result = await cached('categories', 60_000, async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      const categories = (data || []).map((category: Record<string, unknown>) => ({
        ...category,
        icon: typeof category.icon === 'string' ? publicObjectUrl(category.icon) : category.icon,
        image_url: typeof category.image_url === 'string' ? publicObjectUrl(category.image_url) : category.image_url,
      }));
      return { categories };
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  } catch {
    return NextResponse.json({ error: '获取分类失败' }, { status: 500 });
  }
}
