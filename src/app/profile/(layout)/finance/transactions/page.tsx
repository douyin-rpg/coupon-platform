'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { FileTextIcon } from '@/components/icons';

import { PageHeader } from '@/components/profile/ui';
interface Transaction {
  id: string;
  type: string;
  amount: number;
  balance_after: number;
  description: string | null;
  transaction_no: string | null;
  created_at: string;
}

export default function TransactionsPage() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/user/transactions').then(r => r.json()).then(d => setTransactions(d.transactions || [])).catch(() => {});
  }, [user]);

  const formatTime = (iso: string) => new Date(iso).toLocaleString();

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <PageHeader
        breadcrumb={[{ label: '个人中心', href: '/profile' }, { label: '财务中心', href: '/profile/finance/withdraw' }, { label: '资金明细' }]}
        title="资金明细"
        description="查看账户收支记录与每笔交易后的账户余额"
        actions={<span className="dq-badge dq-badge-gray">共 {transactions.length} 笔</span>}
      />

      {transactions.length === 0 ? (
        <div className="dq-card px-6 py-16 text-center">
          <FileTextIcon className="mx-auto mb-3 h-12 w-12 text-[var(--ink-4)]" />
          <p className="text-[13px] text-[var(--ink-3)]">暂无记录</p>
        </div>
      ) : (
        <>
          {/* 桌面端表格 */}
          <div className="dq-card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface-2)] text-[13px] text-[var(--ink-3)]">
                    <th className="px-4 py-3 font-medium">说明</th>
                    <th className="px-4 py-3 font-medium">交易时间</th>
                    <th className="px-4 py-3 font-medium">流水号</th>
                    <th className="px-4 py-3 text-right font-medium">金额</th>
                    <th className="px-4 py-3 text-right font-medium">余额</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {transactions.map(t => (
                    <tr key={t.id} className="h-12 transition-colors hover:bg-[var(--surface-3)]">
                      <td className="px-4 py-2.5 font-medium text-[var(--ink)]">{t.description || t.type}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[var(--ink-3)]">{formatTime(t.created_at)}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-[var(--ink-4)]">{t.transaction_no || '-'}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${t.amount >= 0 ? 'text-[#0B7F8C]' : 'text-[var(--price)]'}`}>
                        {t.amount >= 0 ? '+' : ''}{Number(t.amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--ink-2)]">{Number(t.balance_after).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 移动端卡片 */}
          <div className="space-y-3 md:hidden">
            {transactions.map(t => (
              <div key={t.id} className="dq-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--ink)]">{t.description || t.type}</p>
                    <p className="mt-1 text-xs tabular-nums text-[var(--ink-4)]">{formatTime(t.created_at)}</p>
                    {t.transaction_no && (
                      <p className="mt-0.5 break-all font-mono text-xs text-[var(--ink-4)]">流水号: {t.transaction_no}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-semibold tabular-nums ${t.amount >= 0 ? 'text-[#0B7F8C]' : 'text-[var(--price)]'}`}>
                      {t.amount >= 0 ? '+' : ''}{Number(t.amount).toFixed(2)}
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-[var(--ink-4)]">余额 {Number(t.balance_after).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
