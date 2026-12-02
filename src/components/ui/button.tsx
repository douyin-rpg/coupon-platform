import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

/**
 * 按钮契约（P0 · 抖音电商官网对齐）
 * - 主色 #1966FF，hover #0F4BC2，r8；导航/卡片 CTA 用 r6 + 30px 高（官网同款）
 * - 渐变只用于营销位（#19ACFF → #1966FF）
 * - 业务语义红 #FE2C55 只用于抢购/价格等语义
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] text-[13px] font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-45 active:scale-[.98] [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-[#1966FF]/30 aria-invalid:ring-destructive/20 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: 'bg-[#1966FF] text-white hover:bg-[#0F4BC2]',
        'brand-outline': 'border border-[#1966FF] bg-white text-[#1966FF] hover:bg-[#F6FBFF]',
        'brand-pill': 'rounded-full border border-[#1966FF] bg-white text-[#1966FF] hover:bg-[#F6FBFF]',
        'brand-gradient': 'bg-gradient-to-r from-[#19ACFF] to-[#1966FF] text-white hover:brightness-105',
        'brand-soft': 'bg-[#1966FF]/10 text-[#1966FF] hover:bg-[#1966FF]/15',
        destructive:
          'bg-[#FE2C55] text-white hover:bg-[#D81F45] focus-visible:ring-destructive/20',
        outline:
          'border border-[#E4EFF9] bg-white text-[#161823] hover:bg-[#F6FBFF] hover:border-[#1966FF]/35',
        secondary: 'bg-[#E7F5FF] text-[#1966FF] hover:bg-[#D9EFFF]',
        ghost: 'hover:bg-[#F6FBFF] hover:text-[#1966FF]',
        link: 'text-[#1966FF] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4',
        /** 官网导航登录按钮：59×30 / r6 / 12px */
        nav: 'h-[30px] px-4 rounded-[6px] text-xs',
        /** 官网卡片 CTA：105×30 / r8 / 12px */
        cta: 'h-[30px] px-4 text-xs',
        sm: 'h-8 rounded-[8px] px-3 text-xs',
        lg: 'h-11 rounded-[8px] px-6 text-sm',
        icon: 'size-9',
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
      pill: {
        true: 'rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  pill,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    pill?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, pill, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
