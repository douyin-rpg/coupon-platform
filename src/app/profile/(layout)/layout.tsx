'use client';

import { useAuth } from '@/contexts/auth-context';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import BottomNav from '@/components/bottom-nav';
import Footer from '@/components/footer';

import { HomeIcon, OrderIcon, BackIcon, WalletIcon, FileTextIcon, UserIcon, ShieldIcon, LockIcon, BankIcon, MapPinIcon, LogoutIcon, HeadphoneIcon, ShoppingCartIcon, AnnounceIcon } from '@/components/icons';

type MenuItem = { href: string; label: string; icon: React.ReactNode };
type MenuGroup = { title: string; items: MenuItem[] };

const NAV_ICONS = {
  home: <HomeIcon className="w-4 h-4" />,
  order: <OrderIcon className="w-4 h-4" />,
  redeem: <BackIcon className="w-4 h-4" />,
  withdraw: <WalletIcon className="w-4 h-4" />,
  records: <FileTextIcon className="w-4 h-4" />,
  info: <UserIcon className="w-4 h-4" />,
  verify: <ShieldIcon className="w-4 h-4" />,
  password: <LockIcon className="w-4 h-4" />,
  bank: <BankIcon className="w-4 h-4" />,
  address: <MapPinIcon className="w-4 h-4" />,
  support: <HeadphoneIcon className="w-4 h-4" />,
};

const MENU_GROUPS: MenuGroup[] = [
  {
    title: '账户',
    items: [{ href: '/profile', label: '个人中心', icon: NAV_ICONS.home }],
  },
  {
    title: '交易管理',
    items: [
      { href: '/profile/order', label: '我的订单', icon: NAV_ICONS.order },
      { href: '/profile/back', label: '快捷回兑', icon: NAV_ICONS.redeem },
    ],
  },
  {
    title: '财务中心',
    items: [
      { href: '/profile/finance/withdraw', label: '申请提现', icon: NAV_ICONS.withdraw },
      { href: '/profile/finance/withdrawals', label: '提现记录', icon: NAV_ICONS.records },
      { href: '/profile/finance/transactions', label: '资金明细', icon: NAV_ICONS.records },
    ],
  },
  {
    title: '账户设置',
    items: [
      { href: '/profile/settings/info', label: '个人信息', icon: NAV_ICONS.info },
      { href: '/profile/settings/verify', label: '实名认证', icon: NAV_ICONS.verify },
      { href: '/profile/settings/password', label: '修改密码', icon: NAV_ICONS.password },
      { href: '/profile/settings/bank', label: '收款账户', icon: NAV_ICONS.bank },
      { href: '/profile/settings/address', label: '收货地址', icon: NAV_ICONS.address },
    ],
  },
  {
    title: '帮助与客服',
    items: [{ href: '/support', label: '在线客服', icon: NAV_ICONS.support }],
  },
];

const PRIMARY_TABS = [
  { href: '/profile', label: '概览' },
  { href: '/profile/order', label: '订单' },
  { href: '/profile/back', label: '回兑' },
  { href: '/profile/finance/withdraw', label: '财务' },
  { href: '/profile/settings/info', label: '设置' },
];

const FINANCE_TABS = [
  { href: '/profile/finance/withdraw', label: '申请提现' },
  { href: '/profile/finance/withdrawals', label: '提现记录' },
  { href: '/profile/finance/transactions', label: '资金明细' },
];

