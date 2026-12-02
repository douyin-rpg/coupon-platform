'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/** 根布局异常兜底（layout 本身报错时使用） */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global-error]', error);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif', background: '#f9fbff' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ width: '100%', maxWidth: 420, background: '#fff', border: '1px solid #e4eff9', borderRadius: 12, padding: 32, textAlign: 'center', boxShadow: '0 4px 4px rgba(0,0,0,.04)' }}>
            <div style={{ fontSize: 28 }}>⚠️</div>
            <h1 style={{ margin: '12px 0 0', fontSize: 18, fontWeight: 600, color: '#161823' }}>页面加载出了点问题</h1>
            <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.7, color: 'rgba(0,0,0,.6)' }}>
              可能是页面缓存过期或网络波动，点击下方按钮重新加载。
            </p>
            <div style={{ marginTop: 20, display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button
                onClick={reset}
                style={{ height: 36, padding: '0 20px', borderRadius: 8, border: 'none', background: '#1966ff', color: '#fff', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
              >
                重新加载
              </button>
              <Link
                href="/"
                style={{ height: 36, lineHeight: '36px', padding: '0 20px', borderRadius: 8, border: '1px solid #1966ff', color: '#1966ff', fontSize: 13, fontWeight: 500, textDecoration: 'none' }}
              >
                返回首页
              </Link>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
