'use client';

import { useState, useEffect } from 'react';

interface Announcement {
  id: string;
  title: string;
  content: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', content: '', is_active: true, sort_order: 0 });

  const fetchAnnouncements = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/announcements');
    const data = await res.json();
    if (data.announcements) setAnnouncements(data.announcements);
    setLoading(false);
  };

  useEffect(() => { fetchAnnouncements(); }, []);

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.content.trim()) return;
    const url = editId ? `/api/admin/announcements/${editId}` : '/api/admin/announcements';
    const method = editId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setEditOpen(false);
      setEditId(null);
      setForm({ title: '', content: '', is_active: true, sort_order: 0 });
      fetchAnnouncements();
    }
  };

  const handleEdit = (a: Announcement) => {
    setEditId(a.id);
    setForm({ title: a.title, content: a.content, is_active: a.is_active, sort_order: a.sort_order });
    setEditOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除此公告？')) return;
    await fetch(`/api/admin/announcements/${id}`, { method: 'DELETE' });
    fetchAnnouncements();
  };

  const toggleActive = async (a: Announcement) => {
    await fetch(`/api/admin/announcements/${a.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...a, is_active: !a.is_active }),
    });
    fetchAnnouncements();
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">公告管理</h1>
          <p className="admin-page-sub">发布与维护平台公告</p>
        </div>
        <div className="admin-page-actions">
          <button
            onClick={() => { setEditId(null); setForm({ title: '', content: '', is_active: true, sort_order: 0 }); setEditOpen(true); }}
            className="dq-btn dq-btn-primary"
          >
            新建公告
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center text-[13px] text-[var(--ink-4)]">加载中...</div>
      ) : announcements.length === 0 ? (
        <div className="py-20 text-center text-[13px] text-[var(--ink-4)]">暂无公告</div>
      ) : (
        <div className="space-y-3">
          {announcements.map(a => (
            <div key={a.id} className="dq-card p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-3">
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">{a.title}</h3>
                    <span className={`dq-badge ${a.is_active ? 'dq-badge-brand' : 'dq-badge-gray'}`}>
                      {a.is_active ? '已发布' : '已下线'}
                    </span>
                    <span className="text-xs text-[var(--ink-4)]">排序: {a.sort_order}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--ink-3)]">{a.content}</p>
                  <p className="mt-2 text-xs text-[var(--ink-4)]">{new Date(a.created_at).toLocaleString()}</p>
                </div>
                <div className="flex flex-shrink-0 flex-wrap items-center gap-2 sm:ml-4">
                  <button
                    onClick={() => toggleActive(a)}
                    className="dq-btn dq-btn-sm dq-btn-outline"
                  >
                    {a.is_active ? '下线' : '发布'}
                  </button>
                  <button
                    onClick={() => handleEdit(a)}
                    className="dq-btn dq-btn-sm dq-btn-outline"
                  >
                    编辑
                  </button>
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="dq-btn dq-btn-sm dq-btn-danger"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,24,35,0.45)] p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6">
            <h2 className="mb-4 text-[17px] font-semibold text-[var(--ink)]">{editId ? '编辑公告' : '新建公告'}</h2>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-[13px] text-[var(--ink-2)]">公告标题</label>
                <input
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="请输入公告标题"
                  className="w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] text-[var(--ink-2)]">公告内容</label>
                <textarea
                  value={form.content}
                  onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  placeholder="请输入公告内容"
                  className="w-full min-h-[120px]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
                  <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} />
                  立即发布
                </label>
                <div className="flex items-center gap-2">
                  <label className="text-[13px] text-[var(--ink-2)]">排序:</label>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={e => setForm(f => ({ ...f, sort_order: parseInt(e.target.value) || 0 }))}
                    className="w-20"
                  />
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => { setEditOpen(false); setEditId(null); }} className="dq-btn dq-btn-outline">取消</button>
              <button onClick={handleSubmit} className="dq-btn dq-btn-primary">
                {editId ? '保存' : '创建'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
