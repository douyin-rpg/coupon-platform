import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { cached } from '@/lib/public-cache';
import { publicObjectUrl } from '@/lib/public-storage-url';

export async function GET() {
  try {
    const result = await cached('banners', 60_000, async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('banners')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      return {
        banners: (data || []).map((banner: Record<string, unknown>) => ({
          ...banner,
          image_url: typeof banner.image_url === 'string' ? publicObjectUrl(banner.image_url) : banner.image_url,
          image: typeof banner.image === 'string' ? publicObjectUrl(banner.image) : banner.image,
        })),
      };
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  } catch {
    return NextResponse.json({ error: '获取轮播图失败' }, { status: 500 });
  }
}
