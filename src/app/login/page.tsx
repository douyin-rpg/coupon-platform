'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import Image from 'next/image';
import Link from 'next/link';
import { HeadphoneIcon } from '@/components/icons';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [customerServiceUrl, setCustomerServiceUrl] = useState('/');

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(d => {
      if (d.settings?.customer_service_url) setCustomerServiceUrl(d.settings.customer_service_url);
    }).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(username, password);
      if (result.success) {
        window.location.href = '/';
      } else {
        setError(result.error || '登录失败');
      }
    } catch {
      setError('网络错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--section-grad)]">
      {/* 顶部导航（官网同款） */}
      <header className="dq-container flex h-[66px] items-center justify-between">
        <Link href="/" className="flex items-center">
          <Image src="/images/logo.png" alt="抖音电商" width={140} height={40} className="h-7 w-auto md:h-8" priority />
        </Link>
        <Link href="/register" className="dq-btn dq-btn-outline dq-btn-nav">注册账号</Link>
      </header>

      <main className="dq-container flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-semibold text-[var(--ink)]">欢迎登录</h1>
            <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">美好生活，触手可得</p>
          </div>

          <div className="dq-card p-6 md:p-7">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="username" className="dq-label">用户名</label>
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="请输入用户名"
                  autoComplete="username"
                  required
                  className="dq-input mt-1.5"
                />
              </div>
              <div>
                <label htmlFor="password" className="dq-label">密码</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  autoComplete="current-password"
                  required
                  className="dq-input mt-1.5"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-[var(--price)]/20 bg-[var(--price)]/5 px-3 py-2.5 text-[13px] text-[var(--price)]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !username || !password}
                className="dq-btn dq-btn-primary dq-btn-lg w-full"
              >
                {loading ? '登录中...' : '登录'}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-[var(--hairline)] pt-4 text-[13px]">
              <span className="text-[var(--ink-3)]">
                还没有账号？
                <Link href="/register" className="ml-1 font-medium text-[var(--brand)] hover:underline">立即注册</Link>
              </span>
              <a href={customerServiceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">
                <HeadphoneIcon className="h-4 w-4" />
                在线客服
              </a>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-[var(--ink-4)]">抖音电商优惠券抢购平台</p>
        </div>
      </main>
    </div>
  );
}
