'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';

interface ArticleCategory {
  id: string;
  name: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
}

interface Article {
  id: string;
  title: string;
  content: string;
  category_id: string;
  image_url?: string;
  view_count?: number;
  is_published: boolean;
  is_announcement: boolean;
  sort_order: number;
  created_at: string;
  category_name?: string;
}

export default function AdminArticlesPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<ArticleCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    content: '',
    category_id: '',
    image_url: '',
    view_count: 0,
    is_published: true,
    is_announcement: false,
    sort_order: 0,
  });

  const fetchData = useCallback(async () => {
    try {
      const [artRes, catRes] = await Promise.all([
        fetch('/api/admin/articles'),
        fetch('/api/admin/article-categories'),
      ]);
      const artData = await artRes.json();
      const catData = await catRes.json();
      if (artData.articles) setArticles(artData.articles);
      if (catData.categories) setCategories(catData.categories);
    } catch (err) {
      console.error('Failed to fetch:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const getCategoryName = (categoryId: string) => {
    return categories.find(c => c.id === categoryId)?.name || '未分类';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingId ? `/api/admin/articles?id=${editingId}` : '/api/admin/articles';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.error) { alert(data.error); return; }
      setShowForm(false);
      setEditingId(null);
      setForm({ title: '', content: '', category_id: '', image_url: '', view_count: 0, is_published: true, is_announcement: false, sort_order: 0 });
      fetchData();
    } catch { alert('操作失败'); }
  };

  const handleEdit = (article: Article) => {
    setEditingId(article.id);
    setForm({
      title: article.title,
      content: article.content,
      category_id: article.category_id,
      image_url: article.image_url || '',
      view_count: article.view_count || 0,
      is_published: article.is_published,
      is_announcement: article.is_announcement,
      sort_order: article.sort_order,
    });
    setShowForm(true);
  };

  const handleImportDefaults = async () => {
    if (!confirm('导入平台公告/帮助中心文章（共 27 篇，已存在则更新）？')) return;
    try {
      setLoading(true);
      const res = await fetch('/api/admin/articles/import-defaults', { method: 'POST' });
      const data = await res.json();
      if (data.error) { alert(data.error); return; }
      alert(`导入完成：新增 ${data.inserted} 篇，更新 ${data.updated} 篇，分类 ${data.categories} 个`);
      fetchData();
    } catch {
      alert('导入失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此文章？')) return;
    try {
      const res = await fetch(`/api/admin/articles?id=${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.error) { alert(data.error); return; }
      fetchData();
    } catch { alert('删除失败'); }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">文章管理</h1>
          <p className="admin-page-sub">维护内容文章、公告标记与浏览量</p>
        </div>
        <div className="admin-page-actions">
          <button onClick={handleImportDefaults} disabled={loading} className="dq-btn dq-btn-outline">
            导入平台公告文章
          </button>
          <button onClick={() => { setShowForm(true); setEditingId(null); setForm({ title: '', content: '', category_id: '', image_url: '', view_count: 0, is_published: true, is_announcement: false, sort_order: 0 }); }}
            className="dq-btn dq-btn-primary">
            新增文章
          </button>
        </div>
      </div>

        {/* Form Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,24,35,0.45)] p-4">
            <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6">
              <h2 className="mb-4 text-[17px] font-semibold text-[var(--ink)]">{editingId ? '编辑文章' : '新增文章'}</h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">标题</label>
                  <input type="text" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full" required />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">分类</label>
                  <select value={form.category_id} onChange={e => setForm(f => ({ ...f, category_id: e.target.value }))}
                    className="w-full">
                    <option value="">选择分类</option>
                    {categories.filter(c => c.is_active).map(c => (
                      <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">封面图片</label>
                  <div className="flex items-center gap-3">
                    <input type="file" accept="image/*" onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const formData = new FormData();
                      formData.append('file', file);
                      try {
                        const res = await fetch('/api/admin/upload', { method: 'POST', body: formData });
                        const data = await res.json();
                        if (data.url) setForm(f => ({ ...f, image_url: data.url }));
                        else alert('上传失败');
                      } catch { alert('上传失败'); }
                    }} className="text-[13px]" />
                    {form.image_url && (
                      <img src={form.image_url} alt="preview" className="h-16 w-16 rounded-lg border border-[var(--hairline)] object-cover" />
                    )}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">内容</label>
                  <textarea value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                    rows={10} className="w-full" required />
                </div>
                <div className="flex flex-wrap items-center gap-6">
                  <label className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
                    <input type="checkbox" checked={form.is_published} onChange={e => setForm(f => ({ ...f, is_published: e.target.checked }))} />
                    发布
                  </label>
                  <label className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
                    <input type="checkbox" checked={form.is_announcement} onChange={e => setForm(f => ({ ...f, is_announcement: e.target.checked }))} />
                    公告
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">排序</label>
                    <input type="number" value={form.sort_order} onChange={e => setForm(f => ({ ...f, sort_order: parseInt(e.target.value) || 0 }))}
                      className="w-full" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[var(--ink-2)]">浏览量</label>
                    <input type="number" value={form.view_count} onChange={e => setForm(f => ({ ...f, view_count: parseInt(e.target.value) || 0 }))}
                      className="w-full" />
                    <p className="mt-1 text-xs text-[var(--ink-4)]">设置前端显示的浏览量数值</p>
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }}
                    className="dq-btn dq-btn-outline">取消</button>
                  <button type="submit"
                    className="dq-btn dq-btn-primary">
                    {editingId ? '保存' : '创建'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Articles table */}
        {loading ? (
          <div className="py-12 text-center text-[13px] text-[var(--ink-4)]">加载中...</div>
        ) : articles.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-[var(--ink-4)]">暂无文章</div>
        ) : (
          <div className="dq-card overflow-hidden">
            <div className="admin-table-wrap">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">标题</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">分类</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600">公告</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600">状态</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600">浏览量</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600">排序</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600">操作</th>
                </tr>
              </thead>
              <tbody>
                {articles.map(article => (
                  <tr key={article.id}>
                    <td className="max-w-[220px] truncate px-4 py-3 font-medium text-gray-800">{article.title}</td>
                    <td className="px-4 py-3 text-gray-600">{getCategoryName(article.category_id)}</td>
                    <td className="px-4 py-3 text-center">
                      {article.is_announcement ? (
                        <span className="dq-badge dq-badge-brand">公告</span>
                      ) : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {article.is_published ? (
                        <span className="dq-badge dq-badge-brand">已发布</span>
                      ) : (
                        <span className="dq-badge dq-badge-gray">草稿</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600">{article.view_count || 0}</td>
                    <td className="px-4 py-3 text-center text-gray-600">{article.sort_order}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => handleEdit(article)} className="admin-table-action">编辑</button>
                        <button onClick={() => handleDelete(article.id)} className="admin-table-action admin-table-action-danger">删除</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )}
    </div>
  );
}
