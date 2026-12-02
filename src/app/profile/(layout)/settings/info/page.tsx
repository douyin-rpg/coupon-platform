'use client';

import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import Link from 'next/link';
import UserAvatar from '@/components/user-avatar';
import { AlertIcon, BankIcon, ChevronRightIcon, LockIcon, MapPinIcon, ShieldIcon, StarIcon, UserIcon } from '@/components/icons';
import { PageHeader, ProfileContent, SectionCard, InfoRow, TipCard, FaqCard, SupportEntry } from '@/components/profile/ui';

export default function SettingsInfoPage() {
  const { user, refreshUser } = useAuth();
  const verified = user?.verifyStatus === 'verified';
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarMsg({ type: 'error', text: '仅支持 JPG / PNG / WEBP 图片' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarMsg({ type: 'error', text: '头像不能超过 2MB' });
      return;
    }
    setAvatarUploading(true);
    setAvatarMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/user/avatar', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || '上传失败');
      await refreshUser();
      setAvatarMsg({ type: 'success', text: '头像已更新' });
    } catch (err) {
      setAvatarMsg({ type: 'error', text: err instanceof Error ? err.message : '上传失败，请重试' });
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleAvatarReset = async () => {
    if (!confirm('确定恢复默认头像吗？')) return;
    setAvatarUploading(true);
    setAvatarMsg(null);
    try {
      const res = await fetch('/api/user/avatar', { method: 'DELETE' });
      if (!res.ok) throw new Error();
      await refreshUser();
      setAvatarMsg({ type: 'success', text: '已恢复默认头像' });
    } catch {
      setAvatarMsg({ type: 'error', text: '操作失败，请重试' });
    } finally {
      setAvatarUploading(false);
    }
  };

  const aside = (
    <>
      <TipCard
        items={[
          '真实姓名与实名信息需保持一致，否则可能影响提现',
          '请勿向他人透露账号、密码及支付密码',
          '如发现账号异常，请立即修改密码并联系客服',
        ]}
      />
      <FaqCard
        items={[
          { q: '为什么需要实名认证？', a: '实名认证是抢券、回兑与提现的前提，用于保障资金安全。' },
          { q: '收款账户可以换绑吗？', a: '绑定后不可自行修改，请联系在线客服提交资料处理。' },
        ]}
      />
      <SupportEntry />
    </>
  );

  const securityLinks = [
    { href: '/profile/settings/verify', label: '实名认证', icon: <ShieldIcon className="h-4 w-4" />, status: verified ? '已完成' : '未完成' },
    { href: '/profile/settings/password', label: '修改密码', icon: <LockIcon className="h-4 w-4" /> },
    { href: '/profile/settings/bank', label: '收款账户', icon: <BankIcon className="h-4 w-4" />, status: user?.bankBound ? '已绑定' : '未绑定' },
    { href: '/profile/settings/address', label: '收货地址', icon: <MapPinIcon className="h-4 w-4" /> },
  ];

  return (
    <div>
      <PageHeader
        breadcrumb={[
          { label: '个人中心', href: '/profile' },
          { label: '账户设置' },
          { label: '个人信息' },
        ]}
        title="个人信息"
        description="查看账户基础资料、实名认证与收款账户绑定状态"
        actions={
          <Link href="/profile/settings/verify" className={`dq-badge ${verified ? 'dq-badge-brand' : 'dq-badge-gray'}`}>
            {verified ? '已实名认证' : '未实名认证'}
          </Link>
        }
      />

      <ProfileContent aside={aside}>
        {/* 账户卡 */}
        <section className="dq-card relative overflow-hidden p-5 md:p-6">
          <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-[var(--brand-soft)]" />
          <div className="relative flex flex-wrap items-center gap-4">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <span className="relative">
                <UserAvatar avatar={user?.avatar} username={user?.username} size={64} />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[var(--brand)] text-white shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
                  title="更换头像"
                  aria-label="更换头像"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button type="button" onClick={() => avatarInputRef.current?.click()} disabled={avatarUploading} className="text-[var(--brand)] hover:underline disabled:opacity-60">
                  {avatarUploading ? '上传中…' : '更换头像'}
                </button>
                {user?.avatar && (
                  <button type="button" onClick={handleAvatarReset} disabled={avatarUploading} className="text-[var(--ink-4)] hover:text-[var(--price)]">
                    恢复默认
                  </button>
                )}
              </div>
              <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarUpload} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-lg font-semibold text-[var(--ink)]">{user?.username || '-'}</span>
                {verified ? (
                  <span className="dq-badge dq-badge-brand">
                    <StarIcon className="w-3 h-3" />
                    已实名认证
                  </span>
                ) : (
                  <span className="dq-badge dq-badge-gray">
                    <AlertIcon className="w-3 h-3" />
                    未实名认证
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">真实姓名：{user?.realName || '-'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/profile/order" className="dq-btn dq-btn-outline dq-btn-sm">我的订单</Link>
                <Link href="/profile/back" className="dq-btn dq-btn-outline dq-btn-sm">快捷回兑</Link>
                <Link href="/profile/finance/withdraw" className="dq-btn dq-btn-primary dq-btn-sm">申请提现</Link>
              </div>
            </div>
          </div>
          {avatarMsg && (
            <p className={`relative mt-3 text-[12px] ${avatarMsg.type === 'success' ? 'text-[#0B7F8C]' : 'text-[var(--price)]'}`}>
              {avatarMsg.text}
            </p>
          )}
        </section>

        {/* 基础信息 */}
        <SectionCard
          icon={<UserIcon className="h-4 w-4" />}
          title="基础信息"
          description="以下信息由注册与实名认证时提交，如需修改请联系客服"
          footer={
            !verified ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[var(--ink-3)]">完成实名认证后可使用抢券、回兑与提现功能</span>
                <Link href="/profile/settings/verify" className="dq-btn dq-btn-primary dq-btn-sm shrink-0">去认证</Link>
              </div>
            ) : undefined
          }
        >
          <div className="grid gap-x-8 sm:grid-cols-2">
            <div>
              <InfoRow label="用户名" value={user?.username || '-'} />
              <InfoRow label="真实姓名" value={user?.realName || '-'} />
            </div>
            <div>
              <InfoRow
                label="实名认证"
                value={
                  verified ? (
                    <span className="dq-badge bg-[#22CEE0]/10 text-[#0B7F8C]">已认证</span>
                  ) : user?.verifyStatus === 'pending' ? (
                    <span className="dq-badge dq-badge-brand">审核中</span>
                  ) : user?.verifyStatus === 'rejected' ? (
                    <span className="dq-badge dq-badge-red">已拒绝</span>
                  ) : (
                    <span className="dq-badge dq-badge-gray">未认证</span>
                  )
                }
              />
              <InfoRow
                label="绑定收款"
                value={
                  user?.bankBound ? (
                    <span className="dq-badge bg-[#22CEE0]/10 text-[#0B7F8C]">已绑定</span>
                  ) : (
                    <span className="dq-badge dq-badge-gray">未绑定</span>
                  )
                }
              />
            </div>
          </div>
        </SectionCard>

        {/* 账户与安全 */}
        <SectionCard
          icon={<ShieldIcon className="h-4 w-4" />}
          title="账户与安全"
          description="实名、密码、收款账户与收货地址设置"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {securityLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center gap-3 rounded-xl border border-[var(--hairline)] px-4 py-3 transition-colors hover:border-[var(--brand)]/30 hover:bg-[var(--surface-3)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                  {link.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-[var(--ink)]">{link.label}</span>
                  {link.status && <span className="mt-0.5 block text-[11px] text-[var(--ink-4)]">{link.status}</span>}
                </span>
                <ChevronRightIcon className="h-4 w-4 shrink-0 text-[var(--ink-4)] transition-colors group-hover:text-[var(--brand)]" />
              </Link>
            ))}
          </div>
        </SectionCard>
      </ProfileContent>
    </div>
  );
}
