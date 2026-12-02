'use client';

import { useState, useEffect, useCallback } from 'react';
import { PlusIcon, TrashIcon, EditIcon } from '@/components/icons';

interface InviteCode {
  id: number;
  code: string;
  description: string;
  is_active: boolean;
  created_at: string;
}

export default function InviteCodesPage() {
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editCode, setEditCode] = useState<InviteCode | null>(null);
  const [form, setForm] = useState({ code: '', description: '', is_active: true });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fetchCodes = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/invite-codes');
      const data = await res.json();
      if (data.codes) setCodes(data.codes);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCodes(); }, [fetchCodes]);

  const handleSubmit = async () => {
    if (!form.code.trim()) { setError('邀请码不能为空'); return; }
    setSubmitting(true);
    setError('');
    try {
      if (editCode) {
        const res = await fetch(`/api/admin/invite-codes/${editCode.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (!res.ok) { setError(data.error || '更新失败'); return; }
      } else {
        const res = await fetch('/api/admin/invite-codes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (!res.ok) { setError(data.error || '创建失败'); return; }
      }
      setShowDialog(false);
      setEditCode(null);
      setForm({ code: '', description: '', is_active: true });
      fetchCodes();
    } catch (err) {
      console.error(err);
      setError('操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除此邀请码？')) return;
    try {
      await fetch(`/api/admin/invite-codes/${id}`, { method: 'DELETE' });
      fetchCodes();
    } catch (err) {
      console.error(err);
    }
  };

  const openEdit = (code: InviteCode) => {
    setEditCode(code);
    setForm({ code: code.code, description: code.description || '', is_active: code.is_active });
    setShowDialog(true);
    setError('');
  };

  const openCreate = () => {
    setEditCode(null);
    setForm({ code: '', description: '', is_active: true });
    setShowDialog(true);
    setError('');
  };

  if (loading) {
    return <div className="admin-page flex h-64 items-center justify-center text-[13px] text-[var(--ink-4)]">加载中...</div>;
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">邀请码管理</h1>
          <p className="admin-page-sub">维护用户首次访问所需的邀请码</p>
        </div>
        <div className="admin-page-actions">
          <button
            onClick={openCreate}
            className="dq-btn dq-btn-primary"
          >
            <PlusIcon className="h-4 w-4" /> 新增邀请码
          </button>
        </div>
      </div>

      <div className="dq-card overflow-hidden">
        <div className="admin-table-wrap">
          <table className="w-full min-w-[720px]">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">ID</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">邀请码</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">描述</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">状态</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">创建时间</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">操作</th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <tr key={c.id} className="transition-colors">
                  <td className="px-4 py-3 text-sm">{c.id}</td>
                  <td className="px-4 py-3 text-sm font-mono font-semibold text-[var(--brand)]">{c.code}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{c.description || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`dq-badge ${c.is_active ? 'dq-badge-brand' : 'dq-badge-red'}`}>
                      {c.is_active ? '有效' : '已禁用'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {new Date(c.created_at).toLocaleDateString('zh-CN')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(c)} className="admin-table-action" title="编辑">
                        <EditIcon className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDelete(c.id)} className="admin-table-action admin-table-action-danger" title="删除">
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {codes.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-[13px] text-[var(--ink-4)]">暂无邀请码</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 新增/编辑弹窗 */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,24,35,0.45)] p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6">
            <h2 className="mb-4 text-[17px] font-semibold text-[var(--ink)]">{editCode ? '编辑邀请码' : '新增邀请码'}</h2>
            {error && <div className="mb-3 rounded-lg bg-[rgba(254,44,85,0.08)] p-2 text-[13px] text-[var(--price)]">{error}</div>}
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">邀请码</label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full"
                  placeholder="请输入邀请码"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">描述</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full"
                  placeholder="可选描述"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                <label htmlFor="is_active" className="text-[13px]">启用</label>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => { setShowDialog(false); setEditCode(null); }} className="dq-btn dq-btn-outline">取消</button>
              <button onClick={handleSubmit} disabled={submitting} className="dq-btn dq-btn-primary">
                {submitting ? '提交中...' : '确定'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
