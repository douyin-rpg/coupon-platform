'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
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

interface OrderGroup {
  key: string;
  items: Order[];
  quantity: number;
  totalAmount: number;
  first: Order;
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
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const pageSize = 50;
  const ORDER_SORTS = [
    { key: 'created_at', label: '最新下单' },
    { key: 'amount_desc', label: '金额从高到低' },
    { key: 'amount_asc', label: '金额从低到高' },
  ];
  const sortOptions = ORDER_SORTS;
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortKey, setSortKey] = useState('created_at');

  const fetchOrders = useCallback(async () => {
    try {
      const sortParam = sortKey.startsWith('amount') ? 'payment_amount' : 'created_at';
      const orderParam = sortKey === 'amount_asc' ? 'asc' : 'desc';
      const statusParam = filter === 'all' ? '' : `&status=${filter}`;
      const res = await fetch(`/api/admin/orders?page=${page}&pageSize=${pageSize}&sort=${sortParam}&order=${orderParam}${statusParam}`);
      if (res.status === 401) { window.location.href = '/admin'; return; }
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        setTotal(data.total || 0);
      }
    } catch {
      // ignore
    }
  }, [page, filter, sortKey]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Auto-refresh every 5 seconds
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(fetchOrders, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchOrders]);

  /**
   * 同一用户、同一张券、同一状态、同一批次（同一分钟内）的明细合并成一条展示，
   * 显示「抢购了多少张」；展开后仍可查看每张券的核销码。
   */
  const groups = useMemo<OrderGroup[]>(() => {
    const map = new Map<string, OrderGroup>();
    for (const order of orders) {
      const minute = (order.created_at || '').slice(0, 16);
      const key = `${order.user_id}|${order.coupon_id}|${order.status}|${order.payment_amount}|${minute}`;
      const exists = map.get(key);
      if (exists) {
        exists.items.push(order);
        exists.quantity += 1;
        exists.totalAmount += Number(order.payment_amount) || 0;
      } else {
        map.set(key, {
          key,
          items: [order],
          quantity: 1,
          totalAmount: Number(order.payment_amount) || 0,
          first: order,
        });
      }
    }
    return Array.from(map.values());
  }, [orders]);

  const formatTime = (iso: string | null) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  };

  const formatOrderId = (id: string) => {
    const short = id.replace(/-/g, '').slice(-12).toUpperCase();
    return short.slice(0, 4) + '-' + short.slice(4, 8) + '-' + short.slice(8);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">订单管理</h1>
          <p className="admin-page-sub">查看全平台订单、支付金额与核销状态（同批次多张已合并显示）</p>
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
        <button onClick={() => { setFilter('all'); setPage(1); }}
          className={`dq-btn dq-btn-sm ${filter === 'all' ? 'dq-btn-primary' : 'dq-btn-outline'}`}>
          全部
        </button>
        {Object.entries(STATUS_MAP).map(([key, { label }]) => (
          <button key={key} onClick={() => { setFilter(key); setPage(1); }}
            className={`dq-btn dq-btn-sm ${filter === key ? 'dq-btn-primary' : 'dq-btn-outline'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--ink-4)]">
          按时间倒序展示，每页 {pageSize} 条明细（当前筛选 {total} 条，合并为 {groups.length} 行）
        </p>
        <label className="flex items-center gap-2 text-xs text-[var(--ink-3)]">
          排序：
          <select value={sortKey} onChange={(e) => { setSortKey(e.target.value); setPage(1); }} className="dq-input h-8 w-auto py-0 text-xs">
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
          groups.map((group) => {
            const o = group.first;
            const couponInfo = o.coupons as unknown as { name: string; price: string; image_url: string | null } | null;
            const userInfo = o.users as unknown as { username: string; real_name: string } | null;
            const st = STATUS_MAP[o.status] || { label: o.status, color: 'dq-badge-gray' };
            const isExpanded = expandedGroup === group.key;

            return (
              <div key={group.key} className="dq-card overflow-hidden">
                <div
                  className="cursor-pointer p-4 transition-colors hover:bg-[var(--surface-3)]"
                  onClick={() => setExpandedGroup(isExpanded ? null : group.key)}
                >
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
                      {group.quantity > 1 && (
                        <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)]">
                          共 {group.quantity} 张
                        </span>
                      )}
                      <span className="text-[15px] font-semibold text-[var(--price)]">
                        ¥{group.totalAmount.toLocaleString('zh-CN')}
                      </span>
                      <span className={`dq-badge ${st.color}`}>{st.label}</span>
                      <svg className={`h-4 w-4 text-[var(--ink-4)] transition-transform ${isExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3">
                    <div className="space-y-2">
                      {group.items.map((item, index) => (
                        <div key={item.id} className="rounded-xl bg-[var(--surface-2)] p-3">
                          <div className="mb-2 text-xs font-medium text-[var(--ink-3)]">
                            第 {index + 1} 张 · {parseFloat(item.payment_amount).toLocaleString('zh-CN')} 元
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                            <div>
                              <span className="text-xs text-[var(--ink-4)]">订单编号</span>
                              <p className="mt-0.5 font-mono text-xs font-medium">{formatOrderId(item.id)}</p>
                            </div>
                            <div>
                              <span className="text-xs text-[var(--ink-4)]">核销码</span>
                              <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--brand)]">{item.verification_code || '-'}</p>
                            </div>
                            <div>
                              <span className="text-xs text-[var(--ink-4)]">状态</span>
                              <p className="mt-0.5"><span className={`dq-badge ${st.color}`}>{st.label}</span></p>
                            </div>
                            <div>
                              <span className="text-xs text-[var(--ink-4)]">下单时间</span>
                              <p className="mt-0.5 font-mono text-xs">{formatTime(item.created_at)}</p>
                            </div>
                            <div>
                              <span className="text-xs text-[var(--ink-4)]">支付时间</span>
                              <p className="mt-0.5 font-mono text-xs">{formatTime(item.paid_at)}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {group.quantity > 1 && (
                      <p className="mt-2 text-right text-xs text-[var(--ink-4)]">
                        共 {group.quantity} 张，合计 ¥{group.totalAmount.toLocaleString('zh-CN')}
                      </p>
                    )}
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
