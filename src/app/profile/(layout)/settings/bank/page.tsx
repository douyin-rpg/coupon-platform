'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { AlertIcon, BankIcon, CheckIcon, CheckMarkIcon, ChevronRightIcon, LockIcon, SearchIcon, ShieldIcon, XIcon } from '@/components/icons';
import {
  PageHeader,
  ProfileContent,
  SectionCard,
  InfoRow,
  TipCard,
  FaqCard,
  SupportEntry,
  BankCardVisual,
} from '@/components/profile/ui';
import BankLogo from '@/components/bank-logo';
import { formatCardNumber, luhnValid, detectBank, findBankByName, listBanks, loadBankData, displayCardNumber, type BankInfo } from '@/lib/bank-card';

type BankData = Awaited<ReturnType<typeof loadBankData>>;


/** 输入框非聚焦态：仅显示前四位与后四位 */
function maskInput(formatted: string): string {
  const digits = formatted.replace(/\D/g, '');
  if (digits.length <= 8) return formatted;
  return `${digits.slice(0, 4)} **** **** ${digits.slice(-4)}`;
}

export default function BankPage() {
  const { user, refreshUser } = useAuth();
  const [bankData, setBankData] = useState<BankData | null>(null);
  const [cardNumber, setCardNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [payPassword, setPayPassword] = useState('');
  const [manualBank, setManualBank] = useState<BankInfo | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [focused, setFocused] = useState(false);

  const isBound = !!user?.bankBound;

  useEffect(() => {
    loadBankData().then(setBankData).catch(() => {});
  }, []);

  // 已绑定账户的银行信息
  const boundBank = useMemo(() => (bankData ? findBankByName(user?.bankName, bankData) : null), [bankData, user?.bankName]);

  // 实时识别
  const detected = useMemo(() => {
    if (!bankData) return null;
    return detectBank(cardNumber, bankData);
  }, [bankData, cardNumber]);

  const activeBank = detected || manualBank;
  const digits = cardNumber.replace(/\D/g, '');
  const luhnOk = digits.length >= 12 ? luhnValid(digits) : null;
  const lengthOk = !activeBank?.cardLength || digits.length === activeBank.cardLength;

  const groups = useMemo(() => {
    if (!bankData) return [];
    const all = listBanks(bankData);
    if (!keyword.trim()) return all;
    const kw = keyword.trim();
    return all
      .map((group) => ({ ...group, banks: group.banks.filter((b) => b.name.includes(kw) || b.short.includes(kw)) }))
      .filter((group) => group.banks.length > 0);
  }, [bankData, keyword]);

  const handleCardChange = (value: string) => {
    setCardNumber(formatCardNumber(value));
    setManualBank(null);
    setMessage(null);
  };

  const handleBind = async () => {
    setMessage(null);
    if (!activeBank) { setMessage({ type: 'error', text: '请先输入银行卡号或手动选择银行' }); return; }
    if (!digits) { setMessage({ type: 'error', text: '请输入银行卡号' }); return; }
    if (!lengthOk) { setMessage({ type: 'error', text: `该银行卡号应为 ${activeBank.cardLength} 位数字` }); return; }
    if (luhnOk === false) { setMessage({ type: 'error', text: '银行卡号校验未通过，请核对后重试' }); return; }
    if (!accountName.trim()) { setMessage({ type: 'error', text: '请输入持卡人姓名' }); return; }
    if (!/^\d{6}$/.test(payPassword)) { setMessage({ type: 'error', text: '请输入 6 位数字支付密码' }); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/user/payment-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bank_account_name: accountName.trim(),
          bank_card_number: digits,
          bank_name: activeBank.name,
          payment_password: payPassword,
        }),
      });
      const data = await res.json();
      if (data.error) { setMessage({ type: 'error', text: data.error }); return; }
      setMessage({ type: 'success', text: '收款账户绑定成功' });
      setCardNumber('');
      setAccountName('');
      setPayPassword('');
      setManualBank(null);
      await refreshUser?.();
    } catch {
      setMessage({ type: 'error', text: '操作失败，请重试' });
    } finally {
      setLoading(false);
    }
  };

  const aside = (
    <>
      <TipCard
        icon={<ShieldIcon className="h-4 w-4" />}
        items={[
          '支持全国性银行、城商行、农商行及村镇银行储蓄卡',
          '输入卡号即可自动识别发卡行，无需手动选择',
          '收款账户用于提现打款，绑定前请核对持卡人与实名信息一致',
          '绑定后不可自行修改，如需更换请联系在线客服',
        ]}
      />
      <FaqCard
        items={[
          { q: '为什么识别不到我的银行？', a: '部分地方性银行卡 BIN 未收录，可点击「手动选择银行」从银行列表中查找。' },
          { q: '提现多久到账？', a: '提交申请后由平台审核，审核通过后 1-3 个工作日内到账。' },
          { q: '提现手续费怎么算？', a: '平台默认收取 1% 手续费，具体以提现页展示为准。' },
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
          { label: '收款账户' },
        ]}
        title="收款账户"
        description="提现款项将打款至已绑定的收款账户，支持全国各大银行与地方银行"
        actions={<span className={`dq-badge ${isBound ? 'dq-badge-brand' : 'dq-badge-gray'}`}>{isBound ? '已绑定' : '未绑定'}</span>}
      />

      <ProfileContent aside={aside}>
        <BankCardVisual
          bankName={isBound ? user?.bankName : activeBank?.name}
          accountName={isBound ? user?.bankAccountName : accountName || null}
          cardNumber={isBound ? user?.bankCardNumber : digits || null}
          bound={isBound}
          bankCode={isBound ? boundBank?.code : activeBank?.code}
          bankShort={isBound ? boundBank?.short : activeBank?.short}
          cardType={isBound ? undefined : activeBank?.cardType}
        />

        {isBound ? (
          <SectionCard
            icon={<BankIcon className="h-4 w-4" />}
            title="收款信息"
            description="账户信息绑定后不可自行修改，如需更换请联系在线客服"
            action={<span className="dq-badge dq-badge-brand">已认证信息</span>}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[12px] text-[var(--ink-4)]">
                  <AlertIcon className="h-3.5 w-3.5" />
                  更换收款账户需提交资料至人工审核
                </span>
                <a href="/support" className="dq-btn dq-btn-outline dq-btn-sm">申请更换</a>
              </div>
            }
          >
            <InfoRow label="开户银行" value={<span className="inline-flex items-center gap-1.5"><BankLogo code={boundBank?.code} name={user?.bankName} short={boundBank?.short} size={20} />{user?.bankName || '—'}</span>} />
            <InfoRow label="持卡人姓名" value={user?.bankAccountName || '—'} />
            <InfoRow label="银行卡号" value={displayCardNumber(user?.bankCardNumber)} valueClassName="font-mono tabular-nums" />
            <InfoRow label="绑定状态" value={<span className="dq-badge dq-badge-brand">已绑定</span>} />
          </SectionCard>
        ) : (
          <SectionCard
            icon={<BankIcon className="h-4 w-4" />}
            title="绑定收款账户"
            description="输入卡号自动识别发卡行，支持全国性银行、城商行、农商行与村镇银行"
            footer={
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-center gap-1.5 text-[12px] text-[var(--ink-4)]">
                  <ShieldIcon className="h-3.5 w-3.5" />
                  银行卡信息仅用于提现打款，平台全程加密存储
                </span>
                <button onClick={handleBind} disabled={loading} className="dq-btn dq-btn-primary sm:min-w-[132px]">
                  {loading ? '提交中...' : '确认绑定'}
                </button>
              </div>
            }
          >
            <div className="space-y-4">
              {/* 卡号 + 自动识别 */}
              <div>
                <label htmlFor="card-number" className="dq-label">银行卡号</label>
                <div className="relative mt-1.5">
                  <input
                    id="card-number"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    value={focused ? cardNumber : maskInput(cardNumber)}
                    onChange={(e) => handleCardChange(e.target.value)}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder="请输入本人储蓄卡卡号"
                    className="dq-input pr-12 font-mono tabular-nums"
                  />
                  {activeBank && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2">
                      <BankLogo code={activeBank.code} name={activeBank.name} short={activeBank.short} size={26} />
                    </span>
                  )}
                </div>

                {digits.length >= 3 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                    {activeBank ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)]">
                          <BankLogo code={activeBank.code} name={activeBank.name} short={activeBank.short} size={18} />
                          {activeBank.name}
                        </span>
                        <span className="dq-badge dq-badge-gray">{activeBank.type}</span>
                        <span className="dq-badge dq-badge-brand">{activeBank.cardType === 'CC' ? '信用卡' : '储蓄卡'}</span>
                        {luhnOk !== null && (
                          <span className={luhnOk && lengthOk ? 'inline-flex items-center gap-0.5 text-[#0B7F8C]' : 'inline-flex items-center gap-0.5 text-[var(--price)]'}>
                            {luhnOk && lengthOk ? <CheckMarkIcon className="h-3.5 w-3.5" /> : <AlertIcon className="h-3.5 w-3.5" />}
                            {luhnOk && lengthOk ? '卡号校验通过' : '卡号校验未通过'}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="flex items-center gap-1 text-[var(--ink-4)]">
                          <AlertIcon className="h-3.5 w-3.5" />
                          未识别到发卡行
                        </span>
                        <button onClick={() => setShowPicker(true)} className="dq-btn dq-btn-outline dq-btn-sm">
                          手动选择银行
                        </button>
                      </>
                    )}
                    {activeBank && (
                      <button onClick={() => setShowPicker(true)} className="text-[var(--brand)] hover:underline">
                        不是这家银行？手动选择
                      </button>
                    )}
                  </div>
                )}

                {manualBank && !detected && (
                  <p className="mt-1.5 text-[12px] text-[var(--ink-4)]">已手动选择：{manualBank.name}，请确认卡号与该行一致</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="account-name" className="dq-label">持卡人姓名</label>
                  <input
                    id="account-name"
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="请输入与实名一致的持卡人姓名"
                    className="dq-input mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="bank-pay-password" className="dq-label flex items-center gap-1">
                    <LockIcon className="h-3.5 w-3.5 text-[var(--ink-4)]" />
                    支付密码
                  </label>
                  <input
                    id="bank-pay-password"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={payPassword}
                    onChange={(e) => setPayPassword(e.target.value.replace(/\D/g, ''))}
                    placeholder="请输入 6 位支付密码"
                    aria-invalid={!!message && message.type === 'error'}
                    className={`dq-input mt-1.5 ${message && message.type === 'error' ? 'border-[#FE2C55]' : ''}`}
                  />
                </div>
              </div>

              {message && (
                <div
                  role="alert"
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
        )}
      </ProfileContent>

      {/* 银行选择弹窗 */}
      {showPicker && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(22,24,35,0.5)] p-0 md:items-center md:p-4" onClick={() => setShowPicker(false)}>
          <div className="flex max-h-[80vh] w-full flex-col rounded-t-2xl bg-white md:max-w-lg md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-4">
              <h3 className="text-[16px] font-semibold text-[var(--ink)]">选择开户银行</h3>
              <button onClick={() => setShowPicker(false)} className="text-[var(--ink-4)] hover:text-[var(--ink)]">
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-[var(--hairline)] px-5 py-3">
              <div className="relative">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索银行名称，如 工商、农商、村镇"
                  className="dq-input pl-9"
                />
                <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-4)]" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-2">
              {groups.length === 0 && <p className="py-8 text-center text-[13px] text-[var(--ink-4)]">未找到匹配的银行</p>}
              {groups.map((group) => (
                <div key={group.type} className="mb-1">
                  <div className="px-2 pb-1 pt-2 text-[11px] font-medium text-[var(--ink-4)]">{group.type}</div>
                  {group.banks.map((bank) => (
                    <button
                      key={bank.code}
                      onClick={() => {
                        setManualBank({ code: bank.code, name: bank.name, short: bank.short, type: group.type });
                        setShowPicker(false);
                        setMessage(null);
                      }}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[var(--surface-3)]"
                    >
                      <BankLogo code={bank.code} name={bank.name} short={bank.short} size={28} />
                      <span className="flex-1 truncate text-[13px] text-[var(--ink-2)]">{bank.name}</span>
                      <ChevronRightIcon className="h-4 w-4 text-[var(--ink-4)]" />
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
