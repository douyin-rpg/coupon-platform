'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { HeadphoneIcon, CheckCircleIcon } from '@/components/icons';

export default function RegisterPage() {
  const [username, setUsername] = useState('');
  const [realName, setRealName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [payPassword, setPayPassword] = useState('');
  const [confirmPayPassword, setConfirmPayPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [customerServiceUrl, setCustomerServiceUrl] = useState('/');
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(d => {
      if (d.settings?.customer_service_url) setCustomerServiceUrl(d.settings.customer_service_url);
    }).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim()) { setError('请输入用户名'); return; }
    if (!realName.trim()) { setError('请输入真实姓名'); return; }
    if (password.length < 6) { setError('登录密码至少 6 位'); return; }
    if (password !== confirmPassword) { setError('两次输入的登录密码不一致'); return; }
    if (!/^\d{6}$/.test(payPassword)) { setError('支付密码需为 6 位数字'); return; }
    if (payPassword !== confirmPayPassword) { setError('两次输入的支付密码不一致'); return; }
    if (!inviteCode.trim()) { setError('请输入注册码'); return; }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          realName,
          password,
          payPassword,
          registrationCode: inviteCode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowSuccess(true);
        setTimeout(async () => {
          try {
            const loginRes = await fetch('/api/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, password }),
            });
            const loginData = await loginRes.json();
            window.location.href = loginRes.ok && loginData.success ? '/' : '/login';
          } catch {
            window.location.href = '/login';
          }
        }, 1800);
      } else {
        setError(data.error || '注册失败');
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
        <Link href="/login" className="dq-btn dq-btn-outline dq-btn-nav">已有账号登录</Link>
      </header>

      <main className="dq-container flex flex-1 items-start justify-center py-8 md:py-12">
        <div className="w-full max-w-2xl">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-semibold text-[var(--ink)]">注册账号</h1>
            <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">注册需填写邀请注册码，完成实名认证后方可参与抢券</p>
          </div>

          <div className="dq-card p-6 md:p-8">
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="reg-username" className="dq-label">用户名</label>
                  <input id="reg-username" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="请输入用户名" autoComplete="username" required className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="reg-realname" className="dq-label">真实姓名</label>
                  <input id="reg-realname" type="text" value={realName} onChange={(e) => setRealName(e.target.value)} placeholder="请输入真实姓名" required className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="reg-password" className="dq-label">登录密码</label>
                  <input id="reg-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 6 位" autoComplete="new-password" required className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="reg-password2" className="dq-label">确认登录密码</label>
                  <input id="reg-password2" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="请再次输入登录密码" autoComplete="new-password" required className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="reg-pay" className="dq-label">支付密码</label>
                  <input id="reg-pay" type="password" inputMode="numeric" maxLength={6} value={payPassword} onChange={(e) => setPayPassword(e.target.value.replace(/\D/g, ''))} placeholder="6 位数字" required className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="reg-pay2" className="dq-label">确认支付密码</label>
                  <input id="reg-pay2" type="password" inputMode="numeric" maxLength={6} value={confirmPayPassword} onChange={(e) => setConfirmPayPassword(e.target.value.replace(/\D/g, ''))} placeholder="请再次输入支付密码" required className="dq-input mt-1.5" />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="reg-code" className="dq-label">注册码</label>
                  <input id="reg-code" type="text" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="请输入注册码" required className="dq-input mt-1.5" />
                </div>
              </div>

              {error && (
                <div className="mt-4 rounded-lg border border-[var(--price)]/20 bg-[var(--price)]/5 px-3 py-2.5 text-[13px] text-[var(--price)]">
                  {error}
                </div>
              )}

              <button type="submit" disabled={loading} className="dq-btn dq-btn-primary dq-btn-lg mt-5 w-full">
                {loading ? '注册中...' : '注册'}
              </button>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-4 text-[13px]">
                <span className="text-[var(--ink-3)]">
                  已有账号？
                  <Link href="/login" className="ml-1 font-medium text-[var(--brand)] hover:underline">去登录</Link>
                </span>
                <a href={customerServiceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[var(--ink-3)] transition-colors hover:text-[var(--brand)]">
                  <HeadphoneIcon className="h-4 w-4" />
                  在线客服
                </a>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* 注册成功弹窗 */}
      {showSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,24,35,0.5)] p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-[0_16px_48px_rgba(6,14,26,0.3)]">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#22CEE0]/10">
              <CheckCircleIcon className="h-8 w-8 text-[#22CEE0]" />
            </div>
            <h3 className="text-lg font-semibold text-[var(--ink)]">注册成功</h3>
            <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">正在自动登录，请稍候…</p>
          </div>
        </div>
      )}
    </div>
  );
}
