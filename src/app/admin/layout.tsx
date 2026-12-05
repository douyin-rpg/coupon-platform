'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AdminNotification } from '@/components/admin-notification';
import {
  CouponIcon, CategoryIcon, ClockIcon, PicIcon, OrderIcon,
  BackIcon, WalletIcon, PeopleIcon, ShieldIcon, KeyIcon,
  EditIcon, AnnounceIcon, SettingsIcon, LinkIcon, StarIcon,
  CreditCardIcon, HomeIcon, HeadphoneIcon
} from '@/components/icons';
import { useEffect, useState } from 'react';
import './admin-theme.css';

interface SidebarItem {
  href: string;
  label: string;
  Icon: (props: { className?: string; filled?: boolean }) => React.ReactElement;
  external?: boolean;
}

interface SidebarGroup {
  label: string;
  items: SidebarItem[];
}

const sidebarGroups: SidebarGroup[] = [
  {
    label: '数据概览',
    items: [
      { href: '/admin/dashboard', label: '数据概览', Icon: HomeIcon },
    ],
  },
  {
    label: '商品管理',
    items: [
      { href: '/admin/coupons', label: '抵扣券管理', Icon: CouponIcon },
      { href: '/admin/categories', label: '分类管理', Icon: CategoryIcon },
      { href: '/admin/sessions', label: '场次管理', Icon: ClockIcon },
      { href: '/admin/banners', label: '轮播图管理', Icon: PicIcon },
    ],
  },
  {
    label: '订单管理',
    items: [
      { href: '/admin/orders', label: '订单列表', Icon: OrderIcon },
      { href: '/admin/redemptions', label: '回兑审核', Icon: BackIcon },
      { href: '/admin/withdrawals', label: '提现审核', Icon: WalletIcon },
      { href: '/admin/transactions', label: '资金明细', Icon: CreditCardIcon },
    ],
  },
  {
    label: '用户管理',
    items: [
      { href: '/admin/users', label: '用户管理', Icon: PeopleIcon },
      { href: '/admin/verify', label: '实名审核', Icon: ShieldIcon },
      { href: '/admin/codes', label: '注册码管理', Icon: KeyIcon },
      { href: '/admin/invite-codes', label: '邀请码管理', Icon: StarIcon },
    ],
  },
  {
    label: '内容管理',
    items: [
      { href: '/admin/articles', label: '文章管理', Icon: EditIcon },
      { href: '/admin/announcements', label: '公告管理', Icon: AnnounceIcon },
    ],
  },
  {
    label: '客户服务',
    items: [
      { href: '/kefu', label: '客服工作台', Icon: HeadphoneIcon, external: true },
    ],
  },
  {
    label: '系统设置',
    items: [
      { href: '/admin/settings', label: '系统设置', Icon: SettingsIcon },
      { href: '/admin/footer-links', label: '页脚链接管理', Icon: LinkIcon },
    ],
  },
];

function SidebarLogo() {
  return (
    <Link href="/admin" className="admin-sidebar-logo">
      <span className="admin-sidebar-mark">惠</span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold leading-tight text-white">惠抢券</span>
        <span className="block truncate text-[10px] leading-tight text-white/45">管理后台</span>
      </span>
    </Link>
  );
}

function SidebarNav({ pathname, unreadSupport }: { pathname: string; unreadSupport: number }) {
  return (
    <nav className="flex-1 overflow-y-auto px-3 pb-6 pt-1">
      {sidebarGroups.map(group => (
        <div key={group.label}>
          <div className="admin-sidebar-group-label">{group.label}</div>
          <div className="space-y-0.5">
            {group.items.map(item => {
              const isActive = pathname === item.href;
              const showSupportBadge =
                (item.href === '/kefu' || item.href === '/admin/support') && unreadSupport > 0;
              const itemClass = `admin-nav-item${isActive ? ' admin-nav-item-active' : ''}`;
              const iconClass = 'h-4 w-4 flex-shrink-0' + (isActive ? ' text-white' : ' text-white/55');

              if (item.external === true) {
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={itemClass}
                  >
                    <item.Icon className={iconClass} />
                    <span className="truncate">{item.label}</span>
                    <span className="admin-nav-tag">新窗</span>
                    {showSupportBadge && (
                      <span className="admin-nav-badge">
                        {unreadSupport > 99 ? '99+' : unreadSupport}
                      </span>
                    )}
                  </a>
                );
              }
              return (
                <Link key={item.href} href={item.href} className={itemClass}>
                  <item.Icon className={iconClass} />
                  <span className="truncate">{item.label}</span>
                  {showSupportBadge && (
                    <span className="admin-nav-badge">
                      {unreadSupport > 99 ? '99+' : unreadSupport}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [unreadSupport, setUnreadSupport] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // 轮询客服未读会话数（角标）
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch('/api/admin/support/unread-count');
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setUnreadSupport(data.count || 0);
      } catch {
        // ignore
      }
    };
    tick();
    const timer = setInterval(tick, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // 路由切换关闭移动端抽屉
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Login page doesn't need sidebar
  if (pathname === '/admin') {
    return <>{children}</>;
  }

  return (
    <div className="admin-scope flex min-h-screen bg-[var(--surface-2)]">
      {/* Sidebar · 桌面 */}
      <aside className="admin-sidebar sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col overflow-y-auto lg:flex">
        <SidebarLogo />
        <SidebarNav pathname={pathname} unreadSupport={unreadSupport} />
      </aside>

      {/* 侧栏 · 移动端抽屉 */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div
            className="absolute inset-0 bg-[rgba(22,24,35,0.45)]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="admin-sidebar absolute left-0 top-0 flex h-full w-[248px] flex-col overflow-y-auto">
            <SidebarLogo />
            <SidebarNav pathname={pathname} unreadSupport={unreadSupport} />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 移动端顶栏 */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[var(--hairline)] bg-white px-4 lg:hidden">
          <button
            type="button"
            aria-label="打开导航"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hairline)] text-[var(--ink-2)]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <span className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--brand)] text-[11px] font-semibold text-white">惠</span>
            <span className="truncate text-[14px] font-semibold text-[var(--ink)]">惠抢券 · 管理后台</span>
          </span>
        </header>

        <main className="min-w-0 flex-1 bg-[var(--surface-2)]">
          <AdminNotification />
          {children}
        </main>
      </div>
    </div>
  );
}
