'use client';

import { createClient } from '@supabase/supabase-js';

/**
 * 浏览器端 Realtime 信号订阅：
 * - 订阅公共广播频道 `chat-signal`
 * - 只接收与自己身份匹配的「有变化」信号（内容仍走 REST 受保护接口）
 * - Supabase 不可用时返回空清理函数，页面自动退回轮询
 */
export interface RealtimeSignalPayload {
  audience: 'admin' | 'all' | `user:${string}`;
  type: 'message' | 'read' | 'closed' | 'reopen' | 'settings' | 'notify';
  conversationId?: string;
  userId?: string;
}

export async function subscribeChatSignal(
  audience: 'admin' | `user:${string}`,
  onSignal: (signal: RealtimeSignalPayload) => void,
  onStatus?: (connected: boolean) => void,
): Promise<() => void> {
  try {
    const res = await fetch('/api/realtime/config');
    if (!res.ok) return () => {};
    const cfg = await res.json();
    if (!cfg?.enabled || !cfg.url || !cfg.anonKey) return () => {};

    const client = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const channel = client
      .channel('chat-signal', { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'signal' }, (event) => {
        const signal = event.payload as RealtimeSignalPayload | undefined;
        if (!signal) return;
        if (signal.audience === 'all' || signal.audience === audience) {
          onSignal(signal);
        }
      })
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') onStatus?.(true);
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          onStatus?.(false);
        }
      });

    return () => {
      try {
        void client.removeChannel(channel);
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}
