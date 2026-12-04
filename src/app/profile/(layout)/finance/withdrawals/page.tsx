'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { FileTextIcon } from '@/components/icons';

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

const STATUS: Record<string, { label: string; badge: string; text: string }> = {
  pending: { label: '待审核', badge: 'dq-badge dq-badge-brand', text: '审核中，请耐心等待' },
  approved: { label: '已通过', badge: CYAN_BADGE, text: '提现已通过，请注意查收' },
  rejected: { label: '已拒绝', badge: 'dq-badge dq-badge-red', text: '提现未通过' },
};

export default function WithdrawalsPage() {
  const { user } = useAuth();
  const [records, setRecords] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    fetch('/api/user/withdrawals')
      .then(r => r.json())
      .then(d => setRecords(d.withdrawals || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const fmtTime = (t: string) => new Date(t).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <PageHeader
        breadcrumb={[{ label: '个人中心', href: '/profile' }, { label: '财务中心', href: '/profile/finance/withdraw' }, { label: '提现记录' }]}
        title="提现记录"
        description="查看提现申请进度、手续费与到账情况"
        actions={<span className="dq-badge dq-badge-gray">共 {records.length} 笔</span>}
      />

      {loading ? (
        <div className="dq-card px-6 py-16 text-center text-[13px] text-[var(--ink-3)]">加载中...</div>
      ) : records.length === 0 ? (
        <div className="dq-card px-6 py-16 text-center">
          <FileTextIcon className="mx-auto mb-3 h-12 w-12 text-[var(--ink-4)]" />
          <p className="text-[13px] text-[var(--ink-3)]">暂无提现记录</p>
        </div>
      ) : (
        <>
          {/* 桌面端表格 */}
          <div className="dq-card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface-2)] text-[13px] text-[var(--ink-3)]">
                    <th className="px-4 py-3 font-medium">提现金额</th>
                    <th className="px-4 py-3 font-medium">实际到账</th>
                    <th className="px-4 py-3 font-medium">收款账户</th>
                    <th className="px-4 py-3 font-medium">状态</th>
                    <th className="px-4 py-3 font-medium">申请时间</th>
                    <th className="px-4 py-3 font-medium">备注</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {records.map(w => {
                    const st = STATUS[w.status] || { label: w.status, badge: 'dq-badge dq-badge-gray', text: '' };
                    const fee = w.fee || '0.00';
                    const actual = w.actual_amount != null && w.actual_amount !== '' ? w.actual_amount : (parseFloat(w.amount) - parseFloat(fee)).toFixed(2);
                    return (
                      <tr key={w.id} className="h-12 transition-colors hover:bg-[var(--surface-3)]">
                        <td className="px-4 py-2.5 font-semibold tabular-nums text-[var(--ink)]">¥{parseFloat(w.amount).toFixed(2)}</td>
                        <td className="px-4 py-2.5 tabular-nums text-[var(--brand)]">
                          ¥{parseFloat(actual).toFixed(2)}
                          <span className="ml-1 text-xs text-[var(--ink-4)]">（手续费 ¥{fee}）</span>
                        </td>
                        <td className="px-4 py-2.5 text-[var(--ink-3)]">
                          {w.bank_name || '-'}（尾号{w.bank_card_number?.slice(-4) || '-'}）
                        </td>
                        <td className="px-4 py-2.5"><span className={st.badge}>{st.label}</span></td>
                        <td className="px-4 py-2.5 tabular-nums text-[var(--ink-3)]">{fmtTime(w.created_at)}</td>
                        <td className="px-4 py-2.5 text-xs text-[var(--ink-3)]">
                          {w.status === 'rejected' && w.admin_note ? (
                            <span className="text-[var(--price)]">拒绝原因：{w.admin_note}</span>
                          ) : w.status === 'approved' && w.processed_at ? (
                            <span>审核通过：{fmtTime(w.processed_at)}</span>
                          ) : (
                            <span className="text-[var(--ink-4)]">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 移动端卡片 */}
          <div className="space-y-3 md:hidden">
            {records.map(w => {
              const st = STATUS[w.status] || { label: w.status, badge: 'dq-badge dq-badge-gray', text: '' };
              const fee = w.fee || '0.00';
              const actual = w.actual_amount != null && w.actual_amount !== '' ? w.actual_amount : (parseFloat(w.amount) - parseFloat(fee)).toFixed(2);
              return (
                <div key={w.id} className="dq-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-semibold tabular-nums text-[var(--ink)]">¥{parseFloat(w.amount).toFixed(2)}</span>
                    <span className={st.badge}>{st.label}</span>
                  </div>
                  <p className="mt-1.5 text-xs tabular-nums text-[var(--ink-3)]">
                    手续费 ¥{fee}，预计到账 ¥{parseFloat(actual).toFixed(2)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--ink-4)]">
                    提现至 {w.bank_name || '-'}（尾号{w.bank_card_number?.slice(-4) || '-'}）· {fmtTime(w.created_at)}
                  </p>
                  {w.status === 'rejected' && w.admin_note && (
                    <div className="mt-2 rounded-lg border border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] px-3 py-2 text-xs text-[var(--price)]">
                      <span className="font-medium">拒绝原因：</span>{w.admin_note}
                    </div>
                  )}
                  {w.status === 'approved' && w.processed_at && (
                    <p className="mt-1 text-xs text-[var(--ink-4)]">审核通过时间：{fmtTime(w.processed_at)}</p>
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
