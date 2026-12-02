'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import Footer from '@/components/footer';
import {
  AnnounceIcon,
  ArrowLeftIcon,
  EyeIcon,
  StarIcon,
  EditIcon,
  FileTextIcon,
  AllApplicationIcon,
  HelpIcon,
  RemindIcon,
  ChevronRightIcon,
  CouponIcon,
  ShoppingBagIcon,
  HeadphoneIcon,
} from '@/components/icons';
import { learningGroups, officialHomeUrl } from '@/lib/learning-center';
import { useAuth } from '@/contexts/auth-context';

interface ArticleCategory {
  id: string;
  name: string;
  icon: string;
  sort_order: number;
}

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

type MainTab = 'announce' | 'learning';

const categoryStyleMap: Record<string, { IconComponent: React.FC<{ className?: string }> }> = {
  '平台公告': { IconComponent: AnnounceIcon },
  '使用教程': { IconComponent: EditIcon },
  '活动资讯': { IconComponent: StarIcon },
  '规则说明': { IconComponent: FileTextIcon },
};

function formatViewCount(count: number): string {
  if (count >= 10000) return `${(count / 10000).toFixed(1)}万`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

function formatDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getMonth() + 1).padStart(2, '0')} / ${String(d.getDate()).padStart(2, '0')}`;
}

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<ArticleCategory[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [mainTab, setMainTab] = useState<MainTab>('announce');
  const [ruleTab, setRuleTab] = useState<'latest' | 'notice'>('latest');

  useEffect(() => {
    Promise.all([
      fetch('/api/article-categories').then((r) => r.json()),
      fetch('/api/articles').then((r) => r.json()),
    ])
      .then(([catData, artData]) => {
        if (catData.categories) setCategories(catData.categories);
        if (artData.articles) setArticles(artData.articles);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    const url = selectedCategory ? `/api/articles?category_id=${selectedCategory}` : '/api/articles';
    fetch(url)
      .then((r) => r.json())
      .then((data) => { if (data.articles) setArticles(data.articles); })
      .catch(() => {});
  }, [selectedCategory]);

  const latestRules = useMemo(() => {
    const list = ruleTab === 'notice' ? articles.filter((a) => a.is_announcement) : articles;
    return list.slice(0, 5);
  }, [articles, ruleTab]);

  // 学习榜单：取前两组做「TOP 榜」
  const rankBoards = useMemo(() => {
    const [first, second] = learningGroups;
    return [
      { title: '流量获取技巧榜', group: first },
      { title: '优质经营案例榜', group: second },
    ].filter((b) => b.group);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--surface-2)]">
      {/* 顶部入驻横幅（官网样式） */}
      <div className="border-b border-[var(--hairline)] bg-gradient-to-r from-[#F6FBFF] via-white to-[#E7F5FF]">
        <div className="dq-container flex flex-col items-start justify-between gap-4 py-4 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="text-[15px] font-semibold text-[var(--ink)]">商家入驻抖音电商</span>
            {['0元入驻', '流量补贴', '商城订单免佣', '专属服务'].map((text) => (
              <span key={text} className="flex items-center gap-1 text-xs text-[var(--ink-3)]">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--brand)]/10 text-[9px] font-bold text-[var(--brand)]">✓</span>
                {text}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <a
              href="https://fxg.jinritemai.com?from=douyinofficial_table&source=dydsgwpcxb"
              target="_blank"
              rel="noopener noreferrer"
              className="dq-btn dq-btn-primary dq-btn-sm"
            >
              0 元入驻
            </a>
            <a href={officialHomeUrl} target="_blank" rel="noopener noreferrer" className="dq-btn dq-btn-outline dq-btn-sm">
              官方学习中心
            </a>
          </div>
        </div>
      </div>

      <div className="dq-container py-5">
        {/* 页头 */}
        <div className="flex items-center gap-2 text-xs text-[var(--ink-4)]">
          <Link href="/" className="inline-flex items-center gap-1 transition-colors hover:text-[var(--brand)]">
            <ArrowLeftIcon className="h-4 w-4" />
            返回首页
          </Link>
          <span>/</span>
          <span className="text-[var(--ink-3)]">平台资讯</span>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--ink)] md:text-[28px]">平台资讯</h1>
            <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">
              {mainTab === 'announce' ? '平台公告 · 使用教程 · 活动资讯' : '抖音电商学习中心 · 官方免费课程'}
            </p>
          </div>
          {/* 主 Tab */}
          <div className="flex rounded-full bg-white p-1 shadow-[var(--shadow-1)]">
            <button
              onClick={() => setMainTab('announce')}
              className={`flex items-center gap-1.5 rounded-full px-5 py-2 text-[13px] font-medium transition-colors ${
                mainTab === 'announce' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-3)] hover:bg-[var(--surface-3)]'
              }`}
            >
              <AnnounceIcon className="h-3.5 w-3.5" />
              平台公告
            </button>
            <button
              onClick={() => setMainTab('learning')}
              className={`flex items-center gap-1.5 rounded-full px-5 py-2 text-[13px] font-medium transition-colors ${
                mainTab === 'learning' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-3)] hover:bg-[var(--surface-3)]'
              }`}
            >
              <HelpIcon className="h-3.5 w-3.5" />
              学习中心
            </button>
          </div>
        </div>

        <div className="mt-5 flex gap-5">
          {/* 左侧导航 */}
          <aside className="hidden w-[200px] flex-shrink-0 lg:block">
            <div className="dq-card p-2">
              {mainTab === 'announce' ? (
                <>
                  <div className="px-2 pb-2 pt-1 text-[11px] font-medium text-[var(--ink-4)]">资讯分类</div>
                  <SidebarItem
                    active={!selectedCategory}
                    onClick={() => setSelectedCategory('')}
                    icon={<AllApplicationIcon className="h-4 w-4" />}
                  >
                    全部资讯
                  </SidebarItem>
                  {categories.map((cat) => {
                    const Icon = categoryStyleMap[cat.name]?.IconComponent ?? FileTextIcon;
                    return (
                      <SidebarItem
                        key={cat.id}
                        active={selectedCategory === cat.id}
                        onClick={() => setSelectedCategory(selectedCategory === cat.id ? '' : cat.id)}
                        icon={<Icon className="h-4 w-4" />}
                      >
                        {cat.name}
                      </SidebarItem>
                    );
                  })}
                </>
              ) : (
                <>
                  <div className="px-2 pb-2 pt-1 text-[11px] font-medium text-[var(--ink-4)]">学习路径</div>
                  {learningGroups.map((group) => (
                    <SidebarItem key={group.key} active={false} onClick={() => {}} icon={<span className="text-sm">{group.emoji}</span>}>
                      {group.title}
                    </SidebarItem>
                  ))}
                  <a
                    href={officialHomeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                  >
                    <HelpIcon className="h-4 w-4" />
                    官方学习中心
                    <ChevronRightIcon className="ml-auto h-3 w-3" />
                  </a>
                </>
              )}
            </div>
          </aside>

          {/* 主内容 */}
          <main className="min-w-0 flex-1">
            {loading && mainTab === 'announce' ? (
              <div className="dq-card flex items-center justify-center py-20">
                <span className="text-[13px] text-[var(--ink-4)]">加载中...</span>
              </div>
            ) : mainTab === 'announce' ? (
              <>
                {/* 消费券推广位 */}
                <Link href="/#coupons" className="mb-4 block overflow-hidden rounded-2xl border border-[var(--hairline)] px-5 py-4 text-white shadow-[0_12px_32px_rgba(25,102,255,0.18)]" style={{ background: 'var(--brand-grad)' }}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-semibold">好物集结中 · 抢平台消费券</div>
                      <div className="mt-1 text-xs text-white/80">限时场次开抢，获至高 5 倍曝光，先到先得</div>
                    </div>
                    <span className="flex h-9 items-center rounded-full bg-white px-4 text-[13px] font-medium text-[var(--brand)]">去抢券</span>
                  </div>
                </Link>

                {/* 移动端分类 */}
                <div className="mb-3 flex gap-2 overflow-x-auto pb-1 scrollbar-hide lg:hidden">
                  <button
                    onClick={() => setSelectedCategory('')}
                    className={`flex h-8 flex-shrink-0 items-center gap-1 rounded-full px-4 text-xs font-medium ${
                      !selectedCategory ? 'bg-[var(--brand)] text-white' : 'bg-white text-[var(--ink-2)] shadow-[var(--shadow-1)]'
                    }`}
                  >
                    全部
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(selectedCategory === cat.id ? '' : cat.id)}
                      className={`flex h-8 flex-shrink-0 items-center gap-1 rounded-full px-4 text-xs font-medium ${
                        selectedCategory === cat.id ? 'bg-[var(--brand)] text-white' : 'bg-white text-[var(--ink-2)] shadow-[var(--shadow-1)]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                {/* 文章列表 */}
                <div className="dq-card divide-y divide-[#EEF2F7]">
                  {articles.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16">
                      <AnnounceIcon className="mb-3 h-12 w-12 text-[var(--ink-4)]/40" />
                      <p className="text-[13px] text-[var(--ink-4)]">暂无文章</p>
                    </div>
                  ) : (
                    articles.map((article) => {
                      const Icon = categoryStyleMap[article.article_categories?.name]?.IconComponent ?? AnnounceIcon;
                      return (
                        <Link
                          key={article.id}
                          href={`/announcements/${article.id}`}
                          className="group flex items-start gap-3 px-4 py-4 transition-colors hover:bg-[var(--surface-3)] md:gap-4 md:px-5"
                        >
                          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="text-[14px] font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--brand)]">
                                {article.title}
                              </span>
                              {article.is_announcement && <span className="dq-badge dq-badge-red">公告</span>}
                            </span>
                            <span className="mt-1 line-clamp-1 block text-xs text-[var(--ink-4)]">
                              {article.content?.replace(/<[^>]+>/g, '').slice(0, 80)}
                            </span>
                            <span className="mt-2 flex items-center gap-3 text-[11px] text-[var(--ink-4)]">
                              <span>{article.article_categories?.name || '未分类'}</span>
                              <span className="inline-flex items-center gap-1">
                                <EyeIcon className="h-3 w-3" />
                                {formatViewCount(article.view_count || 0)}
                              </span>
                              <span>{formatDate(article.created_at)}</span>
                            </span>
                          </span>
                          <ChevronRightIcon className="mt-2 h-4 w-4 flex-shrink-0 text-[var(--ink-4)] transition-colors group-hover:text-[var(--brand)]" />
                        </Link>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <>
                {/* 学习榜单（官方榜单单卡片） */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {rankBoards.map((board) => {
                    const [top, ...rest] = board.group.courses;
                    return (
                      <div key={board.title} className="dq-card p-4 md:p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h2 className="text-[15px] font-semibold text-[var(--ink)]">{board.title}</h2>
                          <a
                            href={officialHomeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-0.5 text-[11px] text-[var(--ink-4)] transition-colors hover:text-[var(--brand)]"
                          >
                            更多
                            <ChevronRightIcon className="h-3 w-3" />
                          </a>
                        </div>
                        {top && (
                          <a
                            href={top.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative mb-3 block overflow-hidden rounded-xl border border-[var(--hairline)] bg-[var(--brand-soft)] p-4 transition-colors hover:border-[var(--brand)]/30"
                          >
                            <span className="dq-badge dq-badge-brand absolute left-3 top-3">TOP 1</span>
                            <div className="mt-7 line-clamp-2 min-h-[2.6em] text-[13px] font-medium leading-snug text-[var(--ink)] group-hover:text-[var(--brand)]">
                              {top.title}
                            </div>
                            <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--ink-4)]">
                              <span className="dq-badge dq-badge-gray">{top.tag}</span>
                              <span className="inline-flex items-center gap-0.5">
                                <EyeIcon className="h-3 w-3" />
                                {top.learners}人看过
                              </span>
                              {top.rating && (
                                <span className="inline-flex items-center gap-0.5 text-[#E08A00]">
                                  <StarIcon className="h-3 w-3" />
                                  {top.rating}
                                </span>
                              )}
                            </div>
                          </a>
                        )}
                        <div className="space-y-0.5">
                          {rest.slice(0, 3).map((course, idx) => (
                            <a
                              key={course.title}
                              href={course.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group flex items-center gap-3 rounded-lg px-1 py-2 transition-colors hover:bg-[var(--surface-3)]"
                            >
                              <span className="w-4 flex-shrink-0 text-center text-[13px] font-semibold text-[var(--ink-4)] group-hover:text-[var(--brand)]">
                                {idx + 2}
                              </span>
                              <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--ink-2)] group-hover:text-[var(--brand)]">
                                {course.title}
                              </span>
                              <span className="flex-shrink-0 text-[11px] text-[var(--ink-4)]">{course.learners}人看过</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 全部课程分组 */}
                {learningGroups.map((group) => (
                  <section key={group.key} className="mt-5">
                    <div className="mb-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-base">{group.emoji}</span>
                        <div>
                          <h2 className="text-[15px] font-semibold text-[var(--ink)]">{group.title}</h2>
                          <p className="text-[11px] text-[var(--ink-4)]">{group.desc}</p>
                        </div>
                      </div>
                      <a
                        href={officialHomeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-0.5 text-[11px] text-[var(--ink-4)] transition-colors hover:text-[var(--brand)]"
                      >
                        更多
                        <ChevronRightIcon className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {group.courses.slice(0, 6).map((course) => (
                        <a
                          key={course.title}
                          href={course.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="dq-card dq-card-hover group flex flex-col p-4"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="dq-badge dq-badge-brand">{course.tag}</span>
                            {course.lessons && <span className="text-[11px] text-[var(--ink-4)]">{course.lessons}</span>}
                          </div>
                          <h3 className="line-clamp-2 min-h-[2.6em] text-[13px] font-medium leading-snug text-[var(--ink)] transition-colors group-hover:text-[var(--brand)]">
                            {course.title}
                          </h3>
                          <div className="mt-2 flex items-center gap-3 text-[11px] text-[var(--ink-4)]">
                            <span className="inline-flex items-center gap-0.5">
                              <RemindIcon className="h-3 w-3" />
                              {course.learners}
                            </span>
                            {course.rating && (
                              <span className="inline-flex items-center gap-0.5 text-[#E08A00]">
                                <StarIcon className="h-3 w-3" />
                                {course.rating}
                              </span>
                            )}
                          </div>
                        </a>
                      ))}
                    </div>
                  </section>
                ))}

                <div className="dq-card mt-5 flex items-start gap-2.5 p-4">
                  <HelpIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-4)]" />
                  <p className="text-[11px] leading-relaxed text-[var(--ink-4)]">
                    学习中心课程内容来自抖音电商官方学习中心（school.jinritemai.com），课程链接均为官方地址，点击卡片即可前往学习。
                  </p>
                </div>
              </>
            )}
          </main>

          {/* 右侧栏 */}
          <aside className="hidden w-[248px] flex-shrink-0 space-y-4 xl:block">
            {/* 新规速递 */}
            <div className="dq-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="dq-card-title">新规速递</h3>
                <a href={officialHomeUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] text-[var(--ink-4)] hover:text-[var(--brand)]">更多</a>
              </div>
              <div className="mb-2 flex gap-3 text-[11px]">
                <button onClick={() => setRuleTab('latest')} className={ruleTab === 'latest' ? 'font-medium text-[var(--brand)]' : 'text-[var(--ink-4)]'}>最新</button>
                <button onClick={() => setRuleTab('notice')} className={ruleTab === 'notice' ? 'font-medium text-[var(--brand)]' : 'text-[var(--ink-4)]'}>公告</button>
              </div>
              <div className="space-y-2.5">
                {latestRules.length === 0 && <p className="text-[11px] text-[var(--ink-4)]">暂无内容</p>}
                {latestRules.map((rule) => (
                  <Link key={rule.id} href={`/announcements/${rule.id}`} className="group flex gap-3">
                    <span className="w-11 flex-shrink-0 text-[11px] tabular-nums text-[var(--ink-4)]">{formatDate(rule.created_at)}</span>
                    <span className="line-clamp-2 min-w-0 flex-1 text-[12px] leading-snug text-[var(--ink-2)] transition-colors group-hover:text-[var(--brand)]">
                      {rule.title}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* 最近学习 / 我的收藏 */}
            <div className="dq-card p-4">
              <div className="mb-2 flex items-center gap-4 text-[13px]">
                <span className="font-medium text-[var(--ink)]">最近学习</span>
                <span className="text-[var(--ink-4)]">我的收藏</span>
              </div>
              {user ? (
                <p className="py-4 text-center text-[12px] text-[var(--ink-4)]">暂无学习记录</p>
              ) : (
                <div className="py-3 text-center">
                  <p className="mb-2 text-[12px] text-[var(--ink-4)]">登录后同步学习记录与收藏</p>
                  <Link href="/login" className="dq-btn dq-btn-outline dq-btn-sm">立即登录</Link>
                </div>
              )}
            </div>

            {/* 常用工具 */}
            <div className="dq-card p-4">
              <h3 className="dq-card-title mb-2">常用工具</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: '领券中心', href: '/#coupons', icon: CouponIcon },
                  { label: '我的订单', href: '/profile/order', icon: ShoppingBagIcon },
                  { label: '快捷回兑', href: '/profile/back', icon: CouponIcon },
                  { label: '在线客服', href: '/support', icon: HeadphoneIcon },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <Link key={tool.label} href={tool.href} className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-[11px] text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--brand)]">
                      <Icon className="h-3.5 w-3.5 text-[var(--brand)]" />
                      {tool.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* 底部推广位 */}
            <Link href="/#coupons" className="block overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFEDF1] to-[#FFD9E2] p-4 transition-transform hover:-translate-y-0.5">
              <div className="text-[13px] font-semibold text-[#B0123A]">好物集结中</div>
              <div className="mt-1 text-[11px] leading-relaxed text-[#B0123A]/70">抢平台消费券，获至高 5 倍曝光</div>
              <span className="mt-2 inline-flex h-7 items-center rounded-full bg-white px-3 text-[11px] font-medium text-[#B0123A]">立即参与</span>
            </Link>
          </aside>
        </div>
      </div>

      <Footer />
      <BottomNav active="messages" />
    </div>
  );
}

function SidebarItem({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex h-10 w-full items-center gap-2 rounded-lg px-3 text-[13px] transition-colors ${
        active
          ? 'bg-[var(--brand-soft)] font-medium text-[var(--brand)] shadow-[inset_3px_0_0_var(--brand)]'
          : 'text-[var(--ink-2)] hover:bg-[var(--surface-3)] hover:text-[var(--ink)]'
      }`}
    >
      {icon}
      <span className="truncate">{children}</span>
    </button>
  );
}
