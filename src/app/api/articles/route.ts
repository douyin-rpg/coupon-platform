import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { cached } from '@/lib/public-cache';
import { publicObjectUrl } from '@/lib/public-storage-url';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('category_id');
    const cacheKey = `articles:${categoryId || ''}`;

    const result = await cached(cacheKey, 60_000, async () => {
      const supabase = getSupabaseClient();

      let query = supabase
        .from('articles')
        .select('id, title, content, category_id, is_announcement, sort_order, view_count, created_at, image_url')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

      if (categoryId) {
        query = query.eq('category_id', categoryId);
      }

      const { data, error } = await query;
      if (error) throw error;

      // 手动关联分类（避免 PostgREST 因缺少外键关系导致 500）
      const list = data || [];
      const categoryIds = [...new Set(list.map((a) => a.category_id).filter(Boolean))];
      const categoryMap = new Map<string, { name: string; icon: string }>();
      if (categoryIds.length) {
        const { data: cats } = await supabase
          .from('article_categories')
          .select('id, name, icon')
          .in('id', categoryIds);
        (cats || []).forEach((c: { id: string; name: string; icon: string }) => categoryMap.set(c.id, { name: c.name, icon: publicObjectUrl(c.icon) || c.icon }));
      }
      const articles = list.map((a) => ({
        ...a,
        image_url: typeof a.image_url === 'string' ? publicObjectUrl(a.image_url) : a.image_url,
        article_categories: a.category_id ? categoryMap.get(a.category_id) || null : null,
      }));
      return { articles };
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  } catch (err) {
    return NextResponse.json({ error: '获取文章失败' }, { status: 500 });
  }
}
