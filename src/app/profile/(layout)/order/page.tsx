'use client';

import { useState, useEffect, useCallback, Fragment } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { ChevronRightIcon, CopyIcon, CouponIcon, CreditCardIcon } from '@/components/icons';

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
  paid_at: string | null;
}

const CYAN_BADGE = 'dq-badge bg-[#22CEE0]/10 text-[#0B7F8C]';

const STATUS_MAP: Record<string, { label: string; badge: string }> = {
  pending_payment: { label: '待支付', badge: 'dq-badge dq-badge-gray' },
  pending_use: { label: '待使用', badge: 'dq-badge dq-badge-brand' },
  pending_redemption: { label: '待回收', badge: 'dq-badge dq-badge-brand' },
  redeemed: { label: '已回收', badge: CYAN_BADGE },
  redemption_rejected: { label: '回收被拒', badge: 'dq-badge dq-badge-red' },
  expired: { label: '已过期', badge: 'dq-badge dq-badge-gray' },
};

const TAB_LIST = [
  { key: 'all', label: '全部' },
  { key: 'pending_use', label: '待使用' },
  { key: 'pending_redemption', label: '待回收' },
  { key: 'redeemed', label: '已回收' },
];

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="shrink-0 text-[var(--ink-3)]">{label}</span>
      <span className="min-w-0 text-right text-[var(--ink-2)] tabular-nums">{children}</span>
    </div>
  );
}

