'use client';

import { useAuth } from '@/contexts/auth-context';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import RedPacketBanner from '@/components/red-packet-banner';
import { PageHeader } from '@/components/profile/ui';
import {
  AlertIcon,
  AnnounceIcon,
  BackIcon,
  BankIcon,
  ChevronRightIcon,
  FileTextIcon,
  HeadphoneIcon,
  LockIcon,
  LogoutIcon,
  MapPinIcon,
  OrderIcon,
  SettingsIcon,
  ShieldIcon,
  StarIcon,
  UserIcon,
  WalletIcon,
} from '@/components/icons';

interface Article { id: string; title: string; }

const ENTRY_LIST = [
  { href: '/profile/order', label: '我的订单', desc: '查看已抢购优惠券与核销码', icon: OrderIcon },
  { href: '/profile/back', label: '快捷回兑', desc: '提交待使用券申请回收', icon: BackIcon },
  { href: '/profile/finance/withdraw', label: '财务中心', desc: '提现申请、提现记录与资金明细', icon: WalletIcon },
  { href: '/profile/settings/info', label: '账户设置', desc: '实名认证、密码、收款账户与地址', icon: SettingsIcon },
];

const SHORTCUT_LIST = [
  { href: '/profile/order?status=pending_use', label: '待使用券', icon: OrderIcon },
  { href: '/profile/finance/withdrawals', label: '提现记录', icon: FileTextIcon },
  { href: '/profile/finance/transactions', label: '资金明细', icon: WalletIcon },
  { href: '/profile/settings/verify', label: '实名认证', icon: ShieldIcon },
  { href: '/profile/settings/bank', label: '收款账户', icon: BankIcon },
  { href: '/profile/settings/address', label: '收货地址', icon: MapPinIcon },
  { href: '/profile/settings/password', label: '修改密码', icon: LockIcon },
  { href: '/support', label: '在线客服', icon: HeadphoneIcon },
];

export default function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loggingOut, setLoggingOut] = useState(false);

  // Refresh user data (especially balance) when page is shown
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      logout();
      window.location.href = '/';
    } catch {
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    fetch('/api/articles?limit=3')
      .then(res => res.json())
      .then(data => { if (data.articles) setArticles(data.articles); })
      .catch(() => {});
  }, []);

  if (!user) return null;

  const verified = user.verifyStatus === 'verified';
  const pending = user.verifyStatus === 'pending';
  const initial = user.username.charAt(0).toUpperCase();

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <PageHeader
        breadcrumb={[{ label: '首页', href: '/' }, { label: '个人中心' }]}
        title="个人中心"
        description="管理您的账户资料、订单、回兑与资金"
        actions={
          <span className="dq-badge dq-badge-brand">信用分 {user.creditScore ?? 500}</span>
        }
      />

      {/* 账户卡 */}
      <section className="dq-card p-5 md:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-xl font-semibold text-[var(--brand)] md:h-16 md:w-16">
              {initial}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-lg font-semibold text-[var(--ink)]">{user.username}</span>
                {verified ? (
                  <span className="dq-badge dq-badge-brand">
                    <StarIcon className="w-3 h-3" />
                    已实名认证
                  </span>
                ) : pending ? (
                  <span className="dq-badge dq-badge-gray">认证审核中</span>
                ) : user.verifyStatus === 'rejected' ? (
                  <span className="dq-badge dq-badge-red">认证被拒</span>
                ) : (
                  <span className="dq-badge dq-badge-gray">
                    <AlertIcon className="w-3 h-3" />
                    未实名认证
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">真实姓名：{user.realName || '-'}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/profile/settings/info" className="dq-btn dq-btn-outline dq-btn-sm">账户资料</Link>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="dq-btn dq-btn-ghost dq-btn-sm"
            >
              <LogoutIcon className="w-4 h-4 text-[var(--price)]" />
              <span className="text-[var(--price)]">{loggingOut ? '退出中' : '退出登录'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 余额卡 */}
      <section className="dq-card p-5 md:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="flex items-center gap-1.5 text-[13px] text-[var(--ink-3)]">
              <WalletIcon className="w-4 h-4 text-[var(--brand)]" />
              账户余额
            </span>
            <p className={`mt-2 font-semibold leading-none tabular-nums text-[var(--brand)] ${verified ? 'text-[32px]' : 'text-xl'}`}>
              {verified ? `¥${user.balance?.toFixed(2) || '0.00'}` : '完成认证后查看'}
            </p>
            <p className="mt-2 text-xs text-[var(--ink-4)]">
              {verified ? '余额可用于抢购优惠券，回兑成功后返还至账户余额' : '完成实名认证后即可查看余额、抢购优惠券并申请提现'}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href="/profile/finance/withdraw" className="dq-btn dq-btn-primary">提现</Link>
            <Link href="/profile/finance/transactions" className="dq-btn dq-btn-outline">资金明细</Link>
          </div>
        </div>
      </section>

      {/* 活动横幅 */}
      <RedPacketBanner />

      {/* 功能入口网格 */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ENTRY_LIST.map((entry) => {
          const Icon = entry.icon;
          return (
            <Link
              key={entry.href}
              href={entry.href}
              className="dq-card dq-card-hover flex items-center gap-3 p-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--ink)]">{entry.label}</span>
                <span className="mt-0.5 block truncate text-xs text-[var(--ink-4)]">{entry.desc}</span>
              </span>
            </Link>
          );
        })}
      </section>

      {/* 常用功能 */}
      <section className="dq-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-3.5">
          <h2 className="dq-card-title">常用功能</h2>
          <span className="text-xs text-[var(--ink-4)]">快捷直达</span>
        </div>
        <div className="grid grid-cols-1 gap-px bg-[#EEF2F7] sm:grid-cols-2">
          {SHORTCUT_LIST.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 bg-white px-5 py-3 text-[13px] text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-3)]"
              >
                <Icon className="w-4 h-4 text-[var(--ink-4)]" />
                <span className="flex-1">{item.label}</span>
                <ChevronRightIcon className="w-4 h-4 text-[var(--ink-4)]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* 平台公告 */}
      {articles.length > 0 && (
        <section className="dq-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-3.5">
            <h2 className="dq-card-title flex items-center gap-1.5">
              <AnnounceIcon className="w-4 h-4 text-[var(--brand)]" />
              平台公告
            </h2>
            <Link href="/announcements" className="text-xs text-[var(--brand)] hover:underline">查看更多</Link>
          </div>
          <div className="divide-y divide-[#EEF2F7]">
            {articles.map(a => (
              <Link
                key={a.id}
                href={`/announcements/${a.id}`}
                className="flex items-center gap-3 px-5 py-3 text-[13px] text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-3)]"
              >
                <span className="h-1 w-1 shrink-0 rounded-full bg-[var(--brand)]" />
                <span className="flex-1 truncate">{a.title}</span>
                <ChevronRightIcon className="w-4 h-4 shrink-0 text-[var(--ink-4)]" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 未实名提示 */}
      {!verified && !pending && (
        <section className="rounded-[12px] border border-[var(--brand)]/20 bg-[var(--brand-soft)] p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[var(--brand)]">
              <UserIcon className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--ink)]">您尚未完成实名认证</p>
              <p className="mt-1 text-[13px] text-[var(--ink-3)]">完成实名认证后才能查看余额和抢购优惠券</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/profile/settings/verify" className="dq-btn dq-btn-primary dq-btn-sm">去认证</Link>
                <Link href="/profile/settings/bank" className="dq-btn dq-btn-outline dq-btn-sm">绑定收款</Link>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
