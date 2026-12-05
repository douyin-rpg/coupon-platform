'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { CouponIcon, CreditCardIcon } from '@/components/icons';

import { PageHeader } from '@/components/profile/ui';
interface UserCoupon {
  id: string;
  coupon_id: string;
  coupon_name: string;
  coupon_price: number;
  coupon_image: string | null;
  status: string;
  created_at: string;
  verification_code: string | null;
}

export default function BackPage() {
  const { user, refreshUser } = useAuth();
  const [coupons, setCoupons] = useState<UserCoupon[]>([]);
  const [activeTab, setActiveTab] = useState('pending_use');
  const [payPassword, setPayPassword] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchCoupons = useCallback(() => {
    if (!user) return;
    fetch('/api/user/coupons').then(r => r.json()).then(d => setCoupons(d.coupons || [])).catch(() => {});
  }, [user]);

  useEffect(fetchCoupons, [fetchCoupons]);

  const tabs = [
    { key: 'pending_use', label: '快捷申请', filter: 'pending_use' },
    { key: 'pending_redemption', label: '待审核', filter: 'pending_redemption' },
    { key: 'redeemed', label: '回收成功', filter: 'redeemed' },
  ];

  const filtered = coupons.filter(o => o.status === activeTab);

  const handleApply = async () => {
    if (selectedIds.length === 0) { setError('请选择要回收的券'); return; }
    if (!payPassword) { setError('请输入支付密码'); return; }
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/redemption/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCouponIds: selectedIds, paymentPassword: payPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || '操作失败');
        return;
      }
      alert(data.message || '申请回收成功！等待后台审核');
      setPayPassword('');
      setSelectedIds([]);
      fetchCoupons();
      refreshUser();
    } catch { setError('网络错误'); }
    finally { setLoading(false); }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    const ids = filtered.map(o => o.id);
    setSelectedIds(prev => (prev.length === ids.length ? [] : ids));
  };

  const selectedTotal = filtered.filter(o => selectedIds.includes(o.id)).reduce((s, o) => s + o.coupon_price, 0);

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <PageHeader
        breadcrumb={[{ label: '个人中心', href: '/profile' }, { label: '快捷回兑' }]}
        title="快捷回兑"
        description="批量选择待使用抵扣券提交回收，审核通过后金额返还至账户余额"
      />

      {/* 状态筛选 */}
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
        {tabs.map(t => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${
                active
                  ? 'bg-[var(--brand)] font-medium text-white'
                  : 'border border-[var(--hairline)] bg-white text-[var(--ink-3)] hover:text-[var(--brand)]'
              }`}
            >
              {t.label}
              <span className={`ml-1 text-xs ${active ? 'text-white/80' : 'text-[var(--ink-4)]'}`}>
                ({coupons.filter(o => o.status === t.filter).length})
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === 'pending_use' && filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-white px-4 py-3 text-[13px]">
          <span className="text-[var(--ink-3)]">
            共 <span className="font-semibold text-[var(--ink)]">{filtered.length}</span> 张待回兑 · 已选{' '}
            <span className="font-semibold text-[var(--brand)]">{selectedIds.length}</span> 张
          </span>
          <button
            onClick={toggleSelectAll}
            className="rounded-full border border-[var(--brand)]/30 px-3 py-1 text-xs font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
          >
            {selectedIds.length === filtered.length ? '取消全选' : '全选'}
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="dq-card px-6 py-16 text-center">
          <CouponIcon className="mx-auto mb-3 h-12 w-12 text-[var(--ink-4)]" />
          <p className="text-[13px] text-[var(--ink-3)]">暂无记录</p>
        </div>
      ) : (
        <>
          {/* 可回兑券列表 */}
          <div className="grid gap-3 lg:grid-cols-2">
            {filtered.map(o => {
              const selectable = activeTab === 'pending_use';
              const selected = selectedIds.includes(o.id);
              return (
                <label
                  key={o.id}
                  className={`dq-card relative flex items-center gap-3 p-4 ${
                    selectable ? 'cursor-pointer' : ''
                  }`}
                >
                  {selected && (
                    <span className="pointer-events-none absolute inset-0 rounded-[12px] ring-1 ring-inset ring-[var(--brand)]" />
                  )}
                  {selectable && (
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSelect(o.id)}
                      className="h-4 w-4 shrink-0 rounded accent-[var(--brand)]"
                    />
                  )}
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface-2)]">
                    {o.coupon_image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={o.coupon_image} alt={o.coupon_name} className="h-full w-full object-contain" />
                    ) : (
                      <CreditCardIcon className="h-5 w-5 text-[var(--brand)]" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-[var(--ink)]">{o.coupon_name}</span>
                    <span className="mt-0.5 block text-xs text-[var(--ink-4)]">实付：¥{o.coupon_price.toLocaleString('zh-CN')}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs text-[var(--ink-4)]">
                      {activeTab === 'pending_use' ? '面值' : activeTab === 'redeemed' ? '已返还' : '待返还'}
                    </span>
                    <span className="block text-sm font-semibold tabular-nums text-[var(--brand)]">
                      ¥{o.coupon_price.toLocaleString('zh-CN')}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {/* 提交回收 */}
          {activeTab === 'pending_use' && selectedIds.length > 0 && (
            <div className="dq-card p-5">
              {error && (
                <div className="mb-3 rounded-lg border border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] px-3 py-2 text-xs text-[var(--price)]">
                  {error}
                </div>
              )}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] text-[var(--ink-3)]">已选 {selectedIds.length} 张</span>
                <span className="text-[13px] text-[var(--ink-3)]">
                  合计：
                  <span className="ml-1 font-semibold tabular-nums text-[var(--brand)]">¥{selectedTotal.toLocaleString('zh-CN')}</span>
                </span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="password"
                  placeholder="请输入支付密码"
                  value={payPassword}
                  onChange={e => setPayPassword(e.target.value.replace(/\D/g, ''))}
                  maxLength={6}
                  className="dq-input flex-1 text-center tracking-[0.3em]"
                />
                <button onClick={handleApply} disabled={loading} className="dq-btn dq-btn-primary shrink-0">
                  {loading ? '提交中...' : '申请回收'}
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--ink-4)]">提交后需等待后台审核，审核结果将同步至「我的订单」与资金明细</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