export default function OrderPage() {
  const { user, refreshUser } = useAuth();
  const [coupons, setCoupons] = useState<UserCoupon[]>([]);
  const [activeTab, setActiveTab] = useState('all');
  const [payPassword, setPayPassword] = useState('');
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchCoupons = useCallback(() => {
    if (!user) return;
    fetch('/api/user/coupons').then(r => r.json()).then(d => setCoupons(d.coupons || [])).catch(() => {});
  }, [user]);

  useEffect(fetchCoupons, [fetchCoupons]);

  const filtered = activeTab === 'all' ? coupons : coupons.filter(o => o.status === activeTab);

  const handleApplyRedeem = async (couponId: string) => {
    if (!payPassword) { setError('请输入支付密码'); return; }
    setApplyingId(couponId);
    setError('');
    try {
      const res = await fetch('/api/redemption/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCouponId: couponId, paymentPassword: payPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        alert('申请回收成功！等待后台审核');
        setPayPassword('');
        setApplyingId(null);
        fetchCoupons();
        refreshUser();
      } else {
        setError(data.error || '操作失败');
      }
    } catch { setError('网络错误'); }
    finally { setApplyingId(null); }
  };

  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(id);
      setTimeout(() => setCopiedCode(null), 2000);
    }).catch(() => {});
  };

  const getStatusInfo = (status: string) => STATUS_MAP[status] || { label: status, badge: 'dq-badge dq-badge-gray' };

  const formatTime = (iso: string | null) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  };

  const formatOrderId = (id: string) => {
    // Use last 12 chars for display
    const short = id.replace(/-/g, '').slice(-12).toUpperCase();
    return short.slice(0, 4) + '-' + short.slice(4, 8) + '-' + short.slice(8);
  };

  const resetApply = () => { setApplyingId(null); setPayPassword(''); setError(''); };

  const renderDetail = (o: UserCoupon) => (
    <div className="space-y-3">
      <div className="rounded-[10px] border border-[var(--hairline)] bg-white p-4">
        <div className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
          <InfoRow label="订单编号">
            <span className="font-mono text-xs">{formatOrderId(o.id)}</span>
          </InfoRow>
          <InfoRow label="下单时间">{formatTime(o.created_at)}</InfoRow>
          <InfoRow label="支付金额">
            <span className="font-semibold text-[var(--price)]">¥{o.coupon_price.toLocaleString('zh-CN')}</span>
          </InfoRow>
          <InfoRow label="支付时间">{formatTime(o.paid_at)}</InfoRow>
          {o.verification_code && (
            <div className="flex items-center justify-between gap-3 text-[13px] sm:col-span-2">
              <span className="shrink-0 text-[var(--ink-3)]">核销码</span>
              <span className="flex items-center gap-2">
                <span className="rounded bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-[13px] font-semibold tracking-wider text-[var(--brand)]">
                  {o.verification_code}
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); handleCopyCode(o.verification_code!, o.id); }}
                  className="dq-btn dq-btn-ghost dq-btn-sm px-2"
                >
                  <CopyIcon className="w-3.5 h-3.5" />
                  {copiedCode === o.id ? '已复制' : '复制'}
                </button>
              </span>
            </div>
          )}
        </div>
      </div>

      {o.status === 'pending_use' && (
        applyingId === o.id ? (
          <div className="space-y-2">
            {error && (
              <div className="rounded-lg border border-[var(--price)]/20 bg-[var(--price)]/5 px-3 py-2 text-xs text-[var(--price)]">{error}</div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                placeholder="输入支付密码"
                value={payPassword}
                onChange={e => setPayPassword(e.target.value.replace(/\D/g, ''))}
                maxLength={6}
                className="dq-input max-w-[220px] text-center tracking-[0.3em]"
              />
              <button onClick={() => handleApplyRedeem(o.id)} className="dq-btn dq-btn-primary">确认</button>
              <button onClick={resetApply} className="dq-btn dq-btn-ghost">取消</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--hairline)] bg-white px-4 py-3">
            <span className="text-xs text-[var(--ink-3)]">申请回收后需等待后台审核，审核结果将在本页状态中更新</span>
            <button onClick={() => setApplyingId(o.id)} className="dq-btn dq-btn-primary dq-btn-sm">申请回收</button>
          </div>
        )
      )}

      {o.status === 'pending_redemption' && (
        <div className="flex items-center justify-between rounded-[10px] border border-[var(--hairline)] bg-white px-4 py-3">
          <span className="dq-badge dq-badge-brand">回收审核中</span>
          <span className="text-xs text-[var(--ink-3)]">等待处理...</span>
        </div>
      )}

      {o.status === 'redeemed' && (
        <div className="flex items-center justify-between rounded-[10px] border border-[var(--hairline)] bg-white px-4 py-3">
          <span className={CYAN_BADGE}>回收成功</span>
          <span className="text-xs text-[var(--ink-3)]">金额已返还</span>
        </div>
      )}

      {o.status === 'redemption_rejected' && (
        <div className="flex items-center justify-between rounded-[10px] border border-[var(--hairline)] bg-white px-4 py-3">
          <span className="dq-badge dq-badge-red">回收被拒</span>
          <span className="text-xs text-[var(--ink-3)]">金额已退回</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <PageHeader
        breadcrumb={[{ label: '个人中心', href: '/profile' }, { label: '我的订单' }]}
        title="我的订单"
        description="查看已抢购优惠券的核销码与回兑状态"
        actions={<span className="dq-badge dq-badge-gray">共 {coupons.length} 笔</span>}
      />

      {/* 状态筛选 */}
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
        {TAB_LIST.map(t => {
          const active = activeTab === t.key;
          const count = t.key === 'all' ? coupons.length : coupons.filter(o => o.status === t.key).length;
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
              <span className={`ml-1 text-xs ${active ? 'text-white/80' : 'text-[var(--ink-4)]'}`}>({count})</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="dq-card px-6 py-16 text-center">
          <CouponIcon className="mx-auto mb-3 h-12 w-12 text-[var(--ink-4)]" />
          <p className="text-[13px] text-[var(--ink-3)]">暂无订单</p>
        </div>
      ) : (
        <>
          {/* 桌面端表格 */}
          <div className="dq-card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface-2)] text-[13px] text-[var(--ink-3)]">
                    <th className="px-4 py-3 font-medium">优惠券</th>
                    <th className="px-4 py-3 font-medium">订单编号</th>
                    <th className="px-4 py-3 font-medium">金额</th>
                    <th className="px-4 py-3 font-medium">状态</th>
                    <th className="px-4 py-3 font-medium">下单时间</th>
                    <th className="px-4 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {filtered.map(o => {
                    const si = getStatusInfo(o.status);
                    const expanded = expandedId === o.id;
                    return (
                      <Fragment key={o.id}>
                        <tr className="h-12 transition-colors hover:bg-[var(--surface-3)]">
                          <td className="px-4 py-2.5">
                            <button className="flex items-center gap-2.5 text-left" onClick={() => setExpandedId(expanded ? null : o.id)}>
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface-2)]">
                                {o.coupon_image ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={o.coupon_image} alt={o.coupon_name} className="h-full w-full object-cover" />
                                ) : (
                                  <CreditCardIcon className="h-4 w-4 text-[var(--brand)]" />
                                )}
                              </span>
                              <span className="max-w-[200px] truncate font-medium text-[var(--ink)]">{o.coupon_name}</span>
                            </button>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-[var(--ink-3)]">{formatOrderId(o.id)}</td>
                          <td className="px-4 py-2.5 font-semibold tabular-nums text-[var(--price)]">¥{o.coupon_price.toLocaleString('zh-CN')}</td>
                          <td className="px-4 py-2.5"><span className={si.badge}>{si.label}</span></td>
                          <td className="px-4 py-2.5 tabular-nums text-[var(--ink-3)]">{formatTime(o.created_at)}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center justify-end gap-1.5">
                              {o.status === 'pending_use' && applyingId !== o.id && (
                                <button
                                  onClick={() => { setExpandedId(o.id); setApplyingId(o.id); setError(''); }}
                                  className="dq-btn dq-btn-primary dq-btn-sm"
                                >
                                  申请回收
                                </button>
                              )}
                              <button
                                onClick={() => setExpandedId(expanded ? null : o.id)}
                                className="dq-btn dq-btn-ghost dq-btn-sm"
                              >
                                {expanded ? '收起' : '详情'}
                                <ChevronRightIcon className={`w-4 h-4 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
                            <td colSpan={6} className="bg-[var(--surface-2)] px-4 py-4">
                              {renderDetail(o)}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 移动端卡片 */}
          <div className="space-y-3 md:hidden">
            {filtered.map(o => {
              const si = getStatusInfo(o.status);
              const expanded = expandedId === o.id;
              return (
                <div key={o.id} className="dq-card overflow-hidden">
                  <button
                    className="flex w-full items-center gap-3 p-4 text-left"
                    onClick={() => setExpandedId(expanded ? null : o.id)}
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface-2)]">
                      {o.coupon_image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={o.coupon_image} alt={o.coupon_name} className="h-full w-full object-cover" />
                      ) : (
                        <CreditCardIcon className="h-6 w-6 text-[var(--brand)]" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-[var(--ink)]">{o.coupon_name}</span>
                        <span className={si.badge}>{si.label}</span>
                      </span>
                      <span className="mt-1.5 flex items-center justify-between">
                        <span className="text-base font-semibold tabular-nums text-[var(--price)]">
                          ¥{o.coupon_price.toLocaleString('zh-CN')}
                        </span>
                        <ChevronRightIcon className={`h-4 w-4 text-[var(--ink-4)] transition-transform ${expanded ? 'rotate-90' : ''}`} />
                      </span>
                    </span>
                  </button>

                  {expanded && (
                    <div className="border-t border-[var(--hairline)] bg-[var(--surface-2)] p-4">
                      {renderDetail(o)}
                    </div>
                  )}

                  {!expanded && o.status === 'pending_use' && applyingId !== o.id && (
                    <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3">
                      <button
                        onClick={() => { setExpandedId(o.id); setApplyingId(o.id); setError(''); }}
                        className="dq-btn dq-btn-primary w-full"
                      >
                        申请回收
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
