'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { HomeIcon, HeadphoneIcon, ShoppingCartIcon, UserIcon } from '@/components/icons';

export default function BottomNav({ active = 'home' }: { active?: string }) {
  const { user } = useAuth();
  const [supportUnread, setSupportUnread] = useState(0);
  const prevUnreadRef = useRef(0);

  // 客服未读轮询：红点 + 浏览器通知（页面隐藏时）
  useEffect(() => {
    if (!user) return;
    let stopped = false;
    const fetchUnread = async () => {
      try {
        const res = await fetch('/api/user/support/unread');
        if (!res.ok) return;
        const data = await res.json();
        if (stopped) return;
        const unread = Number(data?.unread) || 0;
        setSupportUnread(unread);
        const increased = unread > prevUnreadRef.current;
        prevUnreadRef.current = unread;
        if (increased && document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('客服有新回复', { body: '点击查看抖音客服的最新消息', tag: 'support-unread' });
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore
      }
    };
    void fetchUnread();
    const timer = window.setInterval(fetchUnread, 15000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [user]);

  const requestNotifyPermission = () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  };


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
            <Link
              key={tab.key}
              href={tab.href}
              onClick={() => {
                if (tab.key === 'service') requestNotifyPermission();
              }}
              className="flex flex-1 justify-center py-1"
            >
              <div className={`relative flex flex-col items-center gap-0.5 transition-colors ${isActive ? 'text-[var(--brand)]' : 'text-[var(--ink-4)]'}`}>
                <IconComp className={`h-5 w-5 ${isActive ? 'text-[var(--brand)]' : 'text-[var(--ink-4)]'}`} filled={isActive} />
                <span className={`text-[10px] ${isActive ? 'font-semibold' : 'font-normal'}`}>{tab.label}</span>
                {tab.key === 'service' && supportUnread > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--price)] px-1 text-[9px] font-semibold leading-none text-white">
                    {supportUnread > 99 ? '99+' : supportUnread}
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

