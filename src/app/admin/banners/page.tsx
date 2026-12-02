'use client';

import { useEffect, useState, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';

interface Banner {
  id: string;
  image_url: string;
  link_url: string | null;
  title: string | null;
  sort_order: number;
  is_active: boolean;
}

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [title, setTitle] = useState('');
  const [sortOrder, setSortOrder] = useState('0');

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/banners');
      if (res.ok) {
        const data = await res.json();
        setBanners(data.banners || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleAdd = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/banners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl, linkUrl: linkUrl || null, title: title || null, sortOrder: parseInt(sortOrder) || 0 }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAddOpen(false);
        setImageUrl(''); setLinkUrl(''); setTitle(''); setSortOrder('0');
        setMessage({ type: 'success', text: '轮播图创建成功' });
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

  const handleToggleActive = async (banner: Banner) => {
    try {
      await fetch('/api/admin/banners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: banner.id, isActive: !banner.is_active }),
      });
      fetchData();
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除该轮播图吗？')) return;
    try {
      const res = await fetch(`/api/admin/banners?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setMessage({ type: 'success', text: '轮播图已删除' });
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
          <h1 className="admin-page-title">轮播图管理</h1>
          <p className="admin-page-sub">维护首页轮播图、跳转链接与展示顺序</p>
        </div>
        <div className="admin-page-actions">
          <button className="dq-btn dq-btn-primary" onClick={() => { setImageUrl(''); setLinkUrl(''); setTitle(''); setSortOrder('0'); setAddOpen(true); }}>
            新增轮播图
          </button>
        </div>
      </div>

      {message && (
        <div className={`mb-4 rounded-lg px-3 py-2.5 text-[13px] ${message.type === 'success' ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]'}`}>
          {message.text}
        </div>
      )}

      <div className="space-y-4">
        {banners.map((banner) => (
          <div key={banner.id} className="dq-card overflow-hidden">
            <div className="flex flex-col sm:flex-row">
              <div className="h-40 w-full flex-shrink-0 bg-[var(--surface-2)] sm:h-32 sm:w-64">
                <img src={banner.image_url} alt={banner.title || '轮播图'} className="h-full w-full object-cover" />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="truncate text-[14px] font-semibold text-[var(--ink)]">{banner.title || '无标题'}</h3>
                  <p className="mt-1 break-all text-[12.5px] text-[var(--ink-3)]">
                    排序：{banner.sort_order} ·
                    链接：{banner.link_url || '无'}
                  </p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-3">
                  <Switch checked={banner.is_active} onCheckedChange={() => handleToggleActive(banner)} />
                  <button className="dq-btn dq-btn-sm dq-btn-danger" onClick={() => handleDelete(banner.id)}>删除</button>
                </div>
              </div>
            </div>
          </div>
        ))}
        {banners.length === 0 && (
          <div className="dq-card py-14 text-center text-[13px] text-[var(--ink-4)]">暂无轮播图</div>
        )}
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>新增轮播图</DialogTitle>
            <DialogDescription>添加首页轮播图</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>图片链接 *</Label>
              <Input placeholder="https://..." value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>标题</Label>
              <Input placeholder="轮播图标题" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>跳转链接</Label>
              <Input placeholder="https://..." value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>排序</Label>
              <Input type="number" placeholder="0" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </div>
            <button className="dq-btn dq-btn-primary w-full" onClick={handleAdd} disabled={loading || !imageUrl}>
              {loading ? '创建中...' : '创建轮播图'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
