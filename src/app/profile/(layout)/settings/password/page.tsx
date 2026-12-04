'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { CheckIcon, LockIcon, ShieldIcon, AlertIcon } from '@/components/icons';
import { PageHeader, ProfileContent, SectionCard, TipCard, FaqCard, SupportEntry } from '@/components/profile/ui';

export default function PasswordPage() {
  const { user } = useAuth();
  const [type, setType] = useState<'login' | 'payment'>('login');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async () => {
    setMessage(null);

    if (!oldPassword || !newPassword || !confirmPassword) {
      setMessage({ type: 'error', text: '请填写完整信息' });
      return;
    }
    if (newPassword.length < 6) {
      setMessage({ type: 'error', text: '新密码至少 6 位' });
      return;
    }
    if (type === 'payment' && !/^\d{6}$/.test(newPassword)) {
      setMessage({ type: 'error', text: '支付密码需为 6 位数字' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: '两次输入的新密码不一致' });
      return;
    }
    if (oldPassword === newPassword) {
      setMessage({ type: 'error', text: '新密码不能与旧密码相同' });
      return;
    }

    setLoading(true);
    try {
      const endpoint = type === 'login' ? '/api/auth/me' : '/api/user/payment-password';
      const body = type === 'login'
        ? { oldPassword, newPassword }
        : { oldPaymentPassword: oldPassword, newPaymentPassword: newPassword };

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (data.error) {
        setMessage({ type: 'error', text: data.error });
        return;
      }
      setMessage({ type: 'success', text: `${type === 'login' ? '登录' : '支付'}密码修改成功` });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setMessage({ type: 'error', text: '操作失败，请重试' });
    } finally {
      setLoading(false);
    }
  };

  const label = type === 'login' ? '登录' : '支付';

  const aside = (
    <>
      <TipCard
        icon={<ShieldIcon className="h-4 w-4" />}
        items={[
          '建议使用字母 + 数字组合，长度不少于 8 位',
          '不要与其它网站使用相同密码，避免撞库风险',
          '支付密码为 6 位数字，用于抢券、回兑与提现验证',
          '发现账号异常请立即修改密码并联系客服',
        ]}
      />
      <FaqCard
        items={[
          { q: '忘记原密码怎么办？', a: '请联系在线客服，提供账号与实名信息后由后台核验重置。' },
          { q: '修改后需要重新登录吗？', a: '登录密码修改后，建议重新登录以刷新登录态。' },
        ]}
      />
      <SupportEntry />
    </>
  );

  return (
    <div>
      <PageHeader
        breadcrumb={[
          { label: '个人中心', href: '/profile' },
          { label: '账户设置', href: '/profile/settings/info' },
          { label: '修改密码' },
        ]}
        title="修改密码"
        description={`定期更换密码可提升账户安全，当前账号：${user?.username || '-'}`}
        actions={<span className="dq-badge dq-badge-brand">安全中心</span>}
      />

      <ProfileContent aside={aside}>
        <SectionCard
          icon={<LockIcon className="h-4 w-4" />}
          title={type === 'login' ? '登录密码' : '支付密码'}
          description={type === 'login' ? '用于登录账号，建议定期更换' : '用于抢券、回兑、提现时的资金验证'}
          action={
            <div className="flex rounded-lg bg-[var(--surface-3)] p-0.5">
              {(['login', 'payment'] as const).map((item) => (
                <button
                  key={item}
                  onClick={() => { setType(item); setMessage(null); setOldPassword(''); setNewPassword(''); setConfirmPassword(''); }}
                  className={`rounded-md px-3 py-1.5 text-[12px] transition-colors ${
                    type === item ? 'bg-white font-medium text-[var(--brand)] shadow-sm' : 'text-[var(--ink-3)]'
                  }`}
                >
                  {item === 'login' ? '登录密码' : '支付密码'}
                </button>
              ))}
            </div>
          }
          footer={
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] text-[var(--ink-4)]">
                {type === 'login' ? '密码长度至少 6 位，建议使用字母与数字组合' : '支付密码需为 6 位数字'}
              </p>
              <button onClick={handleSubmit} disabled={loading} className="dq-btn dq-btn-primary sm:min-w-[132px]">
                {loading ? '提交中...' : '确认修改'}
              </button>
            </div>
          }
        >
          <div className="max-w-xl space-y-4">
            <div>
              <label htmlFor="old-password" className="dq-label">原{label}密码</label>
              <input
                id="old-password"
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder={`请输入原${label}密码`}
                className="dq-input mt-1.5"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-password" className="dq-label">新{label}密码</label>
                <input
                  id="new-password"
                  type="password"
                  inputMode={type === 'payment' ? 'numeric' : undefined}
                  maxLength={type === 'payment' ? 6 : undefined}
                  value={newPassword}
                  onChange={(e) => setNewPassword(type === 'payment' ? e.target.value.replace(/\D/g, '') : e.target.value)}
                  placeholder={`请输入新${label}密码`}
                  className="dq-input mt-1.5"
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className="dq-label">确认新{label}密码</label>
                <input
                  id="confirm-password"
                  type="password"
                  inputMode={type === 'payment' ? 'numeric' : undefined}
                  maxLength={type === 'payment' ? 6 : undefined}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(type === 'payment' ? e.target.value.replace(/\D/g, '') : e.target.value)}
                  placeholder={`请再次输入新${label}密码`}
                  className="dq-input mt-1.5"
                />
              </div>
            </div>

            {message && (
              <div
                className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] ${
                  message.type === 'success'
                    ? 'border-[#22CEE0]/30 bg-[#22CEE0]/5 text-[#0B7F8C]'
                    : 'border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] text-[#FE2C55]'
                }`}
              >
                {message.type === 'success' ? <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />}
                {message.text}
              </div>
            )}
          </div>
        </SectionCard>
      </ProfileContent>
    </div>
  );
}
