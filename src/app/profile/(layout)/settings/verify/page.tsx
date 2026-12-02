'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import Link from 'next/link';
import { AlertIcon, CameraIcon, CheckMarkIcon, CheckIcon, ClockIcon, ShieldIcon, XIcon } from '@/components/icons';
import { PageHeader, ProfileContent, SectionCard, TipCard, FaqCard, SupportEntry } from '@/components/profile/ui';

const BREADCRUMB = [
  { label: '个人中心', href: '/profile' },
  { label: '账户设置', href: '/profile/settings/info' },
  { label: '实名认证' },
];

const aside = (
  <>
    <TipCard
      icon={<ShieldIcon className="h-4 w-4" />}
      items={[
        '实名信息一经认证不可自行修改或注销',
        '身份证照片仅用于平台实名审核，不会对外公开',
        '请确保照片清晰完整、四角无遮挡、无反光',
        '同一身份证仅可认证一个平台账号',
      ]}
    />
    <FaqCard
      items={[
        { q: '审核需要多久？', a: '一般 1 个工作日内完成，结果会在本页展示。' },
        { q: '认证被拒绝怎么办？', a: '根据拒绝原因修改信息或照片后可重新提交，也可联系客服。' },
      ]}
    />
    <SupportEntry />
  </>
);

