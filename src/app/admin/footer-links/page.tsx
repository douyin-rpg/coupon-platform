'use client';

import { useEffect, useState } from 'react';

interface FooterLink {
  id: string;
  section: string;
  label: string;
  url: string;
  sort_order: number;
  is_active: boolean;
}

const sectionOptions = [
  { value: 'contact', label: '联系我们' },
  { value: 'platform', label: '关联平台' },
  { value: 'qualification', label: '资质证照' },
];

export default function AdminFooterLinks() {
  const [links, setLinks] = useState<FooterLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ section: 'official', label: '', url: '', sort_order: 0, is_active: true });
  const [saving, setSaving] = useState(false);

  const fetchLinks = async () => {
    try {
      const res = await fetch('/api/admin/footer-links');
      const data = await res.json();
      if (data.links) setLinks(data.links);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLinks(); }, []);

  const handleSave = async () => {
    if (!form.label || !form.url) return alert('请填写完整信息');
    setSaving(true);
    try {
      if (editingId) {
        await fetch('/api/admin/footer-links', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: editingId, ...form }),
        });
      } else {
        await fetch('/api/admin/footer-links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      }
      setEditingId(null);
      setForm({ section: 'official', label: '', url: '', sort_order: 0, is_active: true });
      fetchLinks();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (link: FooterLink) => {
    setEditingId(link.id);
    setForm({
      section: link.section,
      label: link.label,
      url: link.url,
      sort_order: link.sort_order,
      is_active: link.is_active,
    });
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此链接？')) return;
    await fetch(`/api/admin/footer-links?id=${id}`, { method: 'DELETE' });
    fetchLinks();
  };

  const handleToggle = async (link: FooterLink) => {
    await fetch('/api/admin/footer-links', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: link.id, is_active: !link.is_active }),
    });
    fetchLinks();
  };

  const getSectionLabel = (section: string) => {
    return sectionOptions.find(s => s.value === section)?.label || section;
  };

  if (loading) return <div className="admin-page py-16 text-center text-[13px] text-[var(--ink-4)]">加载中...</div>;

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">页脚链接管理</h1>
          <p className="admin-page-sub">维护官网页脚的分组链接与展示状态</p>
        </div>
      </div>

      <div className="space-y-6">
        {/* Add/Edit Form */}
        <div className="dq-card p-5">
          <h2 className="mb-4 text-[15px] font-semibold text-[var(--ink)]">
            {editingId ? '编辑链接' : '添加链接'}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-[13px] text-[var(--ink-2)]">分组</label>
              <select
                value={form.section}
                onChange={e => setForm({ ...form, section: e.target.value })}
                className="w-full"
              >
                {sectionOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[13px] text-[var(--ink-2)]">显示文本</label>
              <input
                type="text"
                value={form.label}
                onChange={e => setForm({ ...form, label: e.target.value })}
                placeholder="如：抖音电商"
                className="w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] text-[var(--ink-2)]">跳转链接</label>
              <input
                type="text"
                value={form.url}
                onChange={e => setForm({ ...form, url: e.target.value })}
                placeholder="https://..."
                className="w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] text-[var(--ink-2)]">排序</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={e => setForm({ ...form, sort_order: parseInt(e.target.value) || 0 })}
                className="w-full"
              />
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button
              onClick={handleSave}
              disabled={saving}
              className="dq-btn dq-btn-primary"
            >
              {saving ? '保存中...' : editingId ? '更新' : '添加'}
            </button>
            {editingId && (
              <button
                onClick={() => {
                  setEditingId(null);
                  setForm({ section: 'official', label: '', url: '', sort_order: 0, is_active: true });
                }}
                className="dq-btn dq-btn-outline"
              >
                取消
              </button>
            )}
          </div>
        </div>

        {/* Links List by Section */}
        {sectionOptions.map(section => {
          const sectionLinks = links.filter(l => l.section === section.value);
          if (sectionLinks.length === 0) return null;
          return (
            <div key={section.value} className="dq-card overflow-hidden">
              <div className="border-b border-[var(--hairline)] bg-[var(--surface-2)] px-5 py-3">
                <h3 className="text-[14px] font-semibold text-[var(--ink)]">{section.label}</h3>
              </div>
              <div>
                {sectionLinks.map(link => (
                  <div key={link.id} className="flex flex-col gap-2 border-b border-[#eef2f7] px-5 py-3 transition-colors last:border-b-0 hover:bg-[var(--surface-3)] sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[13px] ${link.is_active ? 'text-[var(--ink)]' : 'text-[var(--ink-4)] line-through'}`}>
                          {link.label}
                        </span>
                        {!link.is_active && (
                          <span className="dq-badge dq-badge-gray">已隐藏</span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-4)]">{link.url}</p>
                    </div>
                    <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
                      <span className="text-xs text-[var(--ink-4)]">排序: {link.sort_order}</span>
                      <button
                        onClick={() => handleToggle(link)}
                        className={`dq-btn dq-btn-sm ${link.is_active ? 'dq-btn-outline' : 'dq-btn-soft'}`}
                      >
                        {link.is_active ? '显示' : '隐藏'}
                      </button>
                      <button
                        onClick={() => handleEdit(link)}
                        className="dq-btn dq-btn-sm dq-btn-outline"
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => handleDelete(link.id)}
                        className="dq-btn dq-btn-sm dq-btn-danger"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
