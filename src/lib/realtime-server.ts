/**
 * 服务端 Realtime Broadcast：只广播「有变化」的信号，不携带消息内容。
 * 客户端收到信号后再走已鉴权的 REST 接口拉取数据，避免敏感内容出现在公开广播频道。
 */
export type RealtimeAudience = 'admin' | 'all' | `user:${string}`;

export interface RealtimeSignal {
  audience: RealtimeAudience;
  type: 'message' | 'read' | 'closed' | 'reopen' | 'settings' | 'notify';
  conversationId?: string;
  userId?: string;
}

/**
 * 向 Supabase Realtime 广播频道 `chat-signal` 发送信号。
 * 失败时静默忽略（前端仍有自适应轮询兜底）。
 */
export async function broadcastChatSignal(signal: RealtimeSignal): Promise<void> {
  const url = process.env.COZE_SUPABASE_URL;
  const key = process.env.COZE_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: key,
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        messages: [
          {
            topic: 'chat-signal',
            event: 'signal',
            payload: signal,
            private: false,
          },
        ],
      }),
    });
  } catch {
    // 忽略：轮询兜底仍然有效
  }
}
