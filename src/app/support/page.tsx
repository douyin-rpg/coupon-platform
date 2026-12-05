'use client';

import { useAuth } from '@/contexts/auth-context';
import { chatImageSrc } from '@/lib/chat-image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useCallback } from 'react';
import { createWsConnection, type WsConnection } from '@/lib/ws-client';
import { subscribeChatSignal } from '@/lib/realtime-client';
import { ArrowLeftIcon, MusicIcon, SendIcon, PictureIcon } from '@/components/icons';
import type { ChatConversation, ChatMessage, SupportSettings } from '@/lib/support';

const DEFAULT_SETTINGS: SupportSettings = {
  online: 'online',
  work_start: '09:00',
  work_end: '23:00',
  auto_greeting: '',
  avatar: '',
  auto_replies: [],
};

const FAQ_LIST = [
  { q: '抢券失败怎么办？', icon: '🎫' },
  { q: '回兑多久到账？', icon: '🔁' },
  { q: '提现手续费多少？', icon: '💳' },
  { q: '怎么绑定收款银行卡？', icon: '🏦' },
];

interface PendingMessage {
  id: string;
  content: string;
  msgType: 'text' | 'image';
  imageUrl?: string;
  /** 图片消息实际发送的 storage key */
  sendKey?: string;
  status: 'sending' | 'failed';
}

