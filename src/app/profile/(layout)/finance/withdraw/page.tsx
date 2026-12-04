'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/auth-context';
import Link from 'next/link';
import { AlertIcon, ChevronRightIcon, FileTextIcon, WalletIcon } from '@/components/icons';

import { PageHeader } from '@/components/profile/ui';
interface Withdrawal {
  id: string;
  amount: string;
  fee: string | null;
  actual_amount: string | null;
  bank_name: string | null;
  bank_card_number: string | null;
  bank_account_name: string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  processed_at: string | null;
}

const CYAN_BADGE = 'dq-badge bg-[#22CEE0]/10 text-[#0B7F8C]';

const STATUS: Record<string, { label: string; badge: string }> = {
  pending: { label: '待审核', badge: 'dq-badge dq-badge-brand' },
  approved: { label: '已通过', badge: CYAN_BADGE },
  rejected: { label: '已拒绝', badge: 'dq-badge dq-badge-red' },
};

export default function WithdrawPage() {
  const { user, refreshUser } = useAuth();
  const [amount, setAmount] = useState('');
  const [payPassword, setPayPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [feeRate, setFeeRate] = useState(1);
  const [records, setRecords] = useState<Withdrawal[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // 拉取手续费率
  useEffect(() => {
    fetch('/api/user/withdraw/config')
      .then(r => r.json())
      .then(d => { if (d && typeof d.fee_rate === 'number') setFeeRate(d.fee_rate); })
      .catch(() => {});
  }, []);

  // 拉取提现记录明细
  const fetchRecords = useCallback(() => {
    if (!user) return;
    setRecordsLoading(true);
    fetch('/api/user/withdrawals')
      .then(r => r.json())
      .then(d => setRecords(d.withdrawals || []))
      .catch(() => {})
      .finally(() => setRecordsLoading(false));
  }, [user]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  // 实时计算：手续费 = 金额 * 费率%，预计到账 = 金额 - 手续费
  const [error, setError] = useState('');

  const numAmount = parseFloat(amount);
  const fee = numAmount > 0 && !isNaN(numAmount) ? Math.round(numAmount * feeRate) / 100 : 0;
  const actualAmount = numAmount > 0 && !isNaN(numAmount) ? Math.round((numAmount - fee) * 100) / 100 : 0;

  const handleSubmit = async () => {
    if (!numAmount || numAmount <= 0) { setError('请输入有效金额'); return; }
    if (!payPassword) { setError('请输入支付密码'); return; }
    if (!user?.verifyStatus || user.verifyStatus !== "verified") { setError('请先完成实名认证'); return; }
    if (!user?.bankBound) { setError('请先绑定收款账号'); return; }
    if (actualAmount <= 0) { setError('提现金额过小，扣除手续费后无可提现余额'); return; }
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/user/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: numAmount, paymentPassword: payPassword }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      alert('提现申请已提交，等待审核');
      setAmount('');
      setPayPassword('');
      setShowConfirm(false);
      refreshUser?.();
      fetchRecords();
    } catch { setError('操作失败，请重试'); }
    finally { setLoading(false); }
  };

  const fmtTime = (t: string) => new Date(t).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

  const verified = user?.verifyStatus === "verified";

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <PageHeader
        breadcrumb={[{ label: '个人中心', href: '/profile' }, { label: '财务中心', href: '/profile/finance/withdraw' }, { label: '申请提现' }]}
        title="申请提现"
        description="提现申请提交后由平台审核，审核通过后将打款至收款账户"
      />

      {/* 余额卡 */}
      <section className="dq-card p-5 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="flex items-center gap-1.5 text-[13px] text-[var(--ink-3)]">
              <WalletIcon className="w-4 h-4 text-[var(--brand)]" />
              可用余额
            </span>
            <p className="mt-2 text-[32px] font-semibold leading-none tabular-nums text-[var(--brand)]">
              ¥{user?.balance ? Number(user.balance).toFixed(2) : '0.00'}
            </p>
          </div>
          <Link href="/profile/finance/transactions" className="dq-btn dq-btn-outline dq-btn-sm self-start sm:self-auto">
            资金明细
          </Link>
        </div>
      </section>

      {!verified ? (
        <div className="flex flex-col gap-3 rounded-[12px] border border-[#FFB020]/30 bg-[#FFB020]/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
            <AlertIcon className="h-4 w-4 shrink-0 text-[#C77700]" />
            请先完成实名认证后再申请提现
          </p>
          <Link href="/profile/settings/verify" className="dq-btn dq-btn-primary dq-btn-sm self-start sm:self-auto">
            去认证
            <ChevronRightIcon className="w-4 h-4" />
          </Link>
        </div>
      ) : !user?.bankBound ? (
        <div className="flex flex-col gap-3 rounded-[12px] border border-[#FFB020]/30 bg-[#FFB020]/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
            <AlertIcon className="h-4 w-4 shrink-0 text-[#C77700]" />
            请先绑定收款账号后再申请提现
          </p>
          <Link href="/profile/settings/bank" className="dq-btn dq-btn-primary dq-btn-sm self-start sm:self-auto">
            去绑定
            <ChevronRightIcon className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* 提现表单 */}
          <div className="dq-card p-5 md:p-6">
            <h2 className="dq-card-title">提现信息</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="withdraw-amount" className="dq-label">提现金额</label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--ink-3)]">¥</span>
                  <input
                    id="withdraw-amount"
                    type="number"
                    value={amount}
                    onChange={e => { setAmount(e.target.value); setError(''); }}
                    placeholder="请输入提现金额"
                    style={{ paddingLeft: '2rem' }}
                    className="dq-input tabular-nums"
                  />
                </div>
              </div>

              {numAmount > 0 && (
                <div className="rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-2)] p-4">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[var(--ink-3)]">提现平台手续费（{feeRate}%）</span>
                    <span className="font-medium tabular-nums text-[var(--price)]">-¥{fee.toFixed(2)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-[var(--hairline)] pt-2 text-[13px]">
                    <span className="text-[var(--ink-3)]">预计到账</span>
                    <span className="text-base font-semibold tabular-nums text-[var(--brand)]">¥{actualAmount.toFixed(2)}</span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--ink-4)]">提现收取 {feeRate}% 平台手续费，从提现金额中扣除</p>
                </div>
              )}

              <div>
                <label htmlFor="withdraw-pay-password" className="dq-label">支付密码</label>
                <input
                  id="withdraw-pay-password"
                  type="password"
                  value={payPassword}
                  onChange={e => { setPayPassword(e.target.value); setError(''); }}
                  placeholder="请输入支付密码"
                  className="dq-input mt-1.5"
                />
              </div>

              <div className="rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-2)] px-4 py-3 text-[13px] text-[var(--ink-3)]">
                提现到：
                <span className="ml-1 font-medium text-[var(--ink-2)]">
                  {user?.bankName}（尾号{user?.bankCardNumber?.slice(-4)}）
                </span>
              </div>

              {error && !showConfirm && (
                <div role="alert" className="rounded-lg border border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] px-3 py-2.5 text-[13px] text-[#FE2C55]">
                  {error}
                </div>
              )}

              <button onClick={() => setShowConfirm(true)} disabled={loading} className="dq-btn dq-btn-primary dq-btn-lg w-full">
                {loading ? '提交中...' : '确认提现'}
              </button>
            </div>
          </div>

          {/* 说明 */}
          <aside className="dq-card h-fit p-5">
            <h2 className="dq-card-title">提现说明</h2>
            <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-[var(--ink-3)]">
              <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>提现需完成实名认证并已绑定收款账户</li>
              <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>平台按提现金额的 {feeRate}% 收取手续费</li>
              <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>提交后由平台审核，审核结果可在提现记录中查看</li>
              <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>如提现被拒绝，金额将退回账户余额</li>
            </ul>
          </aside>
        </div>
      )}

      {/* 确认弹窗 */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,24,35,0.5)] p-4" onClick={() => setShowConfirm(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[var(--ink)]">确认提现</h3>
            <div className="mt-4 space-y-2.5 rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-2)] p-4">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--ink-3)]">提现金额</span>
                <span className="font-medium tabular-nums text-[var(--ink)]">¥{numAmount.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--ink-3)]">平台手续费（{feeRate}%）</span>
                <span className="font-medium tabular-nums text-[var(--price)]">-¥{fee.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--hairline)] pt-2.5 text-[13px]">
                <span className="text-[var(--ink-3)]">预计到账</span>
                <span className="font-semibold tabular-nums text-[var(--brand)]">¥{actualAmount.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--ink-3)]">收款账户</span>
                <span className="text-[var(--ink-2)]">{user?.bankName}（尾号{user?.bankCardNumber?.slice(-4)}）</span>
              </div>
            </div>
            {error && (
              <div role="alert" className="mt-4 rounded-lg border border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] px-3 py-2.5 text-[13px] text-[#FE2C55]">
                {error}
              </div>
            )}
            <div className="mt-5 flex gap-3">
              <button onClick={() => setShowConfirm(false)} className="dq-btn dq-btn-outline flex-1">取消</button>
              <button onClick={handleSubmit} disabled={loading} className="dq-btn dq-btn-primary flex-1">
                {loading ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 提现记录 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="dq-card-title">提现记录</h2>
          <Link href="/profile/finance/withdrawals" className="flex items-center gap-0.5 text-xs text-[var(--brand)] hover:underline">
            查看全部
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recordsLoading ? (
          <div className="dq-card px-6 py-10 text-center text-[13px] text-[var(--ink-3)]">加载中...</div>
        ) : records.length === 0 ? (
          <div className="dq-card px-6 py-12 text-center">
            <FileTextIcon className="mx-auto mb-3 h-10 w-10 text-[var(--ink-4)]" />
            <p className="text-[13px] text-[var(--ink-3)]">暂无提现记录</p>
          </div>
        ) : (
          <div className="dq-card overflow-hidden">
            <div className="divide-y divide-[#EEF2F7]">
              {records.slice(0, 5).map(w => {
                const st = STATUS[w.status] || { label: w.status, badge: 'dq-badge dq-badge-gray' };
                const wFee = w.fee || '0.00';
                const actual = w.actual_amount != null && w.actual_amount !== '' ? w.actual_amount : (parseFloat(w.amount) - parseFloat(wFee)).toFixed(2);
                return (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 transition-colors hover:bg-[var(--surface-3)]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums text-[var(--ink)]">¥{parseFloat(w.amount).toFixed(2)}</span>
                        <span className={st.badge}>{st.label}</span>
                      </div>
                      <p className="mt-0.5 text-xs tabular-nums text-[var(--ink-4)]">
                        到账 ¥{parseFloat(actual).toFixed(2)}（手续费 ¥{wFee}）· {fmtTime(w.created_at)}
                      </p>
                      {w.status === 'rejected' && w.admin_note && (
                        <p className="mt-1 text-xs text-[var(--price)]">拒绝原因：{w.admin_note}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
