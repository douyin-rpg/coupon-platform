'use client';

import { useEffect, useState, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

interface RegCode {
  id: string;
  code: string;
  is_used: boolean;
  used_by: string | null;
  max_uses: number;
  current_uses: number;
  description: string | null;
  created_at: string;
  users: { username: string } | null;
}

export default function AdminCodesPage() {
  const [codes, setCodes] = useState<RegCode[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newMaxUses, setNewMaxUses] = useState('1');
  const [newDescription, setNewDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchCodes = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/codes');
      if (res.status === 401) { window.location.href = '/admin'; return; }
      if (res.ok) {
        const data = await res.json();
        setCodes(data.codes || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => { fetchCodes(); }, [fetchCodes]);

  const handleAdd = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newCode,
          max_uses: parseInt(newMaxUses) || 1,
          description: newDescription,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAddOpen(false);
        setNewCode('');
        setNewMaxUses('1');
        setNewDescription('');
        setMessage({ type: 'success', text: '注册码创建成功' });
        fetchCodes();
      } else {
        setMessage({ type: 'error', text: data.error || '创建失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewCode(code);
  };

  const handleDelete = async (id: string) => {
    const target = codes.find((c) => c.id === id);
    const usedTip = target && target.current_uses > 0
      ? '\n该注册码已有使用记录，删除后不影响已注册用户的账号。'
      : '';
    if (!confirm(`确定要删除该注册码吗？${usedTip}`)) return;
    try {
      const res = await fetch(`/api/admin/codes?id=${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMessage({ type: 'success', text: '注册码已删除' });
        fetchCodes();
      } else {
        setMessage({ type: 'error', text: data.error || '删除失败' });
      }
    } catch {
      setMessage({ type: 'error', text: '网络错误' });
    }
  };

  const isCodeExhausted = (c: RegCode) => c.current_uses >= c.max_uses;

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">注册码管理</h1>
          <p className="admin-page-sub">生成与维护用户注册所需的注册码</p>
        </div>
        <div className="admin-page-actions">
          <button className="dq-btn dq-btn-primary" onClick={() => { setNewCode(''); setNewMaxUses('1'); setNewDescription(''); setAddOpen(true); }}>
            新增注册码
          </button>
        </div>
      </div>

      {message && (
        <div className={`mb-4 rounded-lg px-3 py-2.5 text-[13px] ${message.type === 'success' ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'bg-[rgba(254,44,85,0.08)] text-[var(--price)]'}`}>
          {message.text}
        </div>
      )}

      <div className="space-y-3">
        {codes.length === 0 ? (
          <div className="dq-card py-14 text-center text-[13px] text-[var(--ink-4)]">暂无注册码</div>
        ) : (
          codes.map((c) => (
            <div key={c.id} className="dq-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)]">
                  <span className="text-[13px] font-semibold text-[var(--brand)]">码</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate font-mono text-[16px] font-semibold tracking-wider text-[var(--ink)]">{c.code}</p>
                  <p className="mt-1 text-[12.5px] text-[var(--ink-3)]">
                    {isCodeExhausted(c)
                      ? `已用完 (${c.current_uses}/${c.max_uses})`
                      : `已使用 ${c.current_uses}/${c.max_uses} 次`
                    }
                    {c.description && <span className="ml-2 text-[var(--ink-4)]">· {c.description}</span>}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0 sm:gap-3">
                <Badge className={isCodeExhausted(c) ? 'dq-badge dq-badge-gray' : 'dq-badge dq-badge-brand'}>
                  {isCodeExhausted(c) ? '已用完' : '可用'}
                </Badge>
                {!isCodeExhausted(c) && (
                  <button className="dq-btn dq-btn-sm dq-btn-outline" onClick={() => handleDelete(c.id)}>删除</button>
                )}
                {isCodeExhausted(c) && (
                  <button className="dq-btn dq-btn-sm dq-btn-danger" onClick={() => handleDelete(c.id)}>删除</button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新增注册码</DialogTitle>
            <DialogDescription>创建新的注册码供用户注册使用</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>注册码</Label>
              <div className="flex gap-2">
                <Input placeholder="输入或自动生成注册码" value={newCode} onChange={(e) => setNewCode(e.target.value)} />
                <button className="dq-btn dq-btn-outline flex-shrink-0" onClick={handleGenerate}>随机生成</button>
              </div>
            </div>
            <div className="space-y-2">
              <Label>可使用次数</Label>
              <Input
                type="number"
                min="1"
                placeholder="1"
                value={newMaxUses}
                onChange={(e) => setNewMaxUses(e.target.value)}
              />
              <p className="text-[12px] text-[var(--ink-4)]">设置该注册码可被使用的次数，1表示仅可注册1个账号</p>
            </div>
            <div className="space-y-2">
              <Label>备注（可选）</Label>
              <Input
                placeholder="注册码用途备注"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
              />
            </div>
            <button className="dq-btn dq-btn-primary w-full" onClick={handleAdd} disabled={loading || !newCode}>
              {loading ? '创建中...' : '创建注册码'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
