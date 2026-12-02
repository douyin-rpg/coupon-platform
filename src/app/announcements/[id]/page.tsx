'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import BottomNav from '@/components/bottom-nav';
import Footer from '@/components/footer';
import { ArrowLeftIcon, EyeIcon, AnnounceIcon, EditIcon, StarIcon, FileTextIcon } from '@/components/icons';

interface Article {
  id: string;
  title: string;
  content: string;
  category_id: string;
  image_url?: string;
  view_count?: number;
  is_announcement: boolean;
  created_at: string;
  article_categories: { name: string; icon: string };
}

function formatViewCount(count: number): string {
  if (count >= 10000) return `${(count / 10000).toFixed(1)}万`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

function formatDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const categoryIconMap: Record<string, React.FC<{ className?: string }>> = {
  '平台公告': AnnounceIcon,
  '使用教程': EditIcon,
  '活动资讯': StarIcon,
  '规则说明': FileTextIcon,
};

export default function ArticleDetailPage() {
  const params = useParams();
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.id) {
      fetch(`/api/articles/${params.id}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.article) setArticle(data.article);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--surface-2)]">
        <span className="text-[13px] text-[var(--ink-4)]">加载中...</span>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--surface-2)]">
        <AnnounceIcon className="h-12 w-12 text-[var(--ink-4)]/40" />
        <p className="text-[13px] text-[var(--ink-4)]">文章不存在或已删除</p>
        <Link href="/announcements" className="dq-btn dq-btn-outline">返回资讯列表</Link>
      </div>
    );
  }

  const CategoryIcon = categoryIconMap[article.article_categories?.name] ?? AnnounceIcon;

  return (
    <div className="min-h-screen bg-[var(--surface-2)]">
      {/* 页头 */}
      <div className="border-b border-[var(--hairline)] bg-[var(--section-grad)]">
        <div className="dq-container py-6 md:py-8">
          <div className="flex items-center gap-2 text-xs text-[var(--ink-4)]">
            <Link href="/" className="inline-flex items-center gap-1 transition-colors hover:text-[var(--brand)]">
              <ArrowLeftIcon className="h-4 w-4" />
              返回首页
            </Link>
            <span>/</span>
            <Link href="/announcements" className="transition-colors hover:text-[var(--brand)]">平台资讯</Link>
            <span>/</span>
            <span className="text-[var(--ink-3)]">详情</span>
          </div>
        </div>
      </div>

      <div className="dq-container py-5 md:py-6">
        <article className="dq-card overflow-hidden">
          {article.image_url && (
            <div className="max-h-80 w-full overflow-hidden bg-[var(--surface-3)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={article.image_url} alt={article.title} className="h-full w-full object-cover" />
            </div>
          )}

          <div className="p-5 md:p-8">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {article.is_announcement && <span className="dq-badge dq-badge-red">公告</span>}
              <span className="dq-badge dq-badge-brand">
                <CategoryIcon className="h-3 w-3" />
                {article.article_categories?.name || '未分类'}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-4)]">
                <EyeIcon className="h-3 w-3" />
                {formatViewCount(article.view_count || 0)} 浏览
              </span>
              <span className="text-[11px] text-[var(--ink-4)]">{formatDate(article.created_at)}</span>
            </div>

            <h1 className="text-xl font-semibold leading-snug text-[var(--ink)] md:text-2xl">{article.title}</h1>

            <div className="mt-5 border-t border-[var(--hairline)] pt-5">
              <div className="whitespace-pre-wrap text-[14px] leading-[1.9] text-[var(--ink-2)]">{article.content}</div>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-[var(--hairline)] pt-4">
              <Link href="/announcements" className="dq-btn dq-btn-outline dq-btn-sm">
                <ArrowLeftIcon className="h-3.5 w-3.5" />
                返回资讯列表
              </Link>
              <Link href="/#coupons" className="dq-btn dq-btn-primary dq-btn-sm">去抢券</Link>
            </div>
          </div>
        </article>
      </div>

      <Footer />
      <BottomNav active="messages" />
    </div>
  );
}