function compressImage(file: File, maxSize = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('canvas error'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function mergeMessages(prev: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const map = new Map(prev.map((m) => [m.id, m]));
  incoming.forEach((m) => {
    const old = map.get(m.id);
    map.set(m.id, old && old.is_read && !m.is_read ? old : { ...old, ...m });
  });
  return [...map.values()].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

function isWorkTime(settings: SupportSettings): boolean {
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const parse = (s: string) => {
    const [h, m] = s.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const start = parse(settings.work_start);
  const end = parse(settings.work_end);
  return start <= end ? cur >= start && cur <= end : cur >= start || cur <= end;
}

export default function SupportPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [settings, setSettings] = useState<SupportSettings>(DEFAULT_SETTINGS);
  const [sendingImage, setSendingImage] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [toast, setToast] = useState('');
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveContact, setLeaveContact] = useState('');
  const [leaveContent, setLeaveContent] = useState('');
  const [ratingOpen, setRatingOpen] = useState(true);
  const [ratingScore, setRatingScore] = useState(0);
  const [ratingResolved, setRatingResolved] = useState(true);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [pollingMode, setPollingMode] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const connRef = useRef<WsConnection | null>(null);
  const conversationRef = useRef<ChatConversation | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const lastCreatedRef = useRef('');
  const lastActivityRef = useRef(Date.now());
  const refreshRef = useRef<(() => void) | null>(null);
  const pendingTimers = useRef<Map<string, number>>(new Map());
  const toastTimer = useRef<number | null>(null);
  const wsFailRef = useRef(0);
  const baseTitleRef = useRef('');

  conversationRef.current = conversation;

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  const updateLastCreated = useCallback((list: ChatMessage[]) => {
    const latest = list.reduce((acc, m) => (m.created_at > acc ? m.created_at : acc), '');
    if (latest && latest > lastCreatedRef.current) lastCreatedRef.current = latest;
  }, []);

  const clearPending = useCallback((clientMsgId: string) => {
    setPending((prev) => prev.filter((p) => p.id !== clientMsgId));
    const timer = pendingTimers.current.get(clientMsgId);
    if (timer) window.clearTimeout(timer);
    pendingTimers.current.delete(clientMsgId);
  }, []);

  const markRead = useCallback(() => {
    const cid = conversationRef.current?.id;
    if (!cid) return;
    if (connRef.current && connRef.current.readyState === WebSocket.OPEN) {
      connRef.current.send({ type: 'chat:read', payload: { conversationId: cid } });
    } else {
      fetch('/api/user/support/read', { method: 'POST' }).catch(() => {});
    }
  }, []);

  const markMyMessagesRead = useCallback(() => {
    setMessages((prev) => prev.map((m) => (m.sender === 'user' ? { ...m, is_read: true } : m)));
  }, []);

  // 登录守卫
  useEffect(() => {
    if (!loading && !user) router.push('/login?redirect=/support');
  }, [loading, user, router]);

  // 页面切回时恢复标题
  useEffect(() => {
    baseTitleRef.current = document.title;
    const onVis = () => {
      if (!document.hidden) document.title = baseTitleRef.current || '惠抢券 - 抵扣券抢购平台';
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // 初次加载历史
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/user/support');
        if (!res.ok) throw new Error('failed');
        const data = await res.json();
        if (cancelled) return;
        setConversation(data.conversation || null);
        const initialMessages = (data.messages || []) as ChatMessage[];
        setMessages(initialMessages);
        setHasMoreHistory(initialMessages.length >= 200);
        updateLastCreated(initialMessages);
        if (data.settings) setSettings(data.settings as SupportSettings);
        setLoadFailed(false);
        scrollToBottom();
        if ((data.unread || 0) > 0) markRead();
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setConnecting(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [user, scrollToBottom, updateLastCreated, markRead]);

  // WebSocket
  useEffect(() => {
    if (!user) return;
    const conn = createWsConnection({
      path: '/ws/chat',
      onOpen: () => {
        wsFailRef.current = 0;
        setPollingMode(false);
        setConnected(true);
        setConnecting(false);
        setLoadFailed(false);
      },
      onClose: () => {
        setConnected(false);
        setConnecting(true);
        wsFailRef.current += 1;
        // 连续失败（如 Vercel 无 WebSocket）→ 切轮询模式，不再常驻提示断线
        if (wsFailRef.current >= 2) {
          setPollingMode(true);
          setConnecting(false);
        }
      },
      onError: () => {
        setConnected(false);
        wsFailRef.current += 1;
        if (wsFailRef.current >= 2) {
          setPollingMode(true);
          setConnecting(false);
        }
      },
      onMessage: (msg) => {
        if (msg.type === 'chat:ready') return;
        if (msg.type === 'chat:init') {
          const p = (msg.payload || {}) as {
            conversation: ChatConversation;
            messages: ChatMessage[];
            settings?: SupportSettings;
          };
          setConversation(p.conversation || null);
          setMessages((p.messages || []) as ChatMessage[]);
          updateLastCreated((p.messages || []) as ChatMessage[]);
          if (p.settings) setSettings(p.settings as SupportSettings);
          setConnecting(false);
          scrollToBottom();
          return;
        }
        if (msg.type === 'chat:status') {
          const p = (msg.payload || {}) as { settings?: SupportSettings };
          if (p.settings) setSettings(p.settings as SupportSettings);
          return;
        }
        if (msg.type === 'chat:message') {
          const p = (msg.payload || {}) as {
            conversation: ChatConversation;
            message: ChatMessage;
            clientMsgId?: string;
          };
          if (p.clientMsgId) clearPending(p.clientMsgId);
          setConversation(p.conversation || null);
          setMessages((prev) => mergeMessages(prev, [p.message]));
          updateLastCreated([p.message]);
          scrollToBottom();
          if (p.message.sender === 'admin') {
            markRead();
            if (document.hidden) document.title = '【新回复】惠抢券在线客服';
          }
          return;
        }
        if (msg.type === 'chat:read') {
          const p = (msg.payload || {}) as { role?: string };
          if (p.role === 'admin') markMyMessagesRead();
          return;
        }
        if (msg.type === 'chat:closed') {
          const p = (msg.payload || {}) as { conversation: ChatConversation };
          setConversation(p.conversation || null);
          setRatingSubmitted(false);
          setRatingScore(0);
          setRatingComment('');
          setRatingResolved(true);
          return;
        }
        if (msg.type === 'chat:reopen') {
          const p = (msg.payload || {}) as { conversation: ChatConversation };
          setConversation(p.conversation || null);
          return;
        }
        if (msg.type === 'chat:error') {
          const p = (msg.payload || {}) as { message?: string };
          if (p.message) showToast(p.message);
        }
      },
    });
    connRef.current = conn;
    return () => {
      conn.close();
      connRef.current = null;
      setConnected(false);
    };
  }, [user, scrollToBottom, updateLastCreated, markRead, markMyMessagesRead, clearPending, showToast]);

  // 进入轮询模式后关闭 WS（Vercel 等无 WebSocket 环境不再持续重试）
  useEffect(() => {
    if (!pollingMode) return;
    connRef.current?.close();
    connRef.current = null;
    setConnected(false);
  }, [pollingMode]);

  // Supabase Realtime 信号：收到「有新消息/已读/关闭」立即刷新；不可用时自动退回轮询
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    void subscribeChatSignal(
      `user:${user.id}`,
      () => {
        lastActivityRef.current = Date.now();
        refreshRef.current?.();
      },
      (connected) => setRealtimeConnected(connected),
    ).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      cleanup = fn;
    });
    return () => {
      cancelled = true;
      cleanup?.();
      setRealtimeConnected(false);
    };
  }, [user?.id]);

  // 轮询兜底：自适应间隔（Realtime 可用时降频，有活跃会话 2.5s / 空闲 8s / 页面隐藏 20s）
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let timer: number | null = null;
    const tick = async () => {
      try {
        const after = lastCreatedRef.current;
        const res = await fetch(`/api/user/support${after ? `?after=${encodeURIComponent(after)}` : ''}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setConversation(data.conversation || null);
        if (data.settings) setSettings(data.settings as SupportSettings);
        const incoming = (data.messages || []) as ChatMessage[];
        if (incoming.length) {
          lastActivityRef.current = Date.now();
          setMessages((prev) => mergeMessages(prev, incoming));
          updateLastCreated(incoming);
          if (incoming.some((m) => m.sender === 'admin')) {
            markRead();
            if (document.hidden) document.title = '【新回复】惠抢券在线客服';
          }
          scrollToBottom();
        }
        if ((data.unread || 0) > 0) markRead();
      } catch {
        // ignore
      }
    };
    refreshRef.current = () => {
      void tick();
    };
    const schedule = () => {
      if (cancelled) return;
      const hidden = typeof document !== 'undefined' && document.hidden;
      const active = Date.now() - lastActivityRef.current < 60_000;
      const delay = realtimeConnected
        ? hidden
          ? 30_000
          : active
            ? 10_000
            : 30_000
        : hidden
          ? 20_000
          : active
            ? 2_500
            : 8_000;
      timer = window.setTimeout(async () => {
        if (!connected) await tick();
        schedule();
      }, delay);
    };
    const onVisibility = () => {
      if (!document.hidden && !connected) void tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    schedule();
    return () => {
      cancelled = true;
      refreshRef.current = null;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user, connected, realtimeConnected, updateLastCreated, markRead, scrollToBottom]);

  const loadEarlier = useCallback(async () => {
    if (loadingMore || !messages.length) return;
    setLoadingMore(true);
    try {
      const first = messages[0];
      const res = await fetch(`/api/user/support?before=${encodeURIComponent(first.created_at)}`);
      if (res.ok) {
        const data = await res.json();
        const older = (data.messages || []) as ChatMessage[];
        if (older.length < 50) setHasMoreHistory(false);
        if (older.length) {
          setMessages(prev => mergeMessages(older, prev));
          setHasMoreHistory(older.length >= 50);
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, messages]);

  const sendChatMessage = useCallback(
    async (
      content: string,
      msgType: 'text' | 'image' = 'text',
      imageUrl?: string,
      previewUrl?: string,
    ) => {
      if (!content) return;
      lastActivityRef.current = Date.now();
      const clientMsgId = `c${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
      setPending((prev) => [
        ...prev,
        {
          id: clientMsgId,
          content,
          msgType,
          imageUrl: chatImageSrc(imageUrl) || previewUrl,
          sendKey: msgType === 'image' ? imageUrl : undefined,
          status: 'sending',
        },
      ]);
      scrollToBottom();

      const markFailed = () => {
        setPending((prev) => prev.map((p) => (p.id === clientMsgId ? { ...p, status: 'failed' } : p)));
      };
      const timer = window.setTimeout(() => markFailed(), 12000);
      pendingTimers.current.set(clientMsgId, timer);

      if (connRef.current && connRef.current.readyState === WebSocket.OPEN) {
        connRef.current.send({ type: 'chat:send', payload: { content, msgType, imageUrl, clientMsgId } });
        return;
      }

      try {
        const res = await fetch('/api/user/support', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, msgType, imageUrl }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || '发送失败');
        clearPending(clientMsgId);
        const incoming: ChatMessage[] = [];
        if (data.message) incoming.push(data.message);
        if (data.autoReply) incoming.push(data.autoReply);
        if (incoming.length) {
          setMessages((prev) => mergeMessages(prev, incoming));
          updateLastCreated(incoming);
        }
        setConversation(data.conversation || null);
        scrollToBottom();
      } catch {
        markFailed();
      }
    },
    [scrollToBottom, clearPending, updateLastCreated],
  );

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);
    await sendChatMessage(text);
    setSending(false);
  };

  const retryPending = async (item: PendingMessage) => {
    clearPending(item.id);
    await sendChatMessage(item.content, item.msgType, item.sendKey || item.imageUrl, item.imageUrl);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('请选择图片文件');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('图片不能超过 8MB');
      return;
    }
    setSendingImage(true);
    try {
      const dataUrl = await compressImage(file);
      let imageKey = dataUrl;
      let previewUrl = dataUrl;
      // 上传到私有 bucket：库里只存 key，服务端下发签名 URL 用于展示
      try {
        const blob = await (await fetch(dataUrl)).blob();
        const fd = new FormData();
        fd.append('file', new File([blob], `chat-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        fd.append('purpose', 'chat');
        const up = await fetch('/api/upload', { method: 'POST', body: fd });
        if (up.ok) {
          const json = await up.json();
          if (json?.key) {
            imageKey = json.key as string;
            previewUrl = (json.url as string) || dataUrl;
          }
        }
      } catch {
        // 上传失败退回 dataURL（服务端限制 2MB 内）
      }
      await sendChatMessage('[图片]', 'image', imageKey, previewUrl);
    } catch {
      showToast('图片发送失败，请重试');
    } finally {
      setSendingImage(false);
    }
  };

  const submitLeaveMessage = async () => {
    const contact = leaveContact.trim();
    const text = leaveContent.trim();
    if (!contact || !text) {
      showToast('请填写联系方式和问题描述');
      return;
    }
    await sendChatMessage(`【离线留言】\n联系方式：${contact}\n问题：${text}`);
    setLeaveOpen(false);
    setLeaveContact('');
    setLeaveContent('');
    showToast('留言已提交，客服上线后会尽快联系您');
  };

  const submitRating = async () => {
    if (!ratingScore) {
      showToast('请先选择星级');
      return;
    }
    try {
      const res = await fetch('/api/user/support/rating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score: ratingScore, resolved: ratingResolved, comment: ratingComment }),
      });
      if (!res.ok) throw new Error();
      setRatingSubmitted(true);
      showToast('感谢您的评价');
    } catch {
      showToast('评价提交失败，请稍后再试');
    }
  };

  if (loading || !user) {
    return (
      <div className="support-shell flex items-center justify-center bg-[#F5F7FA]">
        <span className="text-gray-400">加载中...</span>
      </div>
    );
  }

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (sameDay) return hm;
    return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
  };

  const configuredFaq = (settings.auto_replies || [])
    .map((rule) => rule.keyword.split(/[,，、\s]+/).map((k) => k.trim()).filter(Boolean)[0])
    .filter(Boolean)
    .slice(0, 4)
    .map((keyword, idx) => ({ q: `${keyword}怎么办？`, icon: FAQ_LIST[idx]?.icon || '💬' }));
  const faqList = configuredFaq.length ? configuredFaq : FAQ_LIST;

  const isClosed = conversation?.status === 'closed';
  const offlineNow = settings.online === 'offline' || !isWorkTime(settings);
  const statusText =
    settings.online === 'busy'
      ? '客服忙碌中，请耐心等待'
      : settings.online === 'offline'
        ? '客服暂离，留言将尽快回复'
        : '客服在线，通常几分钟内回复';
  const statusColor =
    settings.online === 'busy'
      ? 'bg-amber-400'
      : settings.online === 'offline'
        ? 'bg-gray-400'
        : 'bg-green-400';

  return (
    <div className="support-shell flex flex-col overflow-hidden bg-[#F5F7FA]">
      {/* Header - 抖音风格 */}
      <header className="bg-gradient-to-r from-[#060E1A] via-[#0A1A30] to-[#060E1A] text-white">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3.5 sm:px-6">
          <button
            onClick={() => router.back()}
            className="p-2 -ml-2 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="返回"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </button>
          <div className="relative">
            {settings.avatar ? (
              <img
                src={settings.avatar}
                alt="客服"
                className="w-11 h-11 rounded-full object-cover shadow-lg shadow-[#00D4FF]/20 ring-2 ring-white/20"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] flex items-center justify-center shadow-lg shadow-[#00D4FF]/25 ring-2 ring-white/20">
                <MusicIcon className="w-6 h-6 text-white" filled />
              </div>
            )}
            <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#0A1A30] ${statusColor}`} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-1.5 text-[15px] font-semibold tracking-wide">
              抖音客服
              <span className="text-[10px] font-normal text-white/50 border border-white/15 bg-white/5 rounded px-1.5 py-0.5">官方</span>
            </h1>
            <p className="flex items-center gap-1 truncate text-[11px] text-white/60">
              <span className={`inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full ${statusColor}`} />
              <span className="truncate">{statusText}</span>
            </p>
          </div>
          <span className="whitespace-nowrap rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10.5px] text-white/55">
            {offlineNow ? '离线留言' : `在线 ${settings.work_start}-${settings.work_end}`}
          </span>
        </div>
      </header>

      {/* 断线提示 */}
      {!connected && !pollingMode && !loading && (connecting || loadFailed || messages.length > 0) && (
        <div className="bg-amber-50 border-b border-amber-100 text-[12px] text-amber-700 px-4 py-2 text-center">
          {loadFailed
            ? '连接服务器失败，正在自动重试…'
            : connecting
              ? '网络不稳定，正在重连…消息可能延迟'
              : '连接已断开，正在重连…'}
          <button
            onClick={() => window.location.reload()}
            className="ml-2 underline underline-offset-2 hover:text-amber-900"
          >
            立即刷新
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-black/80 px-4 py-2 text-[12px] text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Chat body */}
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
        <div ref={scrollBoxRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          {hasMoreHistory && (
            <div className="flex justify-center">
              <button
                onClick={() => void loadEarlier()}
                disabled={loadingMore}
                className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-[11.5px] text-gray-500 hover:border-[#1890FF] hover:text-[#1890FF] disabled:opacity-50"
              >
                {loadingMore ? '加载中…' : '加载更早的消息'}
              </button>
            </div>
          )}

          {/* 系统欢迎语 */}
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-gray-200">
              {/* 系统/欢迎消息统一使用抖音图标头像 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/favicon.png" alt="抖音客服" className="h-full w-full object-cover" />
            </div>
            <div className="max-w-[82%] rounded-2xl rounded-tl-md border border-gray-100 bg-white px-4 py-3 text-[13.5px] leading-6 text-gray-600 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <div className="whitespace-pre-wrap">
                {settings.auto_greeting ||
                  '您好，欢迎来到惠抢券在线客服～\n请描述您遇到的问题，如：抢券失败、回兑进度、提现到账、账户绑定等，我们会尽快为您解答。'}
              </div>
            </div>
          </div>

          {/* FAQ 快捷入口 */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {faqList.map((faq) => (
              <button
                key={faq.q}
                onClick={() => {
                  setInput(faq.q);
                  void sendChatMessage(faq.q);
                }}
                className="flex items-center gap-2 rounded-xl border border-gray-100 bg-white px-3 py-2.5 text-left text-[12.5px] font-medium text-gray-700 shadow-[0_1px_6px_rgba(15,23,42,0.04)] transition-all hover:border-[#1890FF]/30 hover:bg-blue-50/60 active:scale-[0.98]"
              >
                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[13px]">{faq.icon}</span>
                <span className="min-w-0 truncate">{faq.q}</span>
              </button>
            ))}
          </div>

          {/* 离线留言入口 */}
          {offlineNow && !leaveOpen && (
            <div className="flex justify-center">
              <button
                onClick={() => setLeaveOpen(true)}
                className="rounded-full border border-dashed border-gray-300 bg-white px-4 py-1.5 text-[12px] text-gray-500 hover:border-[#1890FF] hover:text-[#1890FF]"
              >
                客服当前不在线，点此留言
              </button>
            </div>
          )}

          {leaveOpen && (
            <div className="mx-auto w-full max-w-sm rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              <p className="text-[13px] font-medium text-gray-700">离线留言</p>
              <p className="mt-1 text-[11px] text-gray-400">客服上线后会通过您留下的联系方式回复</p>
              <input
                value={leaveContact}
                onChange={(e) => setLeaveContact(e.target.value)}
                placeholder="手机号 / 微信号 / 邮箱"
                className="mt-3 w-full rounded-lg border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#1890FF]"
              />
              <textarea
                value={leaveContent}
                onChange={(e) => setLeaveContent(e.target.value)}
                rows={3}
                placeholder="请描述您的问题"
                className="mt-2 w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#1890FF]"
              />
              <div className="mt-3 flex gap-2">
                <button
                  onClick={submitLeaveMessage}
                  className="flex-1 rounded-lg bg-[#1890FF] py-2 text-[13px] font-medium text-white hover:bg-[#0f7ae5]"
                >
                  提交留言
                </button>
                <button
                  onClick={() => setLeaveOpen(false)}
                  className="rounded-lg border border-gray-200 px-4 py-2 text-[13px] text-gray-500 hover:bg-gray-50"
                >
                  取消
                </button>
              </div>
            </div>
          )}

          {/* 会话已结束 + 满意度评价 */}
          {isClosed && (
            <div className="flex flex-col items-center gap-2 py-2">
              <div className="text-[12px] text-gray-400 bg-gray-100 rounded-full px-4 py-1.5">
                本次会话已结束，感谢您的咨询
              </div>
              {ratingOpen && !ratingSubmitted ? (
                <div className="w-full max-w-sm rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <p className="text-[13px] font-medium text-gray-700">本次服务您满意吗？</p>
                  <div className="mt-2 flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        onClick={() => setRatingScore(star)}
                        className={`text-2xl transition-transform active:scale-90 ${ratingScore >= star ? 'text-amber-400' : 'text-gray-200'}`}
                        aria-label={`${star} 星`}
                      >
                        ★
                      </button>
                    ))}
                    <span className="ml-1 text-[12px] text-gray-400">{ratingScore ? `${ratingScore} 星` : '请选择'}</span>
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-[12px] text-gray-500">
                    <input
                      type="checkbox"
                      checked={ratingResolved}
                      onChange={(e) => setRatingResolved(e.target.checked)}
                      className="h-4 w-4 accent-[#1890FF]"
                    />
                    问题已解决
                  </label>
                  <textarea
                    value={ratingComment}
                    onChange={(e) => setRatingComment(e.target.value)}
                    rows={2}
                    placeholder="补充建议（选填）"
                    className="mt-2 w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-[12px] outline-none focus:border-[#1890FF]"
                  />
                  <button
                    onClick={submitRating}
                    disabled={!ratingScore}
                    className={`mt-2 w-full rounded-lg py-2 text-[13px] font-medium text-white ${ratingScore ? 'bg-[#1890FF] hover:bg-[#0f7ae5]' : 'bg-gray-200'}`}
                  >
                    提交评价
                  </button>
                  <button
                    onClick={() => setRatingOpen(false)}
                    className="mt-1 w-full text-center text-[11px] text-gray-400 hover:text-gray-500"
                  >
                    暂不评价
                  </button>
                </div>
              ) : ratingSubmitted ? (
                <div className="text-[12px] text-green-600 bg-green-50 rounded-full px-4 py-1.5">已收到您的评价，感谢反馈</div>
              ) : null}
              <button
                onClick={() => {
                  if (connRef.current && connRef.current.readyState === WebSocket.OPEN) {
                    connRef.current.send({ type: 'chat:send', payload: { content: '您好，我回来了' } });
                  } else {
                    void sendChatMessage('您好，我回来了');
                  }
                }}
                className="text-[12px] text-[#1890FF] bg-blue-50 rounded-full px-4 py-1.5 hover:bg-blue-100 transition-colors"
              >
                重新发起会话
              </button>
            </div>
          )}

          {loadFailed && (
            <div className="flex justify-center">
              <button
                onClick={async () => {
                  try {
                    const res = await fetch('/api/user/support');
                    if (res.ok) {
                      const data = await res.json();
                      setConversation(data.conversation || null);
                      setMessages((data.messages || []) as ChatMessage[]);
                      updateLastCreated((data.messages || []) as ChatMessage[]);
                      if (data.settings) setSettings(data.settings as SupportSettings);
                      setLoadFailed(false);
                      scrollToBottom();
                    }
                  } catch {
                    // ignore
                  }
                }}
                className="text-[12px] text-gray-400 bg-white border border-gray-100 rounded-full px-3 py-1.5 hover:text-[#1890FF] transition-colors"
              >
                加载失败，点击重试
              </button>
            </div>
          )}

          {messages.map((msg) => {
            const isMine = msg.sender === 'user';
            const isImage = msg.msg_type === 'image';
            return (
              <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                {!isMine && (
                  <div className="flex-shrink-0 mr-2 mt-1">
                    {settings.avatar ? (
                      <img
                        src={settings.avatar}
                        alt="客服"
                        className="h-8 w-8 rounded-full object-cover ring-1 ring-[#00D4FF]/30"
                      />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#00D4FF] to-[#7B61FF]">
                        <MusicIcon className="w-3.5 h-3.5 text-white" filled />
                      </div>
                    )}
                  </div>
                )}
                <div className={`max-w-[82%] flex ${isMine ? 'flex-row-reverse' : 'flex-row'} items-end gap-1.5`}>
                  {isImage ? (
                    <div
                      className={`overflow-hidden rounded-xl shadow-sm border ${
                        isMine ? 'rounded-br-sm' : 'rounded-bl-sm'
                      } ${isMine ? 'border-[#1890FF]/30' : 'border-gray-100'}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={msg.image_url || msg.content}
                        alt="图片消息"
                        className="max-w-[240px] max-h-64 object-cover block"
                        loading="lazy"
                      />
                      <div className={`px-2 py-1 text-[10px] ${isMine ? 'bg-gradient-to-br from-[#1890FF] to-[#00B4FF] text-white/60' : 'bg-white text-gray-300'}`}>
                        {formatTime(msg.created_at)}
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`px-4 py-2.5 text-[14px] leading-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] ${
                        isMine
                          ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-[#1890FF] to-[#00B4FF] text-white'
                          : 'rounded-2xl rounded-bl-md border border-gray-100 bg-white text-gray-700'
                      }`}
                    >
                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                      <div className={`mt-1.5 text-[10.5px] ${isMine ? 'text-white/55' : 'text-gray-300'}`}>
                        {formatTime(msg.created_at)}
                      </div>
                    </div>
                  )}
                  {isMine && (
                    <span className={`text-[10px] mb-0.5 whitespace-nowrap ${msg.is_read ? 'text-[#1890FF]' : 'text-gray-300'}`}>
                      {msg.is_read ? '已读' : '已送达'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* 待发送消息（乐观 UI） */}
          {pending.map((item) => (
            <div key={item.id} className="flex justify-end">
              <div className="max-w-[78%] flex flex-row-reverse items-end gap-1.5">
                {item.msgType === 'image' ? (
                  <div className="overflow-hidden rounded-xl rounded-br-sm border border-[#1890FF]/30 shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.imageUrl || ''} alt="图片发送中" className="max-w-[240px] max-h-64 object-cover block opacity-80" />
                  </div>
                ) : (
                  <div className="rounded-2xl rounded-br-md bg-gradient-to-br from-[#1890FF] to-[#00B4FF] px-4 py-2.5 text-[14px] leading-6 text-white shadow-[0_2px_10px_rgba(15,23,42,0.05)]">
                    <div className="whitespace-pre-wrap break-words">{item.content}</div>
                  </div>
                )}
                <span className="mb-0.5 text-[10px] whitespace-nowrap">
                  {item.status === 'sending' ? (
                    <span className="text-gray-400">发送中…</span>
                  ) : (
                    <button onClick={() => void retryPending(item)} className="text-[var(--price)] underline underline-offset-2">
                      发送失败 · 重发
                    </button>
                  )}
                </span>
              </div>
            </div>
          ))}
          {sendingImage && (
            <div className="flex justify-end">
              <div className="px-3 py-2 text-[11px] text-gray-400 bg-white border border-gray-100 rounded-xl rounded-br-sm shadow-sm">
                图片上传中...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div className="flex-shrink-0 border-t border-gray-100 bg-white px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2.5 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFile}
            />
            <div className="flex min-w-0 flex-1 items-end rounded-2xl border border-gray-200 bg-gray-50 px-1.5 py-1 transition-all focus-within:border-[#1890FF]/50 focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(24,144,255,0.08)]">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={sendingImage}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-white hover:text-[#1890FF] disabled:opacity-50"
                aria-label="发送图片"
                title="发送图片"
              >
                <PictureIcon className="h-5 w-5" />
              </button>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                rows={1}
                placeholder="请输入您的问题…"
                className="max-h-28 min-h-[38px] flex-1 resize-none bg-transparent px-1 py-1.5 text-[15px] leading-6 text-gray-800 outline-none placeholder:text-gray-400 sm:text-[14px]"
              />
            </div>
            <button
              onClick={() => void handleSend()}
              disabled={!input.trim() || sending}
              className={`flex h-10 flex-shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13.5px] font-medium transition-all active:scale-95 ${
                input.trim()
                  ? 'bg-gradient-to-r from-[#1890FF] to-[#00B4FF] text-white shadow-[0_4px_14px_rgba(24,144,255,0.3)]'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              <SendIcon className="h-4 w-4" />
              <span className="hidden sm:inline">发送</span>
            </button>
          </div>
          <p className="mx-auto mt-1.5 max-w-3xl px-1 text-[10.5px] text-gray-400">
            常见问题会自动回复；如未解决请继续描述，客服会尽快接入。
          </p>
        </div>
      </div>
    </div>
  );
}
