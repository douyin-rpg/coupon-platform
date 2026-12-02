'use client';

import { useEffect, useState } from 'react';
import {
  CouponIcon, CategoryIcon, ClockIcon, PeopleIcon,
  OrderIcon, BackIcon, WalletIcon, PicIcon
} from '@/components/icons';

interface DashboardStats {
  coupons: number;
  categories: number;
  users: number;
  orders: number;
  redemptions: number;
  withdrawals: number;
  banners: number;
  sessions: number;
  totalBalance: number;
  todayUsers: number;
  yesterdayUsers: number;
  todayTransactions: number;
  yesterdayTransactions: number;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const res = await fetch('/api/admin/dashboard');
      if (res.status === 401) {
        window.location.href = '/admin';
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-page flex min-h-[400px] items-center justify-center">
        <p className="text-[13px] text-[var(--ink-3)]">加载中...</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="admin-page flex min-h-[400px] items-center justify-center">
        <p className="text-[13px] text-[var(--ink-3)]">加载失败</p>
      </div>
    );
  }

  const statCards = [
    { label: '商品总数', value: stats.coupons, icon: CouponIcon },
    { label: '商品分类', value: stats.categories, icon: CategoryIcon },
    { label: '会员总数', value: stats.users, icon: PeopleIcon },
    { label: '订单总数', value: stats.orders, icon: OrderIcon },
    { label: '回兑申请', value: stats.redemptions, icon: BackIcon },
    { label: '提现申请', value: stats.withdrawals, icon: WalletIcon },
    { label: '场次总数', value: stats.sessions, icon: ClockIcon },
    { label: '轮播图', value: stats.banners, icon: PicIcon },
  ];

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">数据概览</h1>
          <p className="admin-page-sub">平台运营数据实时统计</p>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="dq-card p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                <card.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] text-[var(--ink-3)]">{card.label}</p>
                <p className="mt-0.5 text-[26px] font-semibold leading-none tabular-nums text-[var(--ink)]">{card.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 账户余额 */}
      <div className="dq-card mb-6 flex flex-wrap items-end justify-between gap-3 p-6">
        <div>
          <p className="text-[13px] text-[var(--ink-3)]">账户总余额</p>
          <p className="mt-2 text-[30px] font-semibold leading-none tabular-nums text-[var(--ink)]">
            ¥{Number(stats.totalBalance).toFixed(2)}
          </p>
        </div>
        <span className="dq-badge dq-badge-brand dq-badge-lg">平台资金池</span>
      </div>

      {/* 今日/昨日对比 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
        <div className="dq-card p-6">
          <h3 className="mb-4 text-[14px] font-semibold text-[var(--ink)]">今日数据</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[var(--ink-3)]">今日注册</span>
              <span className="text-[20px] font-semibold tabular-nums text-[var(--ink)]">{stats.todayUsers}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[var(--ink-3)]">今日交易</span>
              <span className="text-[20px] font-semibold tabular-nums text-[var(--ink)]">{stats.todayTransactions}</span>
            </div>
          </div>
        </div>

        <div className="dq-card p-6">
          <h3 className="mb-4 text-[14px] font-semibold text-[var(--ink)]">昨日数据</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[var(--ink-3)]">昨日注册</span>
              <span className="text-[20px] font-semibold tabular-nums text-[var(--ink)]">{stats.yesterdayUsers}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[var(--ink-3)]">昨日交易</span>
              <span className="text-[20px] font-semibold tabular-nums text-[var(--ink)]">{stats.yesterdayTransactions}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
