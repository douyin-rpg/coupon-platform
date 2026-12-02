import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminAuth } from '@/lib/auth';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';
import defaults from '@/data/default-articles.json';

interface DefaultCategory {
  name: string;
  group: string;
  icon: string;
  isAnnouncement: boolean;
}

interface DefaultArticle {
  title: string;
  content: string;
  imageUrl?: string | null;
  category: string;
  group: string;
  isAnnouncement: boolean;
  sortOrder: number;
}

interface DefaultData {
  categories: DefaultCategory[];
  articles: DefaultArticle[];
}

const data = defaults as unknown as DefaultData;

/**
 * POST /api/admin/articles/import-defaults
 * 一键导入内置的平台公告/帮助中心文章（来自运营提供的参考平台整理稿）。
 * 幂等：按「标题 + 分类」判断，已存在则更新内容，不存在则新增；分类不存在会自动创建。
 */
export async function POST(request: NextRequest) {
  try {
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) return NextResponse.json({ error: '未授权' }, { status: 401 });

    const supabase = getSupabaseAdminClient();

    // 1) 确保分类存在
    const categoryIds = new Map<string, string>();
    let categoryCreated = 0;
    for (let i = 0; i < data.categories.length; i += 1) {
      const cat = data.categories[i];
      const { data: existing } = await supabase
        .from('article_categories')
        .select('id')
        .eq('name', cat.name)
        .maybeSingle();
      if (existing?.id) {
        categoryIds.set(cat.name, existing.id);
        continue;
      }
      const { data: created, error } = await supabase
        .from('article_categories')
        .insert({
          name: cat.name,
          icon: cat.icon || '',
          sort_order: i + 1,
          is_active: true,
        })
        .select('id')
        .single();
      if (error || !created?.id) {
        console.warn('[import-defaults] 创建分类失败:', cat.name, error?.message);
        continue;
      }
      categoryIds.set(cat.name, created.id);
      categoryCreated += 1;
    }

    // 2) 导入文章（按 标题 + 分类 幂等）
    let inserted = 0;
    let updated = 0;
    const failed: string[] = [];
    for (const article of data.articles) {
      const categoryId = categoryIds.get(article.category);
      if (!categoryId) {
        failed.push(article.title);
        continue;
      }
      const payload = {
        title: article.title,
        content: article.content,
        category_id: categoryId,
        image_url: article.imageUrl || null,
        is_published: true,
        is_announcement: article.isAnnouncement,
        sort_order: article.sortOrder,
        view_count: 0,
      };
      const { data: existing } = await supabase
        .from('articles')
        .select('id')
        .eq('title', article.title)
        .eq('category_id', categoryId)
        .maybeSingle();
      if (existing?.id) {
        const { error } = await supabase.from('articles').update(payload).eq('id', existing.id);
        if (error) failed.push(article.title);
        else updated += 1;
      } else {
        const { error } = await supabase.from('articles').insert(payload);
        if (error) failed.push(article.title);
        else inserted += 1;
      }
    }

    return NextResponse.json({
      success: true,
      categories: categoryIds.size,
      categoryCreated,
      inserted,
      updated,
      failed,
      total: data.articles.length,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '导入失败';
    console.error('[import-defaults]', message);
    return NextResponse.json({ error: '导入失败' }, { status: 500 });
  }
}
