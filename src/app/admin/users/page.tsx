'use client';

import { useEffect, useState, useCallback } from 'react';
import AdminListPagination from '@/components/admin/list-pagination';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface User {
  id: string;
  username: string;
  real_name: string;
  verify_status: string;
  bank_bound: boolean;
  bank_account_name: string | null;
  bank_card_number: string | null;
  bank_name: string | null;
  balance: string;
  credit_score: number;
  login_frozen: boolean;
  funds_frozen: boolean;
  register_ip: string | null;
  last_login_ip: string | null;
  last_login_at: string | null;
  is_online: boolean;
  created_at: string;
  has_password: boolean;
  has_payment_password: boolean;
  id_card: string | null;
  id_card_name: string | null;
  id_card_front: string | null;
  id_card_back: string | null;
  id_card_front_url?: string | null;
  id_card_back_url?: string | null;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionOpen, setActionOpen] = useState(false);
  const [actionType, setActionType] = useState<'reset_login_password' | 'reset_payment_password' | 'add_balance' | 'deduct_balance' | 'update_credit_score' | 'send_red_packet'>('reset_login_password');
  const [newValue, setNewValue] = useState('');
  const [rechargeType, setRechargeType] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showPasswords, setShowPasswords] = useState(false);
  const [redPacketOpen, setRedPacketOpen] = useState(false);
  const [redPacketAmount, setRedPacketAmount] = useState('');
  const [redPacketNote, setRedPacketNote] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteUser, setDeleteUser] = useState<User | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const pageSize = 50;
  const USER_SORTS = [
    { key: 'created_at', label: '最新注册' },
    { key: 'balance_desc', label: '余额从高到低' },
    { key: 'balance_asc', label: '余额从低到高' },
    { key: 'last_login_at', label: '最近登录' },
  ];
  const sortOptions = USER_SORTS;
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortKey, setSortKey] = useState('created_at');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const refreshUsers = useCallback(async () => {
    try {
      const sortParam = sortKey.startsWith('balance') ? 'balance' : sortKey;
      const orderParam = sortKey === 'balance_asc' ? 'asc' : 'desc';
      const res = await fetch(`/api/admin/users?page=${page}&pageSize=${pageSize}&sort=${sortParam}&order=${orderParam}&search=${encodeURIComponent(search)}`);
      if (res.status === 401) { window.location.href = '/admin'; return; }
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setTotal(data.total || 0);
      }
    } catch {
      // ignore
    }
  }, [page, sortKey, search]);

  useEffect(() => { refreshUsers(); }, [refreshUsers]);

  const handleSearch = () => {
    setSearch(searchInput.trim());
    setPage(1);
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearch('');
    setPage(1);
  };

  const handleDeleteUser = async () => {
    if (!deleteUser) return;
    if (deleteConfirm.trim() !== deleteUser.username) {
      setDeleteError('请输入正确的用户名');
      return;
    }
    setDeleteLoading(true);
    setDeleteError('');
    try {
      const res = await fetch(`/api/admin/users/${deleteUser.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmUsername: deleteConfirm.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDeleteOpen(false);
        setDeleteUser(null);
        setDeleteConfirm('');
        setMessage({ type: 'success', text: `用户 ${deleteUser.username} 已删除` });
        setPage(1);
        refreshUsers();
      } else {
        setDeleteError(data.error || '删除失败');
      }
    } catch {
      setDeleteError('网络错误，请重试');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleAction = async () => {
    if (!selectedUser || !newValue) return;
    setLoading(true);
    setMessage(null);
    try {
      // 发红包使用独立的API
      if (actionType === 'send_red_packet') {
        const res = await fetch('/api/admin/red-packet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: selectedUser.id, amount: parseFloat(newValue), note }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setMessage({ type: 'success', text: data.message || '红包发送成功' });
          setActionOpen(false);
          setNewValue('');
          setNote('');
          refreshUsers();
        } else {
          setMessage({ type: 'error', text: data.error || '发送失败' });
        }
      } else {
        const res = await fetch(`/api/admin/users/${selectedUser.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: actionType, newPassword: actionType === 'reset_login_password' ? newValue : undefined, newPaymentPassword: actionType === 'reset_payment_password' ? newValue : undefined, amount: (actionType === 'add_balance' || actionType === 'deduct_balance') ? newValue : undefined, rechargeType: actionType === 'add_balance' ? rechargeType : undefined, credit_score: actionType === 'update_credit_score' ? parseInt(newValue) : undefined, note }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setMessage({ type: 'success', text: data.message || '操作成功' });
          setActionOpen(false);
          setNewValue('');
          setNote('');
          refreshUsers();
        } else {
          setMessage({ type: 'error', text: data.error || '操作失败' });
        }
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setLoading(false);
    }
  };

  const toggleFreeze = async (userId: string, type: 'login_frozen' | 'funds_frozen', currentState: boolean) => {
    try {
      const action = type === 'login_frozen' ? 'toggle_login_freeze' : 'toggle_funds_freeze';
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, [type]: !currentState }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage({ type: 'success', text: data.message });
        refreshUsers();
      } else {
        setMessage({ type: 'error', text: data.error || '操作失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    }
  };

  const [ipGeo, setIpGeo] = useState<Record<string, string>>({});

  const resolveIp = async (ip: string) => {
    if (!ip || ip === '-' || ipGeo[ip]) return;
    try {
      const res = await fetch(`/api/geo-ip?ip=${encodeURIComponent(ip)}`);
      const data = await res.json();
      if (data.location) {
        setIpGeo(prev => ({ ...prev, [ip]: data.location }));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    users.forEach(u => {
      if (u.register_ip) resolveIp(u.register_ip);
      if (u.last_login_ip) resolveIp(u.last_login_ip);
    });
  }, [users]);

  const actionLabels: Record<string, { title: string; label: string; placeholder: string; description: string }> = {
    reset_login_password: { title: '重置登录密码', label: '新登录密码', placeholder: '请输入新密码', description: '重置用户的登录密码' },
    reset_payment_password: { title: '重置支付密码', label: '新支付密码', placeholder: '请输入新支付密码', description: '重置用户的余额支付密码' },
    add_balance: { title: '充值余额', label: '充值金额', placeholder: '请输入充值金额', description: '增加用户余额' },
    deduct_balance: { title: '扣款', label: '扣款金额', placeholder: '请输入扣款金额', description: '从用户余额中扣款' },
    update_credit_score: { title: '修改信用分', label: '信用分', placeholder: '请输入信用分', description: '修改用户信用分' },
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">用户管理</h1>
          <p className="admin-page-sub">查看用户资料、资金与账号状态</p>
        </div>
        <div className="admin-page-actions">
          <span className="dq-badge dq-badge-gray dq-badge-lg">共 {total} 位用户</span>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-[220px] flex-1 items-center gap-2">
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
            placeholder="搜索用户名，如 lyz2023"
            className="dq-input h-9 w-full max-w-[260px] text-[13px]"
          />
          <button onClick={handleSearch} className="dq-btn dq-btn-primary h-9 shrink-0 px-4 text-xs">搜索</button>
          {(search || searchInput) && (
            <button onClick={clearSearch} className="dq-btn dq-btn-ghost h-9 shrink-0 px-2 text-xs">清除</button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-[var(--ink-4)]">
            {search ? `搜索「${search}」共 ${total} 条` : `按时间倒序展示，每页 ${pageSize} 条最新数据`}
          </p>
          <label className="flex items-center gap-2 text-xs text-[var(--ink-3)]">
            排序：
            <select value={sortKey} onChange={(e) => { setSortKey(e.target.value); setPage(1); }} className="dq-input h-8 w-auto py-0 text-xs">
              {sortOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </label>
        </div>
      </div>

        {message && (
          <div className={`mb-4 rounded-lg px-3 py-2.5 text-[13px] ${message.type === 'success' ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]'}`}>
            {message.text}
          </div>
        )}

        <div className="dq-card overflow-x-auto">
          <div className="admin-table-wrap">
          <table className="w-full min-w-[980px]">
            <thead>
              <tr className="border-b border-[var(--hairline)]">
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">用户名</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">姓名</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">状态</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">余额</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">信用分</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">IP</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500">在线</th>
                <th className="px-3 py-3 text-right text-xs font-medium text-gray-500">操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="transition-colors">
                  <td className="px-3 py-3 text-[13px] font-medium">{u.username}</td>
                  <td className="px-3 py-3 text-[13px] text-gray-600">{u.real_name}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-1">
                      {u.verify_status === 'verified' ? (
                        <span className="dq-badge dq-badge-brand w-fit">已认证</span>
                      ) : u.verify_status === 'pending' ? (
                        <span className="dq-badge dq-badge-gray w-fit">审核中</span>
                      ) : (
                        <span className="dq-badge dq-badge-gray w-fit">未认证</span>
                      )}
                      <div className="flex gap-1">
                        {u.login_frozen && <span className="dq-badge dq-badge-red">登录冻结</span>}
                        {u.funds_frozen && <span className="dq-badge dq-badge-red">资金冻结</span>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-[13px] font-semibold tabular-nums">¥{parseFloat(u.balance).toFixed(2)}</td>
                  <td className="px-3 py-3">
                    <span className="dq-badge dq-badge-gray">{u.credit_score ?? 500}</span>
                  </td>
                  <td className="px-3 py-3 text-[12px] text-gray-400">
                    <div>
                      {u.last_login_ip || '-'}
                      {u.last_login_ip && ipGeo[u.last_login_ip] && (
                        <span className="block text-blue-500 text-[10px]">{ipGeo[u.last_login_ip]}</span>
                      )}
                    </div>
                    <div className="text-gray-300">
                      注册: {u.register_ip || '-'}
                      {u.register_ip && ipGeo[u.register_ip] && (
                        <span className="block text-blue-400 text-[10px]">{ipGeo[u.register_ip]}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {u.is_online ? (
                      <span className="inline-flex items-center gap-1 text-xs text-green-600">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                        在线
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">离线</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        onClick={() => { setSelectedUser(u); setDetailOpen(true); }}
                        className="dq-btn dq-btn-sm dq-btn-outline"
                      >
                        详情
                      </button>
                      <button
                        onClick={() => toggleFreeze(u.id, 'login_frozen', u.login_frozen)}
                        className={`dq-btn dq-btn-sm ${u.login_frozen ? 'dq-btn-outline' : 'dq-btn-danger'}`}
                      >
                        {u.login_frozen ? '解冻登录' : '冻结登录'}
                      </button>
                      <button
                        onClick={() => toggleFreeze(u.id, 'funds_frozen', u.funds_frozen)}
                        className={`dq-btn dq-btn-sm ${u.funds_frozen ? 'dq-btn-outline' : 'dq-btn-danger'}`}
                      >
                        {u.funds_frozen ? '解冻资金' : '冻结资金'}
                      </button>
                      <button
                        onClick={() => { setSelectedUser(u); setActionType('add_balance'); setNewValue(''); setActionOpen(true); }}
                        className="dq-btn dq-btn-sm dq-btn-primary"
                      >
                        充值
                      </button>
                      <button
                        onClick={() => { setSelectedUser(u); setActionType('deduct_balance'); setNewValue(''); setActionOpen(true); }}
                        className="dq-btn dq-btn-sm dq-btn-danger"
                      >
                        扣款
                      </button>
                      <button
                        onClick={() => { setDeleteUser(u); setDeleteConfirm(''); setDeleteError(''); setDeleteOpen(true); }}
                        className="dq-btn dq-btn-sm dq-btn-danger"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {total === 0 && (
            <div className="py-14 text-center text-[13px] text-[var(--ink-4)]">{search ? `没有找到用户名包含「${search}」的用户` : "暂无注册用户"}</div>
          )}
          {total > 0 && (
            <AdminListPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
          )}
        </div>

      {/* User Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg rounded-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>用户详情</DialogTitle>
            <DialogDescription>{selectedUser?.username}（{selectedUser?.real_name}）</DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4 py-2 text-sm">
              {/* 基本信息 */}
              <div className="rounded-xl bg-[var(--surface-2)] p-4 space-y-3">
                <h4 className="font-semibold text-gray-700">基本信息</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-gray-400">用户名：</span>{selectedUser.username}</div>
                  <div><span className="text-gray-400">真实姓名：</span>{selectedUser.real_name}</div>
                  <div><span className="text-gray-400">余额：</span><span className="font-semibold text-[var(--brand)]">¥{parseFloat(selectedUser.balance).toFixed(2)}</span></div>
                  <div><span className="text-gray-400">信用分：</span>{selectedUser.credit_score ?? 500}</div>
                  <div><span className="text-gray-400">注册时间：</span>{new Date(selectedUser.created_at).toLocaleString()}</div>
                  <div><span className="text-gray-400">在线状态：</span>
                    {selectedUser.is_online ? (
                      <span className="text-green-600">在线</span>
                    ) : (
                      <span className="text-gray-400">离线</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 认证信息 */}
              <div className="rounded-xl bg-[var(--surface-2)] p-4 space-y-3">
                <h4 className="font-semibold text-gray-700">认证信息</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-gray-400">认证状态：</span>
                    {selectedUser.verify_status === 'verified' ? '已认证' : selectedUser.verify_status === 'pending' ? '审核中' : '未认证'}
                  </div>
                  <div><span className="text-gray-400">收款账户：</span>
                    {selectedUser.bank_bound ? `${selectedUser.bank_name}` : '未绑定'}
                  </div>
                  {selectedUser.id_card_name && (
                    <div><span className="text-gray-400">实名姓名：</span>{selectedUser.id_card_name}</div>
                  )}
                  {selectedUser.id_card && (
                    <div className="col-span-2"><span className="text-gray-400">身份证号：</span><span className="font-mono">{selectedUser.id_card}</span></div>
                  )}
                  {selectedUser.bank_bound && selectedUser.bank_card_number && (
                    <>
                      <div><span className="text-gray-400">持卡人：</span>{selectedUser.bank_account_name || '-'}</div>
                      <div><span className="text-gray-400">银行卡号：</span>
                        <span className="font-mono">{selectedUser.bank_card_number}</span>
                      </div>
                    </>
                  )}
                </div>
                {/* 身份证照片 */}
                {((selectedUser.id_card_front_url || selectedUser.id_card_front) || (selectedUser.id_card_back_url || selectedUser.id_card_back)) && (
                  <div className="mt-3">
                    <div className="text-gray-400 mb-2">身份证照片：</div>
                    <div className="flex gap-3">
                      {(selectedUser.id_card_front_url || selectedUser.id_card_front) && (
                        <div className="flex-1">
                          <div className="text-xs text-gray-500 mb-1">正面</div>
                          <img
                            src={selectedUser.id_card_front_url || selectedUser.id_card_front || undefined}
                            alt="身份证正面"
                            className="w-full h-24 object-cover rounded-lg border border-gray-200 cursor-pointer hover:opacity-80"
                            onClick={() => window.open(selectedUser.id_card_front_url || selectedUser.id_card_front!, '_blank')}
                          />
                        </div>
                      )}
                      {(selectedUser.id_card_back_url || selectedUser.id_card_back) && (
                        <div className="flex-1">
                          <div className="text-xs text-gray-500 mb-1">背面</div>
                          <img
                            src={selectedUser.id_card_back_url || selectedUser.id_card_back || undefined}
                            alt="身份证背面"
                            className="w-full h-24 object-cover rounded-lg border border-gray-200 cursor-pointer hover:opacity-80"
                            onClick={() => window.open(selectedUser.id_card_back_url || selectedUser.id_card_back!, '_blank')}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 密码信息 */}
              <div className="rounded-xl bg-[var(--surface-2)] p-4 space-y-3">
                <h4 className="font-semibold text-gray-700">密码信息</h4>
                <div className="grid grid-cols-1 gap-3">
                  <div className="flex items-center justify-between">
                    <div><span className="text-gray-400">登录密码：</span>
                      <span className={`text-xs font-medium ${selectedUser.has_password ? 'text-green-600' : 'text-red-500'}`}>
                        {selectedUser.has_password ? '已设置' : '未设置'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div><span className="text-gray-400">支付密码：</span>
                      <span className={`text-xs font-medium ${selectedUser.has_payment_password ? 'text-green-600' : 'text-red-500'}`}>
                        {selectedUser.has_payment_password ? '已设置' : '未设置'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* IP和登录信息 */}
              <div className="rounded-xl bg-[var(--surface-2)] p-4 space-y-3">
                <h4 className="font-semibold text-gray-700">登录信息</h4>
                <div className="grid grid-cols-1 gap-3">
                  <div><span className="text-gray-400">注册IP：</span>{selectedUser.register_ip || '未知'} {selectedUser.register_ip && ipGeo[selectedUser.register_ip] && <span className="text-blue-500 text-xs ml-1">({ipGeo[selectedUser.register_ip]})</span>}</div>
                  <div><span className="text-gray-400">最后登录IP：</span>{selectedUser.last_login_ip || '未知'} {selectedUser.last_login_ip && ipGeo[selectedUser.last_login_ip] && <span className="text-blue-500 text-xs ml-1">({ipGeo[selectedUser.last_login_ip]})</span>}</div>
                  <div><span className="text-gray-400">最后登录时间：</span>{selectedUser.last_login_at ? new Date(selectedUser.last_login_at).toLocaleString() : '从未登录'}</div>
                </div>
              </div>

              {/* 限制状态 */}
              <div className="rounded-xl bg-[var(--surface-2)] p-4 space-y-3">
                <h4 className="font-semibold text-gray-700">限制状态</h4>
                <div className="flex gap-3">
                  <div className={`flex-1 rounded-lg p-3 text-center ${selectedUser.login_frozen ? 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>
                    <div className="text-lg font-bold">{selectedUser.login_frozen ? '已冻结' : '正常'}</div>
                    <div className="text-xs mt-1">登录状态</div>
                    <button
                      onClick={() => toggleFreeze(selectedUser.id, 'login_frozen', selectedUser.login_frozen)}
                      className={`dq-btn dq-btn-sm mt-2 ${selectedUser.login_frozen ? 'dq-btn-primary' : 'dq-btn-danger'}`}
                    >
                      {selectedUser.login_frozen ? '解冻登录' : '冻结登录'}
                    </button>
                  </div>
                  <div className={`flex-1 rounded-lg p-3 text-center ${selectedUser.funds_frozen ? 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>
                    <div className="text-lg font-bold">{selectedUser.funds_frozen ? '已冻结' : '正常'}</div>
                    <div className="text-xs mt-1">资金状态</div>
                    <button
                      onClick={() => toggleFreeze(selectedUser.id, 'funds_frozen', selectedUser.funds_frozen)}
                      className={`dq-btn dq-btn-sm mt-2 ${selectedUser.funds_frozen ? 'dq-btn-primary' : 'dq-btn-danger'}`}
                    >
                      {selectedUser.funds_frozen ? '解冻资金' : '冻结资金'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 快捷操作 */}
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { setDetailOpen(false); setActionType('reset_login_password'); setNewValue(''); setActionOpen(true); }} className="dq-btn dq-btn-sm dq-btn-outline">重置登录密码</button>
                <button onClick={() => { setDetailOpen(false); setActionType('reset_payment_password'); setNewValue(''); setActionOpen(true); }} className="dq-btn dq-btn-sm dq-btn-outline">重置支付密码</button>
                <button onClick={() => { setDetailOpen(false); setActionType('add_balance'); setNewValue(''); setRechargeType(''); setActionOpen(true); }} className="dq-btn dq-btn-sm dq-btn-primary">充值余额</button>
                <button onClick={() => { setDetailOpen(false); setActionType('deduct_balance'); setNewValue(''); setActionOpen(true); }} className="dq-btn dq-btn-sm dq-btn-danger">扣款</button>
                <button onClick={() => { setDetailOpen(false); setActionType('send_red_packet'); setNewValue(''); setRechargeType(''); setNote(''); setActionOpen(true); }} className="dq-btn dq-btn-sm dq-btn-soft">发红包</button>
                <button onClick={() => { setDetailOpen(false); setActionType('update_credit_score'); setNewValue(String(selectedUser.credit_score ?? 500)); setActionOpen(true); }} className="dq-btn dq-btn-sm dq-btn-outline col-span-2">修改信用分</button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Action Dialog */}
      <Dialog open={actionOpen} onOpenChange={setActionOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{actionLabels[actionType]?.title}</DialogTitle>
            <DialogDescription>
              用户：{selectedUser?.username}（{selectedUser?.real_name}） · 当前余额：¥{selectedUser ? parseFloat(selectedUser.balance).toFixed(2) : '0.00'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="bg-amber-50 rounded-lg p-3 text-xs text-amber-700">
              {actionLabels[actionType]?.description}
            </div>
            <div className="space-y-2">
              <Label>{actionLabels[actionType]?.label}</Label>
              <Input
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder={actionLabels[actionType]?.placeholder}
                className="rounded-xl"
              />
            </div>
            {(actionType === 'add_balance' || actionType === 'deduct_balance') && (
              <div className="space-y-2">
                <Label>备注</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="可选备注"
                  className="rounded-xl"
                />
              </div>
            )}
            {actionType === 'add_balance' && (
              <div className="space-y-2">
                <Label>充值类型</Label>
                <Input
                  value={rechargeType}
                  onChange={(e) => setRechargeType(e.target.value)}
                  placeholder="如：活动奖励、后台充值、红包等"
                  className="rounded-xl"
                />
              </div>
            )}
            {actionType === 'send_red_packet' && (
              <div className="space-y-2">
                <Label>红包金额（元）</Label>
                <Input
                  type="number"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder="输入红包金额"
                  className="rounded-xl"
                />
                <Label>红包备注</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="如：新年红包、活动奖励等"
                  className="rounded-xl"
                />
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-100 rounded-lg p-2.5 leading-relaxed">
                  💡 发送后红包将进入用户的「待领取」列表，用户在前端点击领取后才入账余额，并生成资金明细记录。
                </p>
              </div>
            )}
            {message && message.type === 'error' && (
              <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg">{message.text}</p>
            )}
            <button
              className={`dq-btn w-full ${actionType.includes('deduct') ? 'dq-btn-danger' : 'dq-btn-primary'}`}
              onClick={handleAction}
              disabled={loading || !newValue}
            >
              {loading ? '处理中...' : '确认'}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 删除用户确认弹窗 */}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) {
            setDeleteUser(null);
            setDeleteConfirm('');
            setDeleteError('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>删除用户</DialogTitle>
            <DialogDescription>该操作不可恢复，请谨慎操作</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-[13px] leading-relaxed text-gray-600">
              将永久删除用户 <b>{deleteUser?.username}</b>
              {deleteUser?.real_name ? `（${deleteUser.real_name}）` : ''}
              及其订单、回兑、提现、资金明细、客服会话、证件照等全部数据。
            </p>
            <p className="text-xs text-[var(--price)]">⚠️ 此操作不可恢复！</p>
            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm">
                请输入用户名 <span className="font-mono">{deleteUser?.username}</span> 确认
              </Label>
              <Input
                id="delete-confirm"
                value={deleteConfirm}
                onChange={(e) => { setDeleteConfirm(e.target.value); setDeleteError(''); }}
                placeholder={deleteUser ? `请输入 ${deleteUser.username}` : ''}
                autoComplete="off"
                className="rounded-xl"
              />
            </div>
            {deleteError && <p className="text-xs text-[var(--price)]">{deleteError}</p>}
            <div className="flex gap-2 pt-1">
              <button
                className="dq-btn dq-btn-outline flex-1"
                onClick={() => setDeleteOpen(false)}
                disabled={deleteLoading}
              >
                取消
              </button>
              <button
                className="dq-btn dq-btn-danger flex-1"
                onClick={handleDeleteUser}
                disabled={deleteLoading || !deleteConfirm.trim() || deleteConfirm.trim() !== deleteUser?.username}
              >
                {deleteLoading ? '删除中...' : '确认删除'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
