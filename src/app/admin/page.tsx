'use client';

import { useState } from 'react';
import Image from 'next/image';

export default function AdminLoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.location.href = '/admin/dashboard';
      } else {
        setError(data.error || '登录失败');
      }
    } catch {
      setError('网络错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10" style={{ background: 'var(--section-grad)' }}>
      <div className="w-full max-w-[400px]">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <Image src="/images/logo.png" alt="惠抢券" width={140} height={36} className="h-9 w-auto" priority />
          </div>
          <h1 className="text-[22px] font-semibold leading-tight text-[var(--ink)]">管理后台</h1>
          <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">请输入管理密码登录</p>
        </div>

        <div className="dq-card p-6 sm:p-7">
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="admin-password" className="dq-label block">管理密码</label>
              <input
                id="admin-password"
                type="password"
                placeholder="请输入管理密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="dq-input"
              />
            </div>
            {error && (
              <p className="rounded-lg bg-[rgba(254,44,85,0.08)] px-3 py-2 text-[13px] text-[var(--price)]">{error}</p>
            )}
            <button
              type="submit"
              className="dq-btn dq-btn-primary dq-btn-lg w-full"
              disabled={loading || !password}
            >
              {loading ? '登录中...' : '登录'}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-[var(--ink-4)]">惠抢券 · 统一运营管理平台</p>
      </div>
    </div>
  );
}
