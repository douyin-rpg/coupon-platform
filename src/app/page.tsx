'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import UserAvatar from '@/components/user-avatar';
import Image from 'next/image';
import { useAuth } from '@/contexts/auth-context';
import { getBeijingTime, getBeijingMinutes } from '@/lib/utils';

import BottomNav from '@/components/bottom-nav';
import Footer from '@/components/footer';
import GrabNotification from '@/components/grab-notification';

interface Banner { id: string; image_url: string; title: string; link_url: string; }
interface Category { id: string; name: string; icon: string; }
interface Session { id: string; name: string; start_time: string; end_time: string; is_active: boolean; }
interface Coupon { id: string; name: string; price: number; image_url: string; remaining_quantity: number; total_quantity: number; session_id: string; category_id: string; description: string; }
interface Article { id: string; title: string; created_at: string; }

import { SearchIcon, ChevronRightIcon, AnnounceIcon, CouponIcon, CheckIcon, StreamIcon, GoldIcon, ShoppingBagIcon, InfoIcon, FlashIcon, HeadphoneIcon } from '@/components/icons';

const categoryIconMap: Record<string, React.FC<{ className?: string }>> = {
  '抖音电商': CouponIcon,
  '抖音商城': ShoppingBagIcon,
  '抖+商城': FlashIcon,
  // 兼容历史分类命名
  '官方抵扣券': CouponIcon,
  '主播抵扣券': StreamIcon,
  '商品抵扣券': ShoppingBagIcon,
  '黄金实物': GoldIcon,
  '抵扣券说明': InfoIcon,
};

