'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { CheckIcon, ChevronRightIcon, HeadphoneIcon } from '@/components/icons';

const CDN = 'https://lf3-static.bytednsdoc.com/obj/eden-cn/uvpahylwvauhojylt_lm_tvjl/ljhwZthlaukjlkulzlp/douyin-ec';
const CDN2 = 'https://lf3-fe.ecombdstatic.com/obj/ecom-cdn-default/ecom/fe-alliance-home/out//_next/static/media';

const roleCards = [
  {
    name: '境内商家',
    desc: '在抖音开店卖货，带来生意增量',
    icon: `${CDN2}/doudian.7349dac0.png`,
    href: 'https://fxg.jinritemai.com?from=douyinofficial_table&source=dydsgwpcxb',
  },
  {
    name: '即时零售',
    desc: '线上线下联动，即时送达',
    icon: `${CDN2}/kuajing.ca0721db.png`,
    href: 'https://fxg.jinritemai.com/instant-retail?source=oldpcsidebar',
  },
  {
    name: '跨境商家',
    desc: '境外商家在抖音开店卖货',
    icon: `${CDN2}/daren.ae87ee58.png`,
    href: 'https://b.guantou.com?from=douyinofficial_table',
  },
  {
    name: '达人',
    desc: '抖音好物推荐官',
    icon: `${CDN2}/daremcn.b6d7dd6d.png`,
    href: 'https://buyin.douyinec.com/daren?from=douyinofficial_table',
  },
  {
    name: '达人机构',
    desc: 'MCN/招商团长/精选联盟',
    icon: `${CDN2}/fuwushang.7f5973fe.png`,
    href: 'https://buyin.douyinec.com/darenmcn?from=douyinofficial_table',
  },
  {
    name: '服务商',
    desc: '与商家共同构建经营阵地',
    icon: `${CDN2}/doudian.7349dac0.png`,
    href: 'https://partner.jinritemai.com/home?from=douyinofficial_table',
  },
];

