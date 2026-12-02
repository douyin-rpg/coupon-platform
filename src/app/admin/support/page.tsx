'use client';

import { useEffect } from 'react';

/** 旧版客服入口：统一跳转到新版工作台 /kefu（避免两套实现逻辑漂移） */
export default function AdminSupportRedirectPage() {
  useEffect(() => {
    window.location.replace('/kefu');
  }, []);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <p className="text-sm font-medium text-[var(--ink)]">正在打开新版客服工作台…</p>
        <p className="mt-1 text-xs text-[var(--ink-4)]">
          如果没有自动跳转，<a href="/kefu" className="text-[var(--brand)] underline">点此进入</a>
        </p>
      </div>
    </div>
  );
}
