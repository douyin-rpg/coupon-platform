'use client';

import Link from 'next/link';

import { HomeIcon, HeadphoneIcon, ShoppingCartIcon, UserIcon } from '@/components/icons';

export default function BottomNav({ active = 'home' }: { active?: string }) {


  const tabs = [
    { key: 'home', label: '商城', href: '/', icon: HomeIcon },
    // 站内在线客服
    { key: 'service', label: '客服', href: '/support', icon: HeadphoneIcon },
    { key: 'cart', label: '购物车', href: '/cart', icon: ShoppingCartIcon },
    { key: 'me', label: '我', href: '/profile', icon: UserIcon },
  ];

  return (
    <nav className="safe-area-bottom fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--hairline)] bg-white md:hidden">
      <div className="flex h-14 items-center justify-around">
        {tabs.map((tab) => {
          const isActive = active === tab.key;
          const IconComp = tab.icon;

          return (
            <Link key={tab.key} href={tab.href} className="flex flex-1 justify-center py-1">
              <div className={`flex flex-col items-center gap-0.5 transition-colors ${isActive ? 'text-[var(--brand)]' : 'text-[var(--ink-4)]'}`}>
                <IconComp className={`h-5 w-5 ${isActive ? 'text-[var(--brand)]' : 'text-[var(--ink-4)]'}`} filled={isActive} />
                <span className={`text-[10px] ${isActive ? 'font-semibold' : 'font-normal'}`}>{tab.label}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