export default function InvitePage() {
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentBg, setCurrentBg] = useState(0);
  const [showBgVideo, setShowBgVideo] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // 手机自带浏览器可能强制全屏播放 autoplay 视频，移动端只保留海报图
    const isPhone = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|HuaweiBrowser|HONOR/i.test(navigator.userAgent);
    const mq = window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)');
    const update = () => setShowBgVideo(!isPhone && mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // Background slideshow（沿用字节 CDN 素材）
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentBg(prev => (prev + 1) % 5);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) {
      setError('请输入邀请码');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/invite/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: inviteCode.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        router.push('/');
      } else {
        setError(data.error || '邀请码无效');
      }
    } catch {
      setError('网络错误，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0A1628]">
      {/* 背景轮播（沿用字节 CDN 素材，不改动） */}
      <div className="absolute inset-0">
        {[1, 2, 3, 4, 5].map((num) => (
          <div
            key={num}
            className="absolute inset-0 transition-opacity duration-[1500ms]"
            style={{
              opacity: currentBg % 5 === num - 1 ? 1 : 0,
              backgroundColor: ['#5ac8ff', '#acc9f7', '#7eb6ff', '#b8d4ff', '#8ec5ff'][num - 1],
            }}
          >
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: `url(${CDN}/page1/0${num}.jpg)` }}
            />
            {showBgVideo && currentBg % 5 === num - 1 && (
              <video
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                muted
                playsInline
                autoPlay
                loop
                controls={false}
                disablePictureInPicture
                tabIndex={-1}
                aria-hidden="true"
                poster={`${CDN}/page1/0${num}.jpg`}
              >
                <source src={`${CDN}/page1/0${num}-a.mp4`} type="video/mp4" />
              </video>
            )}
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-[#050E1A]/55 via-[#071527]/25 to-[#050E1A]/80" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        {/* 顶部导航（官网同款） */}
        <header className="dq-container">
          <div className="flex h-[66px] items-center justify-between">
            <Image src="/images/logo.png" alt="抖音电商" width={140} height={40} className="h-7 w-auto md:h-8" unoptimized priority />
            <div className="hidden items-center gap-8 lg:flex">
              <a href="https://www.douyinec.com/" target="_blank" rel="noopener noreferrer" className="dq-nav-link">首页</a>
              <a href="https://fxg.jinritemai.com?from=douyinofficial_table&source=dydsgwpcxb" target="_blank" rel="noopener noreferrer" className="dq-nav-link">商家入驻</a>
              <a href="https://buyin.douyinec.com/daren?from=douyinofficial_table" target="_blank" rel="noopener noreferrer" className="dq-nav-link">达人入驻</a>
              <a href="https://buyin.douyinec.com/darenmcn?from=douyinofficial_table" target="_blank" rel="noopener noreferrer" className="dq-nav-link">机构入驻</a>
            </div>
            <a
              href="https://fxg.jinritemai.com?from=douyinofficial_table&source=dydsgwpcxb"
              target="_blank"
              rel="noopener noreferrer"
              className="dq-btn dq-btn-primary dq-btn-nav"
            >
              商家入驻
            </a>
          </div>
        </header>

        {/* 主体：标题 + 邀请码验证卡 */}
        <main className="dq-container flex flex-1 flex-col items-center justify-center py-8 text-center">
          <h1
            className="max-w-4xl text-[26px] font-semibold leading-[1.25] tracking-wide text-white sm:text-[34px] lg:text-[44px]"
            style={{ textShadow: '0 2px 20px rgba(0,0,0,0.35)' }}
          >
            加入抖音电商，激发兴趣 引领增长
          </h1>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 lg:gap-x-10">
            {['抖音超6亿日活', '全面购物场景', '一站式全链经营'].map((text) => (
              <span key={text} className="flex items-center gap-1.5 text-xs text-white/85 lg:text-sm">
                <CheckIcon className="h-3.5 w-3.5 text-white" />
                {text}
              </span>
            ))}
          </div>

          {/* 邀请码验证白卡（官网卡片语言） */}
          <div className={`mt-8 w-full max-w-md ${error ? 'invite-shake' : ''}`}>
            <div className="rounded-2xl border border-[var(--hairline)] bg-white p-6 text-left shadow-[0_16px_48px_rgba(6,14,26,0.35)] md:p-7">
              <h2 className="text-xl font-semibold text-[var(--ink)]">邀请码验证</h2>
              <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">平台为邀请制，首次访问请填写邀请码后进入</p>

              <form onSubmit={handleSubmit} className="mt-5">
                <label htmlFor="invite-code" className="dq-label">邀请码</label>
                <input
                  id="invite-code"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => { setInviteCode(e.target.value); setError(''); }}
                  placeholder="请输入邀请码"
                  autoComplete="off"
                  className="dq-input mt-2"
                />
                {error && <p className="mt-2 text-xs text-[var(--price)]">{error}</p>}
                <button type="submit" disabled={loading} className="dq-btn dq-btn-primary dq-btn-lg mt-4 w-full">
                  {loading ? '验证中...' : '确认并进入'}
                </button>
              </form>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-3 text-xs text-[var(--ink-4)]">
                <a href="/support" className="flex items-center gap-1 hover:text-[var(--brand)]">
                  <HeadphoneIcon className="h-3.5 w-3.5" />
                  没有邀请码？联系客服
                </a>
                <span>邀请码在平台给您发送的邀请函内查看</span>
              </div>
            </div>
          </div>
        </main>

        {/* 底部角色卡（官网入口卡语言） */}
        <section className="dq-container pb-10">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {roleCards.map((item, index) => {
              const isFeatured = index === 0;
              return (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group relative flex min-h-[140px] flex-col overflow-hidden rounded-t-xl border p-4 transition-all duration-200 ${
                    isFeatured
                      ? 'border-transparent text-white'
                      : 'border-white/15 bg-white/[0.09] text-white hover:border-white/25 hover:bg-white/[0.15]'
                  }`}
                  style={isFeatured ? { background: 'var(--brand-grad)', boxShadow: 'var(--shadow-brand-inset)' } : undefined}
                >
                  <div className="flex items-start gap-2.5">
                    <Image src={item.icon} alt={item.name} width={36} height={36} className="h-9 w-9 flex-shrink-0 object-contain transition-transform duration-200 group-hover:scale-110" unoptimized />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{item.name}</div>
                      <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/55">{item.desc}</div>
                    </div>
                  </div>
                  <span className={`mt-auto inline-flex h-[30px] items-center gap-0.5 self-start rounded-[8px] px-3 text-xs font-medium transition-colors ${isFeatured ? 'bg-white text-[var(--brand)]' : 'border border-white/35 bg-white/5 text-white hover:bg-white/15'}`}>
                    立即入驻
                    <ChevronRightIcon className="h-3 w-3" />
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
