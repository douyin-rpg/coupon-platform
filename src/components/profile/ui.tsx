'use client';

import Link from 'next/link';
import { ChevronRightIcon, InfoIcon, ShieldIcon } from '@/components/icons';
import BankLogo from '@/components/bank-logo';

/** 个人中心统一页头：面包屑 + 标题 + 描述 + 右侧操作 */
export function PageHeader({
  breadcrumb,
  title,
  description,
  actions,
}: {
  breadcrumb: { label: string; href?: string }[];
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <nav className="flex flex-wrap items-center gap-1 text-[12px] text-[var(--ink-4)]">
        {breadcrumb.map((item, index) => (
          <span key={`${item.label}-${index}`} className="flex items-center gap-1">
            {index > 0 && <ChevronRightIcon className="h-3 w-3 text-[var(--ink-4)]/70" />}
            {item.href ? (
              <Link href={item.href} className="transition-colors hover:text-[var(--brand)]">{item.label}</Link>
            ) : (
              <span className="text-[var(--ink-3)]">{item.label}</span>
            )}
          </span>
        ))}
      </nav>
      <div className="mt-2.5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight text-[var(--ink)]">{title}</h1>
          {description && <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** 内容区栅格：主区 + 右侧说明栏 */
export function ProfileContent({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-5">
      <div className="min-w-0 flex-1 space-y-4">{children}</div>
      {aside && <aside className="hidden w-[280px] shrink-0 space-y-4 xl:block">{aside}</aside>}
    </div>
  );
}

/** 卡片头部：图标 + 标题 + 描述 + 右侧操作 */
export function SectionCard({
  icon,
  title,
  description,
  action,
  children,
  footer,
  className = '',
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`dq-card overflow-hidden ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-[var(--hairline)] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">{title}</h2>
            {description && <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-4)]">{description}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="px-5 py-5">{children}</div>
      {footer && <div className="border-t border-[var(--hairline)] bg-[var(--surface-2)] px-5 py-3.5">{footer}</div>}
    </section>
  );
}

/** 只读信息行 */
export function InfoRow({ label, value, valueClassName = '' }: { label: string; value: React.ReactNode; valueClassName?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#EEF2F7] py-3 text-[13px] last:border-b-0 last:pb-0 first:pt-0">
      <span className="shrink-0 text-[var(--ink-3)]">{label}</span>
      <span className={`min-w-0 truncate text-right font-medium text-[var(--ink)] ${valueClassName}`}>{value}</span>
    </div>
  );
}

/** 右侧提示卡 */
export function TipCard({
  title = '安全提示',
  icon,
  items,
  tone = 'brand',
}: {
  title?: string;
  icon?: React.ReactNode;
  items: string[];
  tone?: 'brand' | 'warning';
}) {
  const toneCls =
    tone === 'warning'
      ? 'bg-[#FFF7E6] text-[#C77700]'
      : 'bg-[var(--brand-soft)] text-[var(--brand)]';
  return (
    <div className="dq-card p-4">
      <div className="flex items-center gap-2">
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${toneCls}`}>
          {icon ?? <ShieldIcon className="h-4 w-4" />}
        </span>
        <h3 className="text-[13px] font-semibold text-[var(--ink)]">{title}</h3>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-[12px] leading-relaxed text-[var(--ink-3)]">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--brand)]/60" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 右侧常见问题卡 */
export function FaqCard({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="dq-card p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--surface-3)] text-[var(--ink-3)]">
          <InfoIcon className="h-4 w-4" />
        </span>
        <h3 className="text-[13px] font-semibold text-[var(--ink)]">常见问题</h3>
      </div>
      <div className="mt-2 divide-y divide-[#EEF2F7]">
        {items.map((item) => (
          <div key={item.q} className="py-2.5">
            <p className="text-[12px] font-medium text-[var(--ink-2)]">{item.q}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-4)]">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 联系客服入口 */
export function SupportEntry() {
  return (
    <Link
      href="/support"
      className="flex items-center justify-between rounded-xl border border-[var(--hairline)] bg-white px-4 py-3 transition-colors hover:border-[var(--brand)]/30 hover:bg-[var(--surface-3)]"
    >
      <span>
        <span className="block text-[13px] font-medium text-[var(--ink)]">需要帮助？</span>
        <span className="mt-0.5 block text-[12px] text-[var(--ink-4)]">在线客服 09:00-23:00 为你服务</span>
      </span>
      <span className="flex h-8 items-center rounded-lg bg-[var(--brand)] px-3 text-[12px] font-medium text-white">联系客服</span>
    </Link>
  );
}

/** 银行卡视觉卡 */
export function BankCardVisual({
  bankName,
  accountName,
  cardNumber,
  bound,
  bankCode,
  bankShort,
  cardType,
}: {
  bankName?: string | null;
  accountName?: string | null;
  cardNumber?: string | null;
  bound: boolean;
  bankCode?: string | null;
  bankShort?: string | null;
  cardType?: 'DC' | 'CC';
}) {
  const masked = cardNumber
    ? `${cardNumber.slice(0, 4)} **** **** ${cardNumber.slice(-4)}`
    : '**** **** **** ****';
  return (
    <div
      className="relative overflow-hidden rounded-2xl p-5 text-white shadow-[0_16px_40px_rgba(25,102,255,0.28)] md:p-6"
      style={{ background: 'var(--brand-grad)' }}
    >
      <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-16 -left-8 h-48 w-48 rounded-full bg-white/5" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-full ring-2 ring-white/30">
            <BankLogo code={bankCode} name={bankName} short={bankShort} size={36} />
          </span>
          <div>
            <div className="text-[14px] font-semibold">{bankName || '未绑定收款银行'}</div>
            <div className="text-[11px] text-white/70">{cardType === 'CC' ? '信用卡' : '储蓄卡'} · 提现收款账户</div>
          </div>
        </div>
        <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-medium">
          {bound ? '已绑定' : '未绑定'}
        </span>
      </div>
      <div className="relative mt-7 font-mono text-[19px] tracking-[0.14em] tabular-nums md:text-[21px]">{masked}</div>
      <div className="relative mt-5 flex items-end justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-white/60">持卡人</div>
          <div className="mt-0.5 text-[13px] font-medium">{accountName || '—'}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wide text-white/60">账户用途</div>
          <div className="mt-0.5 text-[13px] font-medium">提现打款</div>
        </div>
      </div>
    </div>
  );
}