const SETTINGS_TABS = [
  { href: '/profile/settings/info', label: '个人信息' },
  { href: '/profile/settings/verify', label: '实名认证' },
  { href: '/profile/settings/password', label: '修改密码' },
  { href: '/profile/settings/bank', label: '收款账户' },
  { href: '/profile/settings/address', label: '收货地址' },
];

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--surface-2)]">
        <span className="text-[13px] text-[var(--ink-3)]">加载中...</span>
      </div>
    );
  }

  if (!user) {
    if (typeof window !== 'undefined') { router.push('/login'); }
    return null;
  }

  const isActive = (href: string) => {
    if (href === '/profile') return pathname === '/profile';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = async () => {
    if (confirm('确定要退出登录吗？')) {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      router.push('/');
    }
  };

  const verified = user.verifyStatus === 'verified';
  const initial = user.username.slice(0, 1).toUpperCase();
  const subTabs = pathname.startsWith('/profile/finance')
    ? FINANCE_TABS
    : pathname.startsWith('/profile/settings')
      ? SETTINGS_TABS
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-2)]">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-40 border-b border-[var(--hairline)] bg-white/95 backdrop-blur">
        <div className="dq-container flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex shrink-0 items-center">
              <Image src="/images/logo.png" alt="抖音电商" width={140} height={40} className="h-7 w-auto" priority />
            </Link>
            <nav className="hidden items-center gap-6 text-[13px] lg:flex">
              <Link href="/" className="flex items-center gap-1.5 text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">
                <HomeIcon className="w-4 h-4" />
                首页
              </Link>
              <Link href="/cart" className="flex items-center gap-1.5 text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">
                <ShoppingCartIcon className="w-4 h-4" />
                购物车
              </Link>
              <Link href="/profile/order" className="text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">我的订单</Link>
              <Link href="/profile/back" className="text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">快捷回兑</Link>
              <Link href="/announcements" className="flex items-center gap-1.5 text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">
                <AnnounceIcon className="w-4 h-4" />
                公告中心
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/profile" className="hidden items-center gap-2 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[11px] font-semibold text-[var(--brand)]">
                {initial}
              </span>
              <span className="max-w-[120px] truncate text-[13px] text-[var(--ink-2)]">{user.username}</span>
            </Link>
            <button onClick={handleLogout} className="dq-btn dq-btn-ghost dq-btn-sm" title="退出登录">
              <LogoutIcon className="w-4 h-4" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </div>
        </div>
      </header>

      {/* 主体 */}
      <div className="dq-container flex-1 py-5 md:py-7">
        <div className="flex items-start gap-5 lg:gap-6">
          {/* 桌面端侧边导航 */}
          <aside className="hidden w-[232px] shrink-0 md:block">
            <div className="dq-card sticky top-[88px] overflow-hidden">
              <div className="flex items-center gap-3 border-b border-[var(--hairline)] px-4 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-sm font-semibold text-[var(--brand)]">
                  {initial}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--ink)]">{user.username}</div>
                  <div className="mt-1">
                    {verified ? (
                      <span className="dq-badge dq-badge-brand">已实名</span>
                    ) : (
                      <span className="dq-badge dq-badge-gray">未实名</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-2 py-2">
                {MENU_GROUPS.map((group) => (
                  <div key={group.title} className="pb-1">
                    <h3 className="px-3 pb-1 pt-2.5 text-[11px] font-medium text-[var(--ink-4)]">{group.title}</h3>
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const active = isActive(item.href);
                        return (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              className={`relative flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[13px] transition-colors ${
                                active
                                  ? 'bg-[var(--brand-soft)] font-medium text-[var(--brand)]'
                                  : 'text-[var(--ink-2)] hover:bg-[var(--surface-3)] hover:text-[var(--brand)]'
                              }`}
                            >
                              {active && (
                                <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--brand)]" />
                              )}
                              <span className={active ? 'text-[var(--brand)]' : 'text-[var(--ink-4)]'}>{item.icon}</span>
                              {item.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="border-t border-[var(--hairline)] px-2 py-2">
                <Link
                  href="/"
                  className="flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[13px] text-[var(--ink-3)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--brand)]"
                >
                  <HomeIcon className="w-4 h-4 text-[var(--ink-4)]" />
                  返回商城首页
                </Link>
              </div>
            </div>
          </aside>

          {/* 内容区 */}
          <main className="min-w-0 flex-1">
            {/* 移动端顶部 Tab */}
            <div className="mb-4 md:hidden">
              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
                {PRIMARY_TABS.map((tab) => {
                  const active = isActive(tab.href);
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${
                        active
                          ? 'bg-[var(--brand)] font-medium text-white'
                          : 'border border-[var(--hairline)] bg-white text-[var(--ink-3)]'
                      }`}
                    >
                      {tab.label}
                    </Link>
                  );
                })}
              </div>
              {subTabs && (
                <div className="mt-2 flex gap-1.5 overflow-x-auto scrollbar-hide">
                  {subTabs.map((tab) => {
                    const active = isActive(tab.href);
                    return (
                      <Link
                        key={tab.href}
                        href={tab.href}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs transition-colors ${
                          active
                            ? 'bg-[var(--brand-soft)] font-medium text-[var(--brand)]'
                            : 'text-[var(--ink-3)]'
                        }`}
                      >
                        {tab.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {children}
          </main>
        </div>
      </div>

      <Footer />
      <BottomNav active="me" />
      <div className="h-14 md:hidden" />
    </div>
  );
}
