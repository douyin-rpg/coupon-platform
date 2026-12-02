'use client';

import { useEffect, useState } from 'react';
import AdminListPagination from '@/components/admin/list-pagination';

interface Transaction {
  id: string;
  user_id: string;
  type: string;
  amount: number;
  balance_after: number;
  description: string;
  transaction_no: string;
  reference_type: string | null;
  reference_id: string | null;
  created_at: string;
  users: {
    username: string;
    real_name: string;
  };
}

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  recharge: { label: '充值', color: 'dq-badge-brand' },
  admin_deposit: { label: '管理员充值', color: 'dq-badge-brand' },
  grab: { label: '抢券', color: 'dq-badge-red' },
  redemption: { label: '回兑', color: 'dq-badge-gray' },
  withdrawal: { label: '提现', color: 'dq-badge-gray' },
  withdraw: { label: '提现', color: 'dq-badge-gray' },
  withdraw_success: { label: '提现到账', color: 'dq-badge-brand' },
  withdrawal_rejected: { label: '提现退回', color: 'dq-badge-gray' },
  red_packet: { label: '红包', color: 'dq-badge-red' },
  deduction: { label: '扣款', color: 'dq-badge-gray' },
  admin_deduct: { label: '管理员扣款', color: 'dq-badge-gray' },
};

export default function AdminTransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [type, setType] = useState('');
  const [transactionNo, setTransactionNo] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortKey, setSortKey] = useState('created_at');

  const pageSize = 50;

  useEffect(() => {
    fetchTransactions();
  }, [page, type, transactionNo, startDate, endDate, sortKey]);

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      });
      if (type) params.set('type', type);
      if (transactionNo) params.set('transactionNo', transactionNo);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const sortField = sortKey.startsWith('amount') ? 'amount' : 'created_at';
      const sortOrder = sortKey === 'amount_asc' ? 'asc' : 'desc';
      params.set('sort', sortField);
      params.set('order', sortOrder);

      const res = await fetch(`/api/admin/transactions?${params}`);
      if (res.status === 401) {
        window.location.href = '/admin';
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setTransactions(data.transactions || []);
        setTotal(data.total || 0);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const formatAmount = (amount: number) => {
    const yuan = Math.abs(amount);
    const sign = amount >= 0 ? '+' : '-';
    return `${sign}¥${yuan.toFixed(2)}`;
  };

  const formatTime = (time: string) => {
    return new Date(time).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">资金明细</h1>
          <p className="admin-page-sub">查看所有用户的交易流水记录</p>
        </div>
      </div>

      {/* 筛选栏 */}
      <div className="dq-card mb-6 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-[var(--ink-3)]">交易类型</label>
            <select
              value={type}
              onChange={(e) => { setType(e.target.value); setPage(1); }}
              className="w-full"
            >
              <option value="">全部类型</option>
              <option value="admin_deposit">管理员充值</option>
              <option value="recharge">充值</option>
              <option value="grab">抢券</option>
              <option value="redemption">回兑</option>
              <option value="withdraw">提现</option>
              <option value="withdrawal_rejected">提现退回</option>
              <option value="red_packet">红包</option>
              <option value="admin_deduct">管理员扣款</option>
              <option value="deduction">扣款</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--ink-3)]">流水号</label>
            <input
              type="text"
              value={transactionNo}
              onChange={(e) => setTransactionNo(e.target.value)}
              onBlur={() => setPage(1)}
              placeholder="搜索流水号"
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--ink-3)]">开始日期</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--ink-3)]">结束日期</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--ink-3)]">排序</label>
            <select
              value={sortKey}
              onChange={(e) => { setSortKey(e.target.value); setPage(1); }}
              className="w-full"
            >
              <option value="created_at">最新优先</option>
              <option value="amount_desc">金额从高到低</option>
              <option value="amount_asc">金额从低到高</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => { setType(''); setTransactionNo(''); setStartDate(''); setEndDate(''); setSortKey('created_at'); setPage(1); }}
              className="dq-btn dq-btn-outline w-full"
            >
              重置筛选
            </button>
          </div>
        </div>
      </div>

      {/* 统计 */}
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="dq-card p-4">
          <p className="text-xs text-[var(--ink-3)]">总记录数</p>
          <p className="mt-1 text-[26px] font-semibold leading-none tabular-nums text-[var(--ink)]">{total}</p>
        </div>
        <div className="dq-card p-4">
          <p className="text-xs text-[var(--ink-3)]">本页充值笔数</p>
          <p className="mt-1 text-[26px] font-semibold leading-none tabular-nums text-[var(--brand)]">
            {transactions.filter(t => t.type === 'recharge' || t.type === 'admin_deposit').length}
          </p>
        </div>
        <div className="dq-card p-4">
          <p className="text-xs text-[var(--ink-3)]">本页抢券笔数</p>
          <p className="mt-1 text-[26px] font-semibold leading-none tabular-nums text-[var(--price)]">
            {transactions.filter(t => t.type === 'grab').length}
          </p>
        </div>
        <div className="dq-card p-4">
          <p className="text-xs text-[var(--ink-3)]">本页提现笔数</p>
          <p className="mt-1 text-[26px] font-semibold leading-none tabular-nums text-[var(--ink)]">
            {transactions.filter(t => t.type === 'withdraw' || t.type === 'withdrawal' || t.type === 'withdraw_success' || t.type === 'withdrawal_rejected').length}
          </p>
        </div>
      </div>

      {/* 表格 */}
      <div className="dq-card overflow-hidden">
        <div className="admin-table-wrap">
          <table className="w-full min-w-[880px]">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">流水号</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">用户</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">类型</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">金额</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">余额</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">说明</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">时间</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-[var(--ink-4)]">加载中...</td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-[var(--ink-4)]">暂无记录</td>
                </tr>
              ) : (
                transactions.map((txn) => {
                  const typeInfo = TYPE_LABELS[txn.type] || { label: txn.type, color: 'dq-badge-gray' };
                  return (
                    <tr key={txn.id} className="transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-gray-600">{txn.transaction_no || '-'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-[13px] font-medium text-gray-900">{txn.users?.username || '-'}</p>
                          <p className="text-xs text-gray-400">{txn.users?.real_name || '-'}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`dq-badge ${typeInfo.color}`}>{typeInfo.label}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[13px] font-semibold ${txn.amount >= 0 ? 'text-[var(--brand)]' : 'text-[var(--price)]'}`}>
                          {formatAmount(txn.amount)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[13px] text-gray-600">¥{Number(txn.balance_after).toFixed(2)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-gray-500">{txn.description || '-'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-gray-400">{formatTime(txn.created_at)}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
      </div>
    </div>
  );
}
