'use client';

import { useEffect } from 'react';

/**
 * 自动检测旧版本并刷新：
 * 1. 监听 JS chunk 加载失败（发版后旧页面引用的 chunk 已被删除，常见于 Safari/微信内置浏览器白屏）→ 自动刷新一次
 * 2. 定时轮询 /api/version，发现服务器构建版本变化 → 自动刷新
 * 刷新带 30 秒冷却，避免死循环。
 */
const RELOAD_KEY = 'app_stale_reload_at';
const COOLDOWN_MS = 30_000;

function reloadOnce(reason: string) {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || '0');
    if (Date.now() - last < COOLDOWN_MS) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    console.warn('[version-check] 检测到旧版本资源，正在刷新：', reason);
    window.location.reload();
  } catch {
    window.location.reload();
  }
}

export default function AutoReloadOnStale() {
  useEffect(() => {
    const isChunkError = (text: string) =>
      /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
        text,
      );

    const onError = (event: Event) => {
      const err = event as ErrorEvent;
      const target = event.target as HTMLScriptElement | HTMLLinkElement | null;
      const resourceUrl =
        target && 'src' in target ? String(target.src || '') : target && 'href' in target ? String(target.href || '') : '';
      const message = String(err.message || '');
      const isNextAsset = resourceUrl.includes('/_next/static/');
      if (isNextAsset && (target?.tagName === 'SCRIPT' || target?.tagName === 'LINK')) {
        reloadOnce(`资源加载失败: ${resourceUrl}`);
        return;
      }
      if (isChunkError(`${message} ${resourceUrl}`)) {
        reloadOnce(message || resourceUrl);
      }
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const text = typeof reason === 'string' ? reason : String(reason?.message || reason || '');
      if (isChunkError(text)) reloadOnce(text);
    };

    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);

    // 版本轮询：发版后让打开的旧页面自动刷新
    let baseline = '';
    let stopped = false;
    const checkVersion = async () => {
      if (stopped) return;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const buildId = String(data?.buildId || '');
        if (!buildId) return;
        if (!baseline) {
          baseline = buildId;
        } else if (buildId !== baseline) {
          reloadOnce(`服务器版本已更新（${baseline} → ${buildId}）`);
        }
      } catch {
        // 网络错误忽略，下次再试
      }
    };

    void checkVersion();
    const timer = window.setInterval(checkVersion, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkVersion();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return null;
}
