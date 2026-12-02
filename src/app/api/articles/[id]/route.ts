import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('articles')
      .select('id, title, content, category_id, is_announcement, sort_order, view_count, created_at, updated_at, image_url')
      .eq('id', id)
      .eq('is_published', true)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: '文章不存在' }, { status: 404 });
    }
    let articleCategories: { name: string; icon: string } | null = null;
    if (data.category_id) {
      const { data: cat } = await supabase
        .from('article_categories')
        .select('name, icon')
        .eq('id', data.category_id)
        .maybeSingle();
      articleCategories = cat || null;
    }
    return NextResponse.json({ article: { ...data, article_categories: articleCategories } });
  } catch (err) {
    return NextResponse.json({ error: '获取文章失败' }, { status: 500 });
  }
}
