'use client';

import { useEffect, useState, useCallback } from 'react';
import { usePagedList, type PagedSortOption } from '@/lib/use-paged-list';
import AdminListPagination from '@/components/admin/list-pagination';

interface Order {
  id: string;
  user_id: string;
  coupon_id: string;
  status: string;
  payment_amount: string;
  created_at: string;
  verification_code: string | null;
  paid_at: string | null;
  updated_at: string | null;
  coupons: { id: string; name: string; price: string; image_url: string | null } | null;
  users: { id: string; username: string; real_name: string } | null;
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending_payment: { label: '待支付', color: 'dq-badge-gray' },
  pending_use: { label: '待使用', color: 'dq-badge-brand' },
  pending_redemption: { label: '待回收', color: 'dq-badge-gray' },
  redeemed: { label: '已回收', color: 'dq-badge-brand' },
  redemption_rejected: { label: '回收被拒', color: 'dq-badge-red' },
  expired: { label: '已过期', color: 'dq-badge-gray' },
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/orders');
      if (res.status === 401) { window.location.href = '/admin'; return; }
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Auto-refresh every 5 seconds
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(fetchOrders, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchOrders]);

  const filtered = filter === 'all' ? orders : orders.filter(o => o.status === filter);

  const ORDER_SORTS: PagedSortOption<Order>[] = [
    { key: 'created_at', label: '最新下单', value: (o) => o.created_at },
    { key: 'amount_desc', label: '金额从高到低', value: (o) => Number(o.payment_amount) || 0 },
    { key: 'amount_asc', label: '金额从低到高', value: (o) => Number(o.payment_amount) || 0, direction: 'asc' },
  ];
  const { paged, page, setPage, pageSize, total, sortKey, setSortKey, sortOptions } = usePagedList<Order>(filtered, {
    pageSize: 50,
    sorts: ORDER_SORTS,
    defaultSort: 'created_at',
  });

  const formatTime = (iso: string | null) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  };

  const formatOrderId = (id: string) => {
    const short = id.replace(/-/g, '').slice(-12).toUpperCase();
    return short.slice(0, 4) + '-' + short.slice(4, 8) + '-' + short.slice(8);
  };

  const statusCounts = orders.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">订单管理</h1>
          <p className="admin-page-sub">查看全平台订单、支付金额与核销状态</p>
        </div>
        <div className="admin-page-actions">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[var(--ink-3)]">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            自动刷新 (5s)
          </label>
          <button onClick={fetchOrders} className="dq-btn dq-btn-sm dq-btn-outline">
            刷新
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        <button onClick={() => setFilter('all')}
          className={`dq-btn dq-btn-sm ${filter === 'all' ? 'dq-btn-primary' : 'dq-btn-outline'}`}>
          全部 ({orders.length})
        </button>
        {Object.entries(STATUS_MAP).map(([key, { label }]) => (
          <button key={key} onClick={() => setFilter(key)}
            className={`dq-btn dq-btn-sm ${filter === key ? 'dq-btn-primary' : 'dq-btn-outline'}`}>
            {label} ({statusCounts[key] || 0})
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--ink-4)]">按时间倒序展示，每页 {pageSize} 条最新数据（当前筛选 {total} 条）</p>
        <label className="flex items-center gap-2 text-xs text-[var(--ink-3)]">
          排序：
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value)} className="dq-input h-8 w-auto py-0 text-xs">
            {sortOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </label>
      </div>
      {total > 0 && (
        <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
      )}

      {/* Orders list */}
      <div className="space-y-2">
        {total === 0 ? (
          <div className="dq-card py-14 text-center text-[13px] text-[var(--ink-4)]">暂无订单</div>
        ) : (
          paged.map((o) => {
            const couponInfo = o.coupons as unknown as { name: string; price: string; image_url: string | null } | null;
            const userInfo = o.users as unknown as { username: string; real_name: string } | null;
            const st = STATUS_MAP[o.status] || { label: o.status, color: 'dq-badge-gray' };
            const isExpanded = expandedId === o.id;

            return (
              <div key={o.id} className="dq-card overflow-hidden">
                <div className="cursor-pointer p-4 transition-colors hover:bg-[var(--surface-3)]" onClick={() => setExpandedId(isExpanded ? null : o.id)}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--brand-soft)]">
                        {couponInfo?.image_url ? (
                          <img src={couponInfo.image_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <svg className="h-5 w-5 text-[var(--brand)]" viewBox="0 0 24 24" fill="none">
                            <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
                            <path d="M3 9h18" stroke="currentColor" strokeWidth="1.5" />
                          </svg>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-[14px] font-semibold text-[var(--ink)]">{couponInfo?.name || '优惠券'}</h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-3)]">
                          {userInfo?.real_name || '未知'}（{userInfo?.username || '未知'}）
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[15px] font-semibold text-[var(--price)]">¥{parseFloat(o.payment_amount).toLocaleString('zh-CN')}</span>
                      <span className={`dq-badge ${st.color}`}>{st.label}</span>
                      <svg className={`h-4 w-4 text-[var(--ink-4)] transition-transform ${isExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3">
                    <div className="rounded-xl bg-[var(--surface-2)] p-4">
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <span className="text-xs text-[var(--ink-4)]">订单编号</span>
                          <p className="mt-0.5 font-mono text-xs font-medium">{formatOrderId(o.id)}</p>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-4)]">支付金额</span>
                          <p className="mt-0.5 font-semibold text-[var(--price)]">¥{parseFloat(o.payment_amount).toLocaleString('zh-CN')}</p>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-4)]">核销码</span>
                          <p className="mt-0.5 font-mono font-semibold text-[var(--brand)]">{o.verification_code || '-'}</p>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-4)]">状态</span>
                          <p className="mt-0.5"><span className={`dq-badge ${st.color}`}>{st.label}</span></p>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-4)]">下单时间</span>
                          <p className="mt-0.5 font-mono text-xs">{formatTime(o.created_at)}</p>
                        </div>
                        <div>
                          <span className="text-xs text-[var(--ink-4)]">支付时间</span>
                          <p className="mt-0.5 font-mono text-xs">{formatTime(o.paid_at)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
