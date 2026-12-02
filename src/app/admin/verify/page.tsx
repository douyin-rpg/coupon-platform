'use client';

import { useEffect, useState, useCallback } from 'react';
import { XIcon } from '@/components/icons';

interface VerifyUser {
  id: string;
  username: string;
  real_name: string;
  id_card_name: string | null;
  id_card: string | null;
  id_card_front: string | null;
  id_card_back: string | null;
  id_card_front_url: string | null;
  id_card_back_url: string | null;
  verify_status: string;
  verify_rejected_reason: string | null;
  created_at: string;
}

export default function AdminVerifyPage() {
  const [users, setUsers] = useState<VerifyUser[]>([]);
  const [status, setStatus] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<VerifyUser | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/verify?status=${status}`);
      if (res.status === 401) { window.location.href = '/admin'; return; }
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, [status]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleAction = async (userId: string, action: string, reason?: string) => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action, reason }),
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        setSelectedUser(null);
        setRejectReason('');
        fetchUsers();
      } else {
        alert(data.error || '操作失败');
      }
    } catch { alert('网络错误'); }
    setActionLoading(false);
  };

  const statusMap: Record<string, { label: string; color: string }> = {
    pending: { label: '待审核', color: 'dq-badge-gray' },
    verified: { label: '已通过', color: 'dq-badge-brand' },
    rejected: { label: '已拒绝', color: 'dq-badge-red' },
    unverified: { label: '未认证', color: 'dq-badge-gray' },
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">实名认证审核</h1>
          <p className="admin-page-sub">审核用户实名信息与身份证件</p>
        </div>
      </div>

      {/* Status tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {['all', 'pending', 'verified', 'rejected'].map((s) => (
          <button key={s} onClick={() => { setStatus(s); setLoading(true); }}
            className={`dq-btn dq-btn-sm ${status === s ? 'dq-btn-primary' : 'dq-btn-outline'}`}>
            {s === 'all' ? '全部' : statusMap[s]?.label || s}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-10 text-center text-[13px] text-[var(--ink-4)]">加载中...</div>
      ) : users.length === 0 ? (
        <div className="py-10 text-center text-[13px] text-[var(--ink-3)]">暂无实名认证记录</div>
      ) : (
        <div className="dq-card overflow-hidden">
          <div className="admin-table-wrap">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">用户名</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">姓名</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">身份证号</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">身份证照片</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">状态</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="transition-colors">
                  <td className="px-4 py-3 text-gray-800">{u.username}</td>
                  <td className="px-4 py-3 text-gray-600">{u.id_card_name || '-'}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{u.id_card || '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {u.id_card_front_url ? (
                        <img src={u.id_card_front_url} alt="正面" className="h-10 w-16 cursor-pointer rounded border border-[var(--hairline)] object-cover transition-transform hover:scale-105"
                          onClick={() => setSelectedUser(u)} title="点击查看大图" />
                      ) : <span className="text-xs text-[var(--ink-4)]">无</span>}
                      {u.id_card_back_url ? (
                        <img src={u.id_card_back_url} alt="反面" className="h-10 w-16 cursor-pointer rounded border border-[var(--hairline)] object-cover transition-transform hover:scale-105"
                          onClick={() => setSelectedUser(u)} title="点击查看大图" />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`dq-badge ${statusMap[u.verify_status]?.color || 'dq-badge-gray'}`}>
                      {statusMap[u.verify_status]?.label || u.verify_status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => setSelectedUser(u)}
                      className="dq-btn dq-btn-sm dq-btn-primary">
                      审核
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Detail modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,24,35,0.45)] p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--ink)]">实名认证详情</h3>
              <button onClick={() => { setSelectedUser(null); setRejectReason(''); }}
                className="text-[var(--ink-4)] transition-colors hover:text-[var(--ink-2)]">
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--ink-3)]">用户名</p>
                  <p className="text-sm font-medium">{selectedUser.username}</p>
                </div>
                <div className="rounded-lg bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--ink-3)]">状态</p>
                  <span className={`dq-badge ${statusMap[selectedUser.verify_status]?.color}`}>
                    {statusMap[selectedUser.verify_status]?.label}
                  </span>
                </div>
              </div>
              <div className="rounded-lg bg-[var(--surface-2)] p-3">
                <p className="text-xs text-[var(--ink-3)]">真实姓名</p>
                <p className="text-sm font-medium">{selectedUser.id_card_name || '未填写'}</p>
              </div>
              <div className="rounded-lg bg-[var(--surface-2)] p-3">
                <p className="text-xs text-[var(--ink-3)]">身份证号</p>
                <p className="text-sm font-medium">{selectedUser.id_card || '未填写'}</p>
              </div>
              {selectedUser.verify_rejected_reason && (
                <div className="rounded-lg bg-[rgba(254,44,85,0.06)] p-3">
                  <p className="text-xs text-[var(--price)]">拒绝原因</p>
                  <p className="text-sm text-[var(--price)]">{selectedUser.verify_rejected_reason}</p>
                </div>
              )}
            </div>

            {(selectedUser.id_card_front_url || selectedUser.id_card_back_url) && (
              <div className="mb-4">
                <p className="mb-2 text-sm font-medium">身份证照片</p>
                <div className="grid grid-cols-2 gap-3">
                  {selectedUser.id_card_front_url && (
                    <div>
                      <p className="mb-1 text-xs text-[var(--ink-3)]">正面</p>
                      <img src={selectedUser.id_card_front_url} alt="身份证正面" className="w-full rounded-lg border border-[var(--hairline)]" />
                    </div>
                  )}
                  {selectedUser.id_card_back_url && (
                    <div>
                      <p className="mb-1 text-xs text-[var(--ink-3)]">反面</p>
                      <img src={selectedUser.id_card_back_url} alt="身份证反面" className="w-full rounded-lg border border-[var(--hairline)]" />
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedUser.verify_status === 'pending' && (
              <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
                <div className="flex gap-3">
                  <button onClick={() => handleAction(selectedUser.id, 'approve')}
                    disabled={actionLoading}
                    className="dq-btn dq-btn-primary flex-1">
                    审核通过
                  </button>
                  <button onClick={() => {
                    if (!rejectReason) { alert('请输入拒绝原因'); return; }
                    handleAction(selectedUser.id, 'reject', rejectReason);
                  }}
                    disabled={actionLoading || !rejectReason}
                    className="dq-btn dq-btn-danger flex-1">
                    拒绝
                  </button>
                </div>
                <input type="text" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="拒绝原因（拒绝时必填）" className="w-full" />
              </div>
            )}

            <div className="mt-4 flex gap-2 border-t border-[var(--hairline)] pt-4">
              <button onClick={() => handleAction(selectedUser.id, 'delete_verify')}
                disabled={actionLoading}
                className="dq-btn dq-btn-sm dq-btn-outline">
                删除实名信息
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
