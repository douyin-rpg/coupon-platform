'use client';

import { useEffect, useState, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';

interface Category {
  id: string;
  name: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [sortOrder, setSortOrder] = useState('0');

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/categories');
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleAdd = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, icon, sortOrder: parseInt(sortOrder) || 0 }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAddOpen(false);
        setName(''); setIcon(''); setSortOrder('0');
        setMessage({ type: 'success', text: '分类创建成功' });
        fetchData();
      } else {
        setMessage({ type: 'error', text: data.error || '创建失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (cat: Category) => {
    try {
      await fetch('/api/admin/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: cat.id, isActive: !cat.is_active }),
      });
      fetchData();
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除该分类吗？')) return;
    try {
      const res = await fetch(`/api/admin/categories?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setMessage({ type: 'success', text: '分类已删除' });
        fetchData();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">分类管理</h1>
          <p className="admin-page-sub">维护抵扣券分类、排序与展示状态</p>
        </div>
        <div className="admin-page-actions">
          <button className="dq-btn dq-btn-primary" onClick={() => { setName(''); setIcon(''); setSortOrder('0'); setAddOpen(true); }}>
            新增分类
          </button>
        </div>
      </div>

      {message && (
        <div className={`mb-4 rounded-lg px-3 py-2.5 text-[13px] ${message.type === 'success' ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]'}`}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {categories.map((cat) => (
          <div key={cat.id} className="dq-card p-4 text-center">
            <div className="mb-2 text-3xl">{cat.icon}</div>
            <h3 className="truncate text-[14px] font-semibold text-[var(--ink)]">{cat.name}</h3>
            <p className="mt-1 text-[12px] text-[var(--ink-4)]">排序：{cat.sort_order}</p>
            <div className="mt-3 flex items-center justify-center gap-2">
              <Switch checked={cat.is_active} onCheckedChange={() => handleToggleActive(cat)} />
              <button className="dq-btn dq-btn-sm dq-btn-danger" onClick={() => handleDelete(cat.id)}>删除</button>
            </div>
          </div>
        ))}
        {categories.length === 0 && (
          <div className="dq-card col-span-full py-14 text-center text-[13px] text-[var(--ink-4)]">暂无分类</div>
        )}
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新增分类</DialogTitle>
            <DialogDescription>添加抵扣券分类</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>分类名称 *</Label>
              <Input placeholder="如：官方抵扣券" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>图标（Emoji）</Label>
              <Input placeholder="🎫" value={icon} onChange={(e) => setIcon(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>排序</Label>
              <Input type="number" placeholder="0" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </div>
            <button className="dq-btn dq-btn-primary w-full" onClick={handleAdd} disabled={loading || !name}>
              {loading ? '创建中...' : '创建分类'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
