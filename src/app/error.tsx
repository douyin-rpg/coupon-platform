'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/**
 * 全局错误边界：避免直接暴露 Next 默认的 "Application error"。
 * 常见原因：预览环境重新编译后浏览器仍引用旧 chunk，点击重新加载即可恢复。
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app-error]', error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--surface-2)] px-4">
      <div className="dq-card w-full max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--brand-soft)] text-2xl">⚠️</span>
        <h1 className="mt-4 text-lg font-semibold text-[var(--ink)]">页面加载出了点问题</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-3)]">
          可能是页面缓存过期或网络波动，点击下方按钮重新加载即可。
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button onClick={reset} className="dq-btn dq-btn-primary">重新加载</button>
          <Link href="/" className="dq-btn dq-btn-outline">返回首页</Link>
        </div>
        {process.env.NODE_ENV !== 'production' && (
          <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-[var(--surface-3)] p-3 text-left text-[11px] leading-relaxed text-[var(--ink-4)]">
            {error.message}
          </pre>
        )}
      </div>
    </div>
  );
}
