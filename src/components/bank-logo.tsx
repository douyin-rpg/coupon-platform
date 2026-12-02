import { bankColor } from '@/lib/bank-card';
import { BANK_LOGO_CODES } from '@/lib/bank-logos';

/**
 * 银行图标：
 * - 已收录真实徽标的银行（212 家，含国有/股份制/城商/农商/村镇）显示官方 logo；
 * - 未收录的银行用品牌色 + 银行简称圆圈兜底。
 */
export default function BankLogo({
  code,
  name,
  short,
  size = 36,
  className = '',
  plain = false,
}: {
  code?: string | null;
  name?: string | null;
  short?: string | null;
  size?: number;
  className?: string;
  /** 不套白色圆底（用于深色渐变卡面上的白底场景由外部控制） */
  plain?: boolean;
}) {
  const hasLogo = !!code && BANK_LOGO_CODES.has(code);
  const label = (short || name || '银行').slice(0, 2);
  const color = bankColor(code, name);

  if (hasLogo) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ${plain ? '' : 'ring-1 ring-black/5'} ${className}`}
        style={{ width: size, height: size }}
        title={name || label}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/images/banks/${code}.png`}
          alt={name || label}
          width={size}
          height={size}
          className="h-full w-full object-contain p-[8%]"
          loading="lazy"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${color} 0%, ${color}CC 100%)`,
        fontSize: Math.max(10, Math.round(size * 0.3)),
        boxShadow: `0 4px 10px ${color}33`,
      }}
      title={name || label}
    >
      {label}
    </span>
  );
}