export default function VerifyPage() {
  const { user, refreshUser } = useAuth();
  const [realName, setRealName] = useState(user?.idCardName || '');
  const [idCard, setIdCard] = useState('');
  const [frontImage, setFrontImage] = useState<File | null>(null);
  const [backImage, setBackImage] = useState<File | null>(null);
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (side === 'front') {
      setFrontImage(file);
      setFrontPreview(URL.createObjectURL(file));
    } else {
      setBackImage(file);
      setBackPreview(URL.createObjectURL(file));
    }
  };

  const uploadFile = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('purpose', 'id-card');
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data.key;
  };

  const handleSubmit = async () => {
    setMessage(null);
    if (!realName || !idCard) { setMessage({ type: 'error', text: '请填写姓名和身份证号' }); return; }
    if (!/^\d{17}[\dXx]$/.test(idCard)) { setMessage({ type: 'error', text: '请输入 18 位有效身份证号' }); return; }
    if (!frontImage || !backImage) { setMessage({ type: 'error', text: '请上传身份证正反面照片' }); return; }
    setLoading(true);
    try {
      const frontKey = await uploadFile(frontImage);
      const backKey = await uploadFile(backImage);
      const res = await fetch('/api/user/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_card_name: realName, id_card: idCard, id_card_front: frontKey, id_card_back: backKey }),
      });
      const data = await res.json();
      if (data.error) { setMessage({ type: 'error', text: data.error }); return; }
      setMessage({ type: 'success', text: '实名认证已提交，请等待审核' });
      refreshUser?.();
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : '操作失败' });
    } finally {
      setLoading(false);
    }
  };

  // 已认证
  if (user?.verifyStatus === 'verified') {
    return (
      <div>
        <PageHeader breadcrumb={BREADCRUMB} title="实名认证" description="实名信息提交后不可自行更换或注销" />
        <ProfileContent aside={aside}>
          <SectionCard icon={<CheckMarkIcon className="h-4 w-4" />} title="认证状态" description="恭喜，你的账号已完成实名认证">
            <div className="flex flex-col items-center py-6 text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-[0_10px_28px_rgba(34,206,224,0.22)] ring-1 ring-[#22CEE0]/30">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#22CEE0] to-[#0EA5B7]">
                  <CheckMarkIcon className="h-8 w-8 text-white" />
                </span>
              </span>
              <p className="mt-4 text-base font-semibold text-[var(--ink)]">已完成实名认证</p>
              <p className="mt-2 text-[13px] text-[var(--ink-3)]">姓名：{user.realName}</p>
              <p className="mt-1 text-[12px] text-[var(--ink-4)]">实名成功后不支持更换或注销，如有疑问请咨询在线客服</p>
              <div className="mt-5 flex gap-2">
                <Link href="/profile/settings/info" className="dq-btn dq-btn-outline">返回个人信息</Link>
                <Link href="/profile/finance/withdraw" className="dq-btn dq-btn-primary">去提现</Link>
              </div>
            </div>
          </SectionCard>
        </ProfileContent>
      </div>
    );
  }

  // 审核中
  if (user?.verifyStatus === 'pending') {
    return (
      <div>
        <PageHeader breadcrumb={BREADCRUMB} title="实名认证" description="实名信息提交后不可自行更换或注销" />
        <ProfileContent aside={aside}>
          <SectionCard icon={<ClockIcon className="h-4 w-4" />} title="认证状态" description="资料已提交，正在人工审核">
            <div className="flex flex-col items-center py-6 text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-[0_10px_28px_rgba(25,102,255,0.16)] ring-1 ring-[var(--hairline)]">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--brand-soft)]">
                  <ClockIcon className="h-8 w-8 text-[var(--brand)]" />
                </span>
              </span>
              <p className="mt-4 text-base font-semibold text-[var(--ink)]">实名认证审核中</p>
              <p className="mt-2 text-[13px] text-[var(--ink-3)]">一般 1 个工作日内完成，请耐心等待</p>
            </div>
          </SectionCard>
        </ProfileContent>
      </div>
    );
  }

  // 被拒绝
  if (user?.verifyStatus === 'rejected') {
    return (
      <div>
        <PageHeader breadcrumb={BREADCRUMB} title="实名认证" description="实名信息提交后不可自行更换或注销" />
        <ProfileContent aside={aside}>
          <SectionCard icon={<XIcon className="h-4 w-4" />} title="认证状态" description="资料审核未通过，请修改后重新提交">
            <div className="flex flex-col items-center py-6 text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-[0_10px_28px_rgba(254,44,85,0.16)] ring-1 ring-[var(--price)]/25">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--price)]/10">
                  <XIcon className="h-8 w-8 text-[var(--price)]" />
                </span>
              </span>
              <p className="mt-4 text-base font-semibold text-[var(--ink)]">实名认证被拒绝</p>
              <p className="mt-2 text-[13px] text-[var(--ink-3)]">拒绝原因：{user.verifyRejectedReason || '未说明'}</p>
              <p className="mt-1 text-[12px] text-[var(--ink-4)]">请修改信息后重新提交，或联系在线客服</p>
              <Link href="/support" className="dq-btn dq-btn-outline mt-5">联系在线客服</Link>
            </div>
          </SectionCard>
        </ProfileContent>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        breadcrumb={BREADCRUMB}
        title="实名认证"
        description="完成实名认证后才能参与抢券、回兑与提现，认证后不可自行更改"
        actions={<span className="dq-badge dq-badge-gray">未认证</span>}
      />

      <ProfileContent aside={aside}>
        <SectionCard
          icon={<ShieldIcon className="h-4 w-4" />}
          title="身份信息"
          description="请填写与身份证一致的姓名与号码"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="real-name" className="dq-label">真实姓名</label>
              <input
                id="real-name"
                type="text"
                value={realName}
                onChange={(e) => setRealName(e.target.value)}
                placeholder="请输入真实姓名"
                className="dq-input mt-1.5"
              />
            </div>
            <div>
              <label htmlFor="id-card" className="dq-label">身份证号</label>
              <input
                id="id-card"
                type="text"
                value={idCard}
                onChange={(e) => setIdCard(e.target.value.trim())}
                placeholder="请输入 18 位身份证号"
                maxLength={18}
                className="dq-input mt-1.5 font-mono tabular-nums"
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          icon={<CameraIcon className="h-4 w-4" />}
          title="证件照片"
          description="请上传清晰完整的身份证正反面照片，仅用于实名认证审核"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="dq-label">身份证正面（人像面）</span>
              <div className="relative mt-1.5">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileChange(e, 'front')}
                  className="absolute inset-0 z-10 cursor-pointer opacity-0"
                />
                <div className="flex h-40 w-full items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-[var(--hairline-strong)] bg-[var(--surface-2)] transition-colors hover:border-[var(--brand)]">
                  {frontPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={frontPreview} alt="身份证正面" className="h-full w-full object-contain" />
                  ) : (
                    <div className="text-center">
                      <CameraIcon className="mx-auto mb-1 h-7 w-7 text-[var(--ink-4)]" />
                      <span className="text-[13px] text-[var(--ink-3)]">点击上传身份证正面</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div>
              <span className="dq-label">身份证反面（国徽面）</span>
              <div className="relative mt-1.5">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileChange(e, 'back')}
                  className="absolute inset-0 z-10 cursor-pointer opacity-0"
                />
                <div className="flex h-40 w-full items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-[var(--hairline-strong)] bg-[var(--surface-2)] transition-colors hover:border-[var(--brand)]">
                  {backPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={backPreview} alt="身份证反面" className="h-full w-full object-contain" />
                  ) : (
                    <div className="text-center">
                      <CameraIcon className="mx-auto mb-1 h-7 w-7 text-[var(--ink-4)]" />
                      <span className="text-[13px] text-[var(--ink-3)]">点击上传身份证反面</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {message && (
            <div
              className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] ${
                message.type === 'success'
                  ? 'border-[#22CEE0]/30 bg-[#22CEE0]/5 text-[#0B7F8C]'
                  : 'border-[var(--price)]/20 bg-[var(--price)]/5 text-[var(--price)]'
              }`}
            >
              {message.type === 'success' ? <CheckMarkIcon className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />}
              {message.text}
            </div>
          )}
        </SectionCard>

        <div className="flex flex-col items-center gap-2">
          <button onClick={handleSubmit} disabled={loading} className="dq-btn dq-btn-primary dq-btn-lg w-full sm:max-w-xs">
            {loading ? '提交中...' : '提交认证'}
          </button>
          <p className="text-center text-[12px] text-[var(--ink-4)]">提交后信息将进入人工审核，审核结果会在本页展示</p>
        </div>
      </ProfileContent>
    </div>
  );
}
