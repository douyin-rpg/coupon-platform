'use client';

import { useEffect, useState, useCallback } from 'react';
import { usePagedList, type PagedSortOption } from '@/lib/use-paged-list';
import AdminListPagination from '@/components/admin/list-pagination';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface RedemptionRequest {
  id: string;
  user_coupon_id: string;
  user_id: string;
  status: string;
  admin_note: string | null;
  created_at: string;
  processed_at: string | null;
  user_coupons: { payment_amount: string; coupons: { name: string; price: string } } | null;
  users: { username: string; real_name: string } | null;
}

export default function AdminRedemptionsPage() {
  const [requests, setRequests] = useState<RedemptionRequest[]>([]);
  const [actionOpen, setActionOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<RedemptionRequest | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject'>('approve');
  const [adminNote, setAdminNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchAction, setBatchAction] = useState<'approve' | 'reject'>('approve');
  const [batchLoading, setBatchLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const REDEMPTION_SORTS: PagedSortOption<RedemptionRequest>[] = [
    { key: 'created_at', label: '最新申请', value: (r) => r.created_at },
    { key: 'status', label: '按状态', value: (r) => r.status },
  ];
  const { paged, page, setPage, pageSize, total, sortKey, setSortKey, sortOptions } = usePagedList<RedemptionRequest>(requests, {
    pageSize: 50,
    sorts: REDEMPTION_SORTS,
    defaultSort: 'created_at',
  });

  const fetchRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/redemptions');
      if (res.status === 401) { window.location.href = '/admin'; return; }
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);

  // Auto-refresh every 3 seconds
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(fetchRequests, 3000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchRequests]);

  const handleAction = async () => {
    if (!selectedRequest) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/redemptions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedRequest.id, action: actionType, adminNote }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionOpen(false);
        setAdminNote('');
        setMessage({
          type: 'success',
          text: actionType === 'approve' ? '已通过，返还金额含5%奖励' : '已拒绝，返还支付金额',
        });
        fetchRequests();
      } else {
        setMessage({ type: 'error', text: data.error || '操作失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setLoading(false);
    }
  };

  const handleBatchAction = async () => {
    setBatchLoading(true);
    try {
      const res = await fetch('/api/admin/redemptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: batchAction }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBatchOpen(false);
        setMessage({ type: 'success', text: data.message || `已处理 ${data.processed} 条申请` });
        fetchRequests();
      } else {
        setMessage({ type: 'error', text: data.error || '批量处理失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setBatchLoading(false);
    }
  };

  const statusMap: Record<string, { label: string; color: string }> = {
    pending: { label: '待审核', color: 'dq-badge-gray' },
    approved: { label: '已通过', color: 'dq-badge-brand' },
    rejected: { label: '已拒绝', color: 'dq-badge-red' },
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">回兑审核</h1>
          <p className="admin-page-sub">审核用户券回兑申请，通过后返还金额 + 5% 奖励</p>
        </div>
        <div className="admin-page-actions">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[var(--ink-3)]">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            实时刷新 (3s)
          </label>
          {pendingCount > 0 && (
            <>
              <button
                onClick={() => { setBatchAction('approve'); setBatchOpen(true); }}
                className="dq-btn dq-btn-sm dq-btn-primary"
              >
                一键全部通过 ({pendingCount})
              </button>
              <button
                onClick={() => { setBatchAction('reject'); setBatchOpen(true); }}
                className="dq-btn dq-btn-sm dq-btn-danger"
              >
                一键全部拒绝
              </button>
            </>
          )}
        </div>
      </div>

      {message && (
        <div className={`mb-4 rounded-lg px-3 py-2.5 text-[13px] ${message.type === 'success' ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]'}`}>
          {message.text}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--ink-4)]">按时间倒序展示，每页 {pageSize} 条最新数据</p>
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

      <div className="space-y-3">
        {total === 0 ? (
          <div className="dq-card py-14 text-center text-[13px] text-[var(--ink-4)]">暂无回兑申请</div>
        ) : (
          paged.map((r) => {
            const couponInfo = r.user_coupons as unknown as { payment_amount: string; coupons: { name: string; price: string } } | null;
            const userInfo = r.users as unknown as { username: string; real_name: string } | null;
            const st = statusMap[r.status] || { label: r.status, color: 'dq-badge-gray' };
            const paymentAmount = couponInfo ? parseFloat(couponInfo.payment_amount) : 0;

            return (
              <div key={r.id} className="dq-card p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                    <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)]">
                      <svg className="h-6 w-6 text-[var(--brand)]" viewBox="0 0 24 24" fill="none">
                        <path d="M4 4h16v12H4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                        <path d="M4 8h16" stroke="currentColor" strokeWidth="1.5" />
                        <path d="M8 12h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold text-[var(--ink)]">{couponInfo?.coupons?.name || '优惠券'} - 回兑申请</h3>
                      <p className="mt-0.5 text-[12.5px] text-[var(--ink-3)]">
                        申请人：{userInfo?.real_name || '未知'}（{userInfo?.username || '未知'}） ·
                        支付金额：<span className="font-semibold text-[var(--price)]">¥{paymentAmount.toLocaleString('zh-CN')}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-4)]">
                        申请时间：{new Date(r.created_at).toLocaleString()}
                        {r.processed_at && ` · 处理时间：${new Date(r.processed_at).toLocaleString()}`}
                      </p>
                      {r.admin_note && <p className="mt-1 text-[13px] text-[var(--ink-3)]">备注：{r.admin_note}</p>}
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                    <span className={`dq-badge ${st.color}`}>{st.label}</span>
                    {r.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          className="dq-btn dq-btn-sm dq-btn-primary"
                          onClick={() => {
                            setSelectedRequest(r);
                            setActionType('approve');
                            setAdminNote('');
                            setActionOpen(true);
                          }}
                        >
                          通过
                        </button>
                        <button
                          className="dq-btn dq-btn-sm dq-btn-danger"
                          onClick={() => {
                            setSelectedRequest(r);
                            setActionType('reject');
                            setAdminNote('');
                            setActionOpen(true);
                          }}
                        >
                          拒绝
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Single Action Dialog */}
      <Dialog open={actionOpen} onOpenChange={setActionOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{actionType === 'approve' ? '通过回兑申请' : '拒绝回兑申请'}</DialogTitle>
            <DialogDescription>
              {actionType === 'approve'
                ? '通过后将返还用户支付金额 + 5%奖励到余额。'
                : '拒绝后将仅返还用户支付金额到余额。'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-[var(--surface-2)] p-3">
              {selectedRequest && (
                <div className="text-[13px] text-[var(--ink-2)]">
                  <p>券名称：{(selectedRequest.user_coupons as unknown as { coupons: { name: string } })?.coupons?.name}</p>
                  <p>支付金额：¥{((selectedRequest.user_coupons as unknown as { payment_amount: string })?.payment_amount || '0')} </p>
                  {actionType === 'approve' && (
                    <p className="mt-1 font-semibold text-[var(--price)]">返还总计：¥{(parseFloat((selectedRequest.user_coupons as unknown as { payment_amount: string })?.payment_amount || '0') * 1.05).toFixed(2)}</p>
                  )}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>管理员备注（可选）</Label>
              <Textarea placeholder="填写审核备注..." value={adminNote} onChange={(e) => setAdminNote(e.target.value)} />
            </div>
            <button
              className={`dq-btn w-full ${actionType === 'approve' ? 'dq-btn-primary' : 'dq-btn-danger'}`}
              onClick={handleAction}
              disabled={loading}
            >
              {loading ? '处理中...' : actionType === 'approve' ? '确认通过' : '确认拒绝'}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Batch Action Dialog */}
      <Dialog open={batchOpen} onOpenChange={setBatchOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{batchAction === 'approve' ? '一键通过所有回兑申请' : '一键拒绝所有回兑申请'}</DialogTitle>
            <DialogDescription>
              {batchAction === 'approve'
                ? `将一次性通过所有 ${pendingCount} 条待审核回兑申请，返还用户支付金额 + 5%奖励。`
                : `将一次性拒绝所有 ${pendingCount} 条待审核回兑申请，仅返还用户支付金额。`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-[var(--surface-2)] p-4">
              <div className="flex items-center gap-3">
                <svg className={`h-8 w-8 ${batchAction === 'approve' ? 'text-[var(--brand)]' : 'text-[var(--price)]'}`} viewBox="0 0 24 24" fill="none">
                  {batchAction === 'approve' ? (
                    <>
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M8 12l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </>
                  ) : (
                    <>
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </>
                  )}
                </svg>
                <div>
                  <p className="text-sm font-semibold">{pendingCount} 条待审核申请</p>
                  <p className="mt-0.5 text-xs text-[var(--ink-3)]">
                    {batchAction === 'approve' ? '通过后每位用户将获得支付金额 + 5%奖励' : '拒绝后每位用户将获得支付金额退回'}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                className="dq-btn dq-btn-outline flex-1"
                onClick={() => setBatchOpen(false)}
                disabled={batchLoading}
              >
                取消
              </button>
              <button
                className={`dq-btn flex-1 ${batchAction === 'approve' ? 'dq-btn-primary' : 'dq-btn-danger'}`}
                onClick={handleBatchAction}
                disabled={batchLoading}
              >
                {batchLoading ? '处理中...' : `确认${batchAction === 'approve' ? '全部通过' : '全部拒绝'}`}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