/** 首页六个入驻入口（文案沿用官网，素材沿用字节 CDN） */
const ENTRY_CARDS = [
  { name: '境内商家', desc: '在抖音开店卖货，带来生意增量', icon: 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media/doudian.7349dac0.png', href: 'https://fxg.jinritemai.com?from=douyinofficial_table&source=dydsgwpcxb' },
  { name: '即时零售', desc: '线上线下联动，即时送达', icon: 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media/kuajing.ca0721db.png', href: 'https://fxg.jinritemai.com/instant-retail?source=oldpcsidebar' },
  { name: '跨境商家', desc: '境外商家在抖音开店卖货', icon: 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media/daren.ae87ee58.png', href: 'https://b.guantou.com?from=douyinofficial_table' },
  { name: '达人', desc: '抖音好物推荐官', icon: 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media/daremcn.b6d7dd6d.png', href: 'https://buyin.douyinec.com/daren?from=douyinofficial_table' },
  { name: '达人机构', desc: 'MCN/招商团长/精选联盟', icon: 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media/doudian.7349dac0.png', href: 'https://buyin.douyinec.com/darenmcn?from=douyinofficial_table' },
  { name: '服务商', desc: '与商家共同构建经营阵地', icon: 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media/kuajing.ca0721db.png', href: 'https://partner.jinritemai.com/home?from=douyinofficial_table' },
];

/** Hero 背景轮播素材（沿用字节 CDN，不改动） */
const HERO_SLIDES = [
  { bg: '#5ac8ff', img: '01' },
  { bg: '#acc9f7', img: '02' },
  { bg: '#7eb6ff', img: '03' },
  { bg: '#b8d4ff', img: '04' },
  { bg: '#8ec5ff', img: '05' },
];
const HERO_CDN = 'https://lf3-static.bytednsdoc.com/obj/eden-cn/uvpahylwvauhojylt_lm_tvjl/ljhwZthlaukjlkulzlp/douyin-ec/page1';

/** 右侧浮动快捷导航（官网同款形态） */
const QUICK_NAV = [
  { label: '快速抢券', href: '#coupons', icon: FlashIcon, external: false },
  { label: '我的订单', href: '/profile/order', icon: ShoppingBagIcon, external: false },
  { label: '在线客服', href: '/support', icon: HeadphoneIcon, external: false },
  { label: '公告中心', href: '/announcements', icon: AnnounceIcon, external: false },
];

export default function HomePage() {
  const { user } = useAuth();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [showHeroVideo, setShowHeroVideo] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [currentBanner, setCurrentBanner] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [articles, setArticles] = useState<Article[]>([]);
  const [currentAnnounceIdx, setCurrentAnnounceIdx] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // 手机自带浏览器（荣耀/华为等）会对 autoplay 视频强制全屏播放，移动端禁用背景视频，只用海报图
    const isPhone = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|HuaweiBrowser|HONOR/i.test(navigator.userAgent);
    const mq = window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)');
    const update = () => setShowHeroVideo(!isPhone && mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    fetch('/api/banners').then(r => r.json()).then(d => setBanners(d.banners || [])).catch(() => {});
    fetch('/api/categories').then(r => r.json()).then(d => setCategories(d.categories || [])).catch(() => {});
    fetch('/api/sessions').then(r => r.json()).then(d => setSessions(d.sessions || [])).catch(() => {});
    fetch('/api/articles?limit=5').then(r => r.json()).then(d => setArticles(d.articles || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedCategory) params.set('categoryId', selectedCategory);
    fetch(`/api/coupons?${params}`).then(r => r.json()).then(d => setCoupons(d.coupons || [])).catch(() => {});
  }, [selectedCategory]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => setCurrentBanner(prev => (prev + 1) % banners.length), 4000);
    return () => clearInterval(timer);
  }, [banners.length]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (articles.length <= 1) return;
    const timer = setInterval(() => setCurrentAnnounceIdx(prev => (prev + 1) % articles.length), 5000);
    return () => clearInterval(timer);
  }, [articles.length]);

  const getSessionStatus = useCallback((session: Session): 'active' | 'upcoming' | 'ended' => {
    const curMin = getBeijingMinutes(new Date(now));
    const [sh, sm] = session.start_time.split(':').map(Number);
    const [eh, em] = session.end_time.split(':').map(Number);
    const s = sh * 60 + sm;
    const e = eh * 60 + em;
    if (curMin >= s && curMin < e) return 'active';
    if (curMin < s) return 'upcoming';
    return 'ended';
  }, [now]);

  const getCountdown = useCallback((session: Session): string | null => {
    const bt = getBeijingTime(new Date(now));
    const curMin = bt.hours * 60 + bt.minutes;
    const curSec = bt.seconds;
    const [sh, sm] = session.start_time.split(':').map(Number);
    const [eh, em] = session.end_time.split(':').map(Number);
    const s = sh * 60 + sm;
    const e = eh * 60 + em;
    let target: number;
    if (curMin >= s && curMin < e) {
      target = (e - curMin) * 60 - curSec;
    } else if (curMin < s) {
      target = (s - curMin) * 60 - curSec;
    } else {
      return null;
    }
    const h = Math.floor(target / 3600);
    const m = Math.floor((target % 3600) / 60);
    const sec = target % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }, [now]);

  const activeSession = sessions.find(s => getSessionStatus(s) === 'active');
  const nextSession = sessions.find(s => getSessionStatus(s) === 'upcoming');
  const canGrab = !!activeSession;
  const filteredCoupons = coupons.filter(c => !searchQuery || c.name.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="min-h-screen bg-[var(--surface-2)]">
      {/* ==================== Hero（官网同款结构：导航 / 标题 / 六个入口卡） ==================== */}
      <section className="relative overflow-hidden bg-[#0A1628]">
        {/* 背景轮播（素材沿用字节 CDN，不改动） */}
        <div className="absolute inset-0">
          {HERO_SLIDES.map((slide, i) => (
            <div
              key={slide.img}
              className="absolute inset-0 transition-opacity duration-[1500ms]"
              style={{ opacity: currentBanner % HERO_SLIDES.length === i ? 1 : 0, backgroundColor: slide.bg }}
            >
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: `url(${HERO_CDN}/${slide.img}.jpg)` }}
              />
              {showHeroVideo && currentBanner % HERO_SLIDES.length === i && (
                <video
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                  muted
                  playsInline
                  autoPlay
                  loop
                  controls={false}
                  disablePictureInPicture
                  tabIndex={-1}
                  aria-hidden="true"
                  poster={`${HERO_CDN}/${slide.img}.jpg`}
                >
                  <source src={`${HERO_CDN}/${slide.img}-a.mp4`} type="video/mp4" />
                </video>
              )}
            </div>
          ))}
          <div className="absolute inset-0 bg-gradient-to-b from-[#050E1A]/55 via-[#071527]/25 to-[#050E1A]/80" />
        </div>

        {/* 右侧浮动快捷导航（桌面端，官网同款形态） */}
        <aside className="fixed right-0 top-1/2 z-40 hidden w-16 -translate-y-1/2 flex-col items-center rounded-l-xl bg-[var(--brand)] py-2 shadow-[0_8px_24px_rgba(25,102,255,0.35)] min-[1360px]:flex">
          {QUICK_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className="flex w-14 flex-col items-center gap-1 rounded-lg px-1 py-2.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Icon className="h-4 w-4" />
                <span className="text-[11px] leading-tight">{item.label}</span>
              </Link>
            );
          })}
        </aside>

        <div className="dq-container relative z-10 flex min-h-[620px] flex-col lg:min-h-[880px]">
          {/* ---------- 顶部导航 ---------- */}
          <header className="flex h-[66px] items-center justify-between">
            <Link href="/" className="flex items-center">
              <Image src="/images/logo.png" alt="抖音电商" width={140} height={40} className="h-7 w-auto md:h-8" unoptimized priority />
            </Link>

            <nav className="hidden items-center gap-8 lg:flex">
              <Link href="/" className="dq-nav-link dq-nav-link-active relative after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:w-full after:rounded-full after:bg-white">首页</Link>
              <Link href="/cart" className="dq-nav-link">购物车</Link>
              <Link href="/profile/order" className="dq-nav-link">我的订单</Link>
              <Link href="/support" className="dq-nav-link">
                <HeadphoneIcon className="h-3.5 w-3.5" />
                在线客服
              </Link>
              <Link href="/announcements" className="dq-nav-link">公告中心</Link>
            </nav>

            <div className="flex items-center gap-3">
              <Link href="/announcements" className="flex items-center text-white/70 transition-colors hover:text-white lg:hidden">
                <AnnounceIcon className="h-5 w-5" />
              </Link>
              {user ? (
                <Link href="/profile" className="dq-glass flex items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-white transition-colors hover:bg-white/15">
                  <UserAvatar avatar={user.avatar} username={user.username} size={24} className="ring-white/30" />
                  <span className="max-w-[120px] truncate text-xs">{user.username}</span>
                </Link>
              ) : (
                <>
                  <Link href="/login" className="dq-btn dq-btn-primary dq-btn-nav">登录</Link>
                  <Link href="/register" className="hidden text-xs text-white/75 transition-colors hover:text-white sm:inline">注册</Link>
                </>
              )}
            </div>
          </header>

          {/* ---------- 标题区 ---------- */}
          <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <h1
              className="max-w-4xl text-[28px] font-semibold leading-[1.25] tracking-wide text-white sm:text-[38px] lg:text-[48px]"
              style={{ textShadow: '0 2px 20px rgba(0,0,0,0.35)' }}
            >
              加入抖音电商，激发兴趣 引领增长
            </h1>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 lg:gap-x-10">
              {['抖音超6亿日活', '全面购物场景', '一站式全链经营'].map((text) => (
                <span key={text} className="flex items-center gap-1.5 text-xs text-white/85 lg:text-sm">
                  <CheckIcon className="h-3.5 w-3.5 text-white" />
                  {text}
                </span>
              ))}
            </div>

            {/* 抢购倒计时（磨砂玻璃胶囊，官网玻璃卡语言） */}
            {activeSession && (
              <div className="dq-glass mt-7 flex items-center gap-3 rounded-full px-5 py-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22CEE0] opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22CEE0]" />
                </span>
                <span className="text-xs text-white/85">抢购中 · {activeSession.name}</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-white">{getCountdown(activeSession)}</span>
              </div>
            )}
            {!activeSession && nextSession && (
              <div className="dq-glass mt-7 flex items-center gap-3 rounded-full px-5 py-2">
                <span className="h-2 w-2 rounded-full bg-[#FFB020]" />
                <span className="text-xs text-white/85">{nextSession.name} 即将开始</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-white">{getCountdown(nextSession)}</span>
              </div>
            )}
            {!activeSession && !nextSession && (
              <div className="dq-glass mt-7 rounded-full px-5 py-2 text-xs text-white/75">当前非活动时间，请在活动时间内抢购抵扣券</div>
            )}
          </div>

          {/* ---------- 六个入驻入口卡（官网底部卡片形态） ---------- */}
          <div className="grid w-full grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {ENTRY_CARDS.map((item, index) => {
              const isFeatured = index === 0;
              return (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group relative flex min-h-[150px] flex-col overflow-hidden rounded-t-xl border p-4 transition-all duration-200 ${
                    isFeatured
                      ? 'border-transparent text-white'
                      : 'border-white/15 bg-white/[0.09] text-white backdrop-blur-[2px] hover:border-white/25 hover:bg-white/[0.15]'
                  }`}
                  style={isFeatured ? { background: 'var(--brand-grad)', boxShadow: 'var(--shadow-brand-inset)' } : undefined}
                >
                  {isFeatured && (
                    <span className="pointer-events-none absolute -right-1 top-0 select-none text-[44px] font-bold leading-none text-white/20">01</span>
                  )}
                  <div className="flex items-start gap-2.5">
                    <Image src={item.icon} alt={item.name} width={36} height={36} className="h-9 w-9 flex-shrink-0 object-contain transition-transform duration-200 group-hover:scale-110" unoptimized />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{item.name}</div>
                      <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/55">{item.desc}</div>
                    </div>
                  </div>
                  <span
                    className={`mt-auto inline-flex h-[30px] w-[105px] items-center justify-center self-start rounded-[8px] text-xs font-medium transition-colors ${
                      isFeatured ? 'bg-white text-[var(--brand)]' : 'border border-white/35 bg-white/5 text-white hover:bg-white/15'
                    }`}
                  >
                    立即入驻
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== 主内容区 ==================== */}
      <section id="coupons" className="bg-[var(--section-grad)] pb-24 pt-4 md:pb-12">
        <div className="dq-container">
          {/* 公告条 */}
          {articles.length > 0 && (
            <Link href="/announcements" className="dq-card dq-card-hover mt-1 flex items-center gap-3 px-4 py-3">
              <span className="dq-badge dq-badge-brand flex-shrink-0">
                <AnnounceIcon className="h-3 w-3" />
                公告
              </span>
              <span className="relative h-5 flex-1 overflow-hidden">
                <span
                  className="absolute inset-0 flex items-center transition-transform duration-500"
                  style={{ transform: `translateY(-${currentAnnounceIdx * 100}%)` }}
                >
                  {articles.map((a) => (
                    <span key={a.id} className="flex h-5 w-full flex-shrink-0 items-center">
                      <span className="truncate text-[13px] text-[var(--ink-2)]">{a.title}</span>
                    </span>
                  ))}
                </span>
              </span>
              <span className="flex flex-shrink-0 items-center gap-0.5 text-xs text-[var(--ink-4)] hover:text-[var(--brand)]">
                更多
                <ChevronRightIcon className="h-3.5 w-3.5" />
              </span>
            </Link>
          )}

          {/* 抢购进行中提示条 */}
          {activeSession && (
            <div className="dq-card mt-3 hidden items-center justify-between gap-3 px-4 py-2.5 lg:flex">
              <div className="flex min-w-0 items-center gap-2">
                <span className="dq-badge dq-badge-red flex-shrink-0">抢购中</span>
                <span className="truncate text-[13px] text-[var(--ink-2)]">{activeSession.name}</span>
                <span className="hidden text-xs text-[var(--ink-4)] sm:inline">
                  {activeSession.start_time}-{activeSession.end_time}
                </span>
              </div>
              <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--brand)]">
                {getCountdown(activeSession)} 后结束
              </span>
            </div>
          )}

          <div className="mt-4 flex gap-5">
            {/* ---------- 桌面左侧栏 ---------- */}
            <aside className="hidden w-[240px] flex-shrink-0 space-y-3 lg:block">
              <div className="dq-card p-4">
                <h3 className="dq-card-title mb-3">分类筛选</h3>
                <div className="space-y-1">
                  <button
                    onClick={() => setSelectedCategory('')}
                    className={`flex h-10 w-full items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors ${
                      !selectedCategory
                        ? 'bg-[var(--brand)] text-white shadow-[0_6px_16px_rgba(25,102,255,0.25)]'
                        : 'text-[var(--ink-2)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    <CouponIcon className="h-4 w-4" />
                    全部券
                  </button>
                  {categories.map((cat) => {
                    const IconComponent = categoryIconMap[cat.name];
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setSelectedCategory(selectedCategory === cat.id ? '' : cat.id)}
                        className={`flex h-10 w-full items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors ${
                          selectedCategory === cat.id
                            ? 'bg-[var(--brand)] text-white shadow-[0_6px_16px_rgba(25,102,255,0.25)]'
                            : 'text-[var(--ink-2)] hover:bg-[var(--surface-3)]'
                        }`}
                      >
                        {IconComponent ? <IconComponent className="h-4 w-4" /> : <span>{cat.icon}</span>}
                        <span className="truncate">{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="dq-card p-4">
                <h3 className="dq-card-title mb-3">抢购场次</h3>
                <div className="space-y-1.5">
                  {sessions.map((session) => {
                    const status = getSessionStatus(session);
                    const countdown = getCountdown(session);
                    return (
                      <div key={session.id} className="rounded-lg bg-[var(--surface-3)] px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink)]">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                status === 'active' ? 'bg-[#22CEE0]' : status === 'upcoming' ? 'bg-[#FFB020]' : 'bg-[#C9CFD8]'
                              }`}
                            />
                            {session.name}
                          </span>
                          <span className="text-xs text-[var(--ink-4)]">{session.start_time}-{session.end_time}</span>
                        </div>
                        {countdown && status === 'active' && (
                          <div className="mt-1 font-mono text-xs tabular-nums text-[var(--brand)]">{countdown} 后结束</div>
                        )}
                        {status === 'upcoming' && countdown && (
                          <div className="mt-1 font-mono text-xs tabular-nums text-[#E08A00]">即将开始</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* ---------- 右侧券区 ---------- */}
            <div className="min-w-0 flex-1">
              {/* 移动端分类 / 场次 / 搜索 */}
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1 scrollbar-hide lg:hidden">
                <button
                  onClick={() => setSelectedCategory('')}
                  className={`flex h-8 flex-shrink-0 items-center gap-1 rounded-full px-4 text-xs font-medium transition-colors ${
                    !selectedCategory ? 'bg-[var(--brand)] text-white' : 'bg-white text-[var(--ink-2)] shadow-[var(--shadow-1)]'
                  }`}
                >
                  <CouponIcon className="h-3.5 w-3.5" />
                  全部
                </button>
                {categories.map((cat) => {
                  const IconComponent = categoryIconMap[cat.name];
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(selectedCategory === cat.id ? '' : cat.id)}
                      className={`flex h-8 flex-shrink-0 items-center gap-1 rounded-full px-4 text-xs font-medium transition-colors ${
                        selectedCategory === cat.id ? 'bg-[var(--brand)] text-white' : 'bg-white text-[var(--ink-2)] shadow-[var(--shadow-1)]'
                      }`}
                    >
                      {IconComponent ? <IconComponent className="h-3.5 w-3.5" /> : <span>{cat.icon}</span>}
                      {cat.name}
                    </button>
                  );
                })}
              </div>

              {activeSession ? (
                <div className="mb-3 flex items-center justify-between rounded-lg border border-[var(--hairline)] bg-[var(--brand-soft)] px-4 py-2.5 lg:hidden">
                  <span className="flex items-center gap-2 text-xs text-[var(--brand)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#22CEE0]" />
                    抢购中 · {activeSession.name}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[var(--brand)]">{getCountdown(activeSession)}</span>
                </div>
              ) : (
                <div className="mb-3 rounded-lg border border-[var(--hairline)] bg-white px-4 py-2.5 text-center text-xs text-[var(--ink-3)] lg:hidden">
                  当前非活动时间，请在活动时间内抢购抵扣券
                </div>
              )}

              <div className="relative mb-3 md:hidden">
                <input
                  type="text"
                  placeholder="搜索抵扣券..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="dq-input dq-input-sm"
                />
                <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-4)]" />
              </div>

              {/* 工具栏 */}
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--ink)]">限时抢购</h2>
                  <p className="mt-0.5 text-xs text-[var(--ink-3)]">按场次开抢 · 先到先得</p>
                </div>
                <div className="relative hidden w-60 md:block">
                  <input
                    type="text"
                    placeholder="搜索抵扣券..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="dq-input dq-input-sm"
                  />
                  <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-4)]" />
                </div>
              </div>

              {/* 券网格 */}
              {filteredCoupons.length === 0 ? (
                <div className="dq-card flex flex-col items-center justify-center py-20">
                  <CouponIcon className="mb-4 h-14 w-14 text-[var(--ink-4)]/50" />
                  <p className="text-[13px] text-[var(--ink-4)]">暂无抵扣券</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-4">
                  {filteredCoupons.map((coupon) => (
                    <Link key={coupon.id} href={`/coupon/${coupon.id}`} className="dq-card dq-card-hover group overflow-hidden">
                      <div className="relative aspect-square overflow-hidden bg-[var(--surface-2)]">
                        <Image
                          src={coupon.image_url}
                          alt={coupon.name}
                          fill
                          sizes="(max-width: 768px) 50vw, 25vw"
                          loading="lazy"
                          className="object-contain transition-transform duration-500 group-hover:scale-105"
                        />
                        <span className="absolute bottom-2 left-2 rounded-md bg-white/95 px-2 py-0.5 text-[13px] font-bold tabular-nums text-[var(--price)] shadow-sm">
                          ¥{coupon.price.toLocaleString()}
                        </span>
                        {coupon.remaining_quantity === 0 && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <span className="dq-badge dq-badge-dark dq-badge-lg">已售罄</span>
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <h3 className="line-clamp-2 min-h-[2.6em] text-[13px] font-medium leading-snug text-[var(--ink)] md:text-sm">
                          {coupon.name}
                        </h3>
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[var(--price)]">库存 99+</span>
                          <span className="text-[var(--ink-4)]">已抢 999+</span>
                        </div>
                        {canGrab && coupon.remaining_quantity > 0 ? (
                          <div className="dq-btn dq-btn-primary dq-btn-sm mt-2 w-full">立即抢购</div>
                        ) : coupon.remaining_quantity > 0 ? (
                          <div className="dq-btn dq-btn-soft dq-btn-sm mt-2 w-full cursor-not-allowed">非活动时间</div>
                        ) : null}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <Footer />
      <BottomNav active="mall" />
      <GrabNotification isActive={canGrab} couponNames={coupons.map((c) => c.name)} />
    </div>
  );
}






