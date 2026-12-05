'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { createWsConnection, type WsConnection } from '@/lib/ws-client';
import { chatImageSrc } from '@/lib/chat-image';
import {
  HeadphoneIcon,
  SearchIcon,
  PictureIcon,
  PowerIcon,
  EarthIcon,
  SendIcon,
  TagIcon,
  TrashIcon,
  PlusIcon,
  EditIcon,
  MusicIcon,
  CheckIcon,
  XIcon,
  ClockIcon,
  MoreIcon,
  ChatIcon,
  BellIcon,
  ChartIcon,
  GearIcon,
} from '@/components/icons';
import {
  playNewMessageSound,
  getSoundPrefs,
  saveSoundPrefs,
  flashTitle,
} from '@/lib/sound';
import type { AutoReplyRule, ChatConversation, ChatMessage, SupportSettings } from '@/lib/support';
import { DEFAULT_AUTO_REPLIES } from '@/lib/support';
import { subscribeChatSignal } from '@/lib/realtime-client';

interface ConversationItem extends ChatConversation {
  users?: { username: string; real_name: string } | null;
}

interface UserInfo {
  id: string;
  username: string;
  real_name: string;
  phone?: string | null;
  created_at?: string;
  verify_status?: string;
  login_frozen?: boolean;
  funds_frozen?: boolean;
}

interface DeviceInfo {
  device: string;
  os: string;
  browser: string;
}

interface CustomerInfo {
  balance: number;
  credit_score: number | null;
  bankBound: boolean;
  bankName: string;
  bankCardLast4: string;
  paymentPasswordSet: boolean;
  couponCount: number;
  pendingWithdrawals: number;
  pendingRedemptions: number;
}

interface QuickReply {
  id: string;
  content: string;
  category: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

const DEFAULT_SETTINGS: SupportSettings = {
  online: 'online',
  work_start: '09:00',
  work_end: '23:00',
  auto_greeting: '',
  avatar: '',
  auto_replies: DEFAULT_AUTO_REPLIES,
};

const STATUS_META: Record<string, { text: string; dot: string; label: string }> = {
  online: { text: '在线（可接待）', dot: 'bg-green-400', label: '在线' },
  busy: { text: '忙碌', dot: 'bg-amber-400', label: '忙碌' },
  offline: { text: '离线', dot: 'bg-gray-400', label: '离线' },
};

const VERIFY_LABEL: Record<string, string> = {
  verified: '已实名',
  unverified: '未实名',
  pending: '审核中',
  rejected: '认证驳回',
};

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

export default function KefuWorkbenchPage() {
  // ── 会话列表 ──
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'closed' | 'pending'>('all');
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const [keyword, setKeyword] = useState('');
  const [unreadTotal, setUnreadTotal] = useState(0);

  // ── 当前会话 ──
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeUser, setActiveUser] = useState<UserInfo | null>(null);
  const [customer, setCustomer] = useState<CustomerInfo | null>(null);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);

  // ── 输入 ──
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendingImage, setSendingImage] = useState(false);

  // ── 连接与设置 ──
  const [connected, setConnected] = useState(false);
  const [settings, setSettings] = useState<SupportSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [strongAlert, setStrongAlert] = useState(true);
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('23:00');
  const [greeting, setGreeting] = useState('');
  const [autoReplies, setAutoReplies] = useState<AutoReplyRule[]>(DEFAULT_AUTO_REPLIES);

  // ── 话术库 ──
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [newReplyContent, setNewReplyContent] = useState('');
  const [newReplyTitle, setNewReplyTitle] = useState('');
  const [quickReplyKeyword, setQuickReplyKeyword] = useState('');
  const [collapsedReplyCats, setCollapsedReplyCats] = useState<Record<string, boolean>>({});

  // ── 左侧图标栏功能面板切换 ──
  const [leftPanel, setLeftPanel] = useState<'conversations' | 'quickreplies' | 'visitors' | 'history' | 'notifications'>('conversations');

  // ── 消息记录 / 系统通知 / 数据统计 ──
  const [historyKeyword, setHistoryKeyword] = useState('');
  const [historyResults, setHistoryResults] = useState<{ id: string; conversationId: string; sender: string; content: string; createdAt: string; userName: string }[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySender, setHistorySender] = useState<'all' | 'user' | 'admin'>('all');
  const [historyRange, setHistoryRange] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [historyCustomers, setHistoryCustomers] = useState<ConversationItem[]>([]);
  const [historyCustomerStatus, setHistoryCustomerStatus] = useState<'all' | 'open' | 'closed'>('all');
  const [historyCustomersLoading, setHistoryCustomersLoading] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string; type: string; title: string; content: string; is_read: boolean; created_at: string }[]>([]);
  const [notifUnread, setNotifUnread] = useState(0);
  const [showStats, setShowStats] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const settingsInitRef = useRef(false);
  const firstConversationsRef = useRef(true);
  const didInitRef = useRef(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  // refs
  const connRef = useRef<WsConnection | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;
  const conversationsRef = useRef<ConversationItem[]>([]);
  conversationsRef.current = conversations;
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const settingsRef = useRef<SupportSettings>(settings);
  settingsRef.current = settings;
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  // 拉取会话列表（轮询高频调用，不覆盖正在编辑的表单值）
  const fetchConversations = useCallback(async () => {
    const requestedFilter = filter;
    try {
      const statusParam = filter === 'pending' ? 'open' : filter;
      const res = await fetch(`/api/admin/support?status=${statusParam}`);
      if (res.status === 401) {
        window.location.href = '/admin';
        return;
      }
      if (res.ok) {
        const data = await res.json();
        // 快速点切换筛选时，丢弃过期的旧响应，避免“已结束会话”串到待回复
        if (requestedFilter !== filterRef.current) return;
        const raw = (data.conversations || []) as ConversationItem[];
        // 待回复只算「进行中 + 有未读」，已结束会话无论是否有未读都不算
        const openUnread = raw.filter(c => c.status === 'open' && (c.unread_admin || 0) > 0);
        const list = filter === 'pending' ? openUnread : raw;
        setConversations(list);
        setUnreadTotal(openUnread.length);
        if (data.settings) {
          setSettings(data.settings as SupportSettings);
          if (!settingsInitRef.current) {
            settingsInitRef.current = true;
            const s = data.settings as SupportSettings;
            setWorkStart(s.work_start || '09:00');
            setWorkEnd(s.work_end || '23:00');
            setGreeting(s.auto_greeting || '');
          }
        }
      }
    } catch {
      // ignore
    } finally {
      if (firstConversationsRef.current) {
        firstConversationsRef.current = false;
        setInitialLoading(false);
      }
    }
  }, [filter]);

  // 拉取指定会话
  const loadMessages = useCallback(
    async (conversationId: string, incremental = false) => {
      try {
        const after = incremental
          ? messagesRef.current.reduce((acc, m) => (m.created_at > acc ? m.created_at : acc), '')
          : '';
        const res = await fetch(
          `/api/admin/support?conversationId=${conversationId}${after ? `&after=${encodeURIComponent(after)}` : ''}`,
        );
        if (res.ok) {
          const data = await res.json();
          const incoming = (data.messages || []) as ChatMessage[];
          if (incremental) {
            if (incoming.length) {
              setMessages(prev => {
                const ids = new Set(prev.map(m => m.id));
                return [...prev, ...incoming.filter(m => !ids.has(m.id))];
              });
              scrollToBottom();
            }
          } else {
            setMessages(incoming);
            scrollToBottom();
          }
          setActiveUser(data.user || null);
          setCustomer(data.customer || null);
          setDevice(data.device || null);
          setActiveConv(data.conversation || null);
        }
      } catch {
        // ignore
      }
    },
    [scrollToBottom],
  );

  const selectConversation = useCallback(
    (id: string) => {
      setActiveId(id);
      loadMessages(id);
      fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: id }),
      })
        .then(() => {
          setConversations(prev => prev.map(c => (c.id === id ? { ...c, unread_admin: 0 } : c)));
        })
        .catch(() => {});
    },
    [loadMessages],
  );

  // 打开设置弹窗时同步自动回复规则（避免覆盖正在编辑的内容）
  useEffect(() => {
    if (showSettings) {
      setAutoReplies(settings.auto_replies?.length ? settings.auto_replies : DEFAULT_AUTO_REPLIES);
    }
  }, [showSettings, settings.auto_replies]);

  const fetchHistoryCustomers = useCallback(async (status: 'all' | 'open' | 'closed' = 'all') => {
    setHistoryCustomersLoading(true);
    try {
      const res = await fetch(`/api/admin/support?status=${status}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryCustomers(data.conversations || []);
      }
    } catch {
      // ignore
    } finally {
      setHistoryCustomersLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(
    async (
      keyword: string,
      sender: 'all' | 'user' | 'admin' = 'all',
      range: 'all' | 'today' | '7d' | '30d' = 'all',
    ) => {
      setHistoryLoading(true);
      try {
        const res = await fetch(
          `/api/admin/support/history?keyword=${encodeURIComponent(keyword)}&sender=${sender}&range=${range}&limit=50`,
        );
        if (res.ok) {
          const data = await res.json();
          setHistoryResults(data.messages || []);
        }
      } catch {
        // ignore
      } finally {
        setHistoryLoading(false);
      }
    },
    [],
  );

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/notifications?limit=50');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setNotifUnread(data.unreadCount || 0);
      }
    } catch {
      // ignore
    }
  }, []);

  const markNotificationsRead = async () => {
    try {
      await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setNotifUnread(0);
    } catch {
      // ignore
    }
  };

  // 更新客服状态
  const updateOnline = async (online: 'online' | 'busy' | 'offline') => {
    setSettings(prev => ({ ...prev, online }));
    try {
      await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'settings', online }),
      });
    } catch {
      // ignore
    }
  };

  // 保存工作时间/欢迎语
  const saveSettings = async () => {
    try {
      const res = await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'settings',
          work_start: workStart,
          work_end: workEnd,
          auto_greeting: greeting,
          auto_replies: autoReplies,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings as SupportSettings);
        setShowSettings(false);
      }
    } catch {
      // ignore
    }
  };

  // 更换客服头像（压缩为小尺寸 dataURL 存入设置）
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await compressImage(file, 160, 0.85);
      // 压缩后仍可能较大，限制 200KB 以内
      if (dataUrl.length > 200 * 1024) return;
      setSettings(prev => ({ ...prev, avatar: dataUrl }));
      await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'settings', avatar: dataUrl }),
      });
    } catch {
      // ignore
    }
  };

  // 移除客服头像
  const clearAvatar = async () => {
    setSettings(prev => ({ ...prev, avatar: '' }));
    try {
      await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'settings', avatar: '' }),
      });
    } catch {
      // ignore
    }
  };

  // 关闭/重开会话
  const closeActiveConversation = async () => {
    if (!activeId) return;
    if (!window.confirm('确定结束当前会话吗？用户端将收到会话已结束提示。')) return;
    try {
      const res = await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close', conversationId: activeId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.conversation) {
          setConversations(prev => prev.map(c => (c.id === activeId ? data.conversation : c)));
          setActiveConv(data.conversation);
        }
      }
    } catch {
      // ignore
    }
  };

  const reopenActiveConversation = async () => {
    if (!activeId) return;
    try {
      const res = await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reopen', conversationId: activeId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.conversation) {
          setConversations(prev => prev.map(c => (c.id === activeId ? data.conversation : c)));
          setActiveConv(data.conversation);
        }
      }
    } catch {
      // ignore
    }
  };

  // 设置标签
  const setTags = async (tags: string[]) => {
    if (!activeId) return;
    try {
      const res = await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tags', conversationId: activeId, tags }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.conversation) {
          setActiveConv(data.conversation);
          setConversations(prev => prev.map(c => (c.id === activeId ? data.conversation : c)));
        }
      }
    } catch {
      // ignore
    }
  };

  // 设置备注
  const setRemark = async (remark: string) => {
    if (!activeId) return;
    try {
      const res = await fetch('/api/admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remark', conversationId: activeId, remark }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.conversation) {
          setActiveConv(data.conversation);
          setConversations(prev => prev.map(c => (c.id === activeId ? data.conversation : c)));
        }
      }
    } catch {
      // ignore
    }
  };

  // 获取话术库
  const fetchQuickReplies = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/quick-replies');
      if (res.ok) {
        const data = await res.json();
        setQuickReplies(data.replies || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const addQuickReply = async () => {
    const content = newReplyContent.trim();
    if (!content) return;
    try {
      const res = await fetch('/api/admin/quick-replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, category: '自定义', title: newReplyTitle.trim() }),
      });
      if (res.ok) {
        setNewReplyContent('');
        setNewReplyTitle('');
        fetchQuickReplies();
      }
    } catch {
      // ignore
    }
  };

  const removeQuickReply = async (id: string) => {
    try {
      await fetch(`/api/admin/quick-replies?id=${id}`, { method: 'DELETE' });
      fetchQuickReplies();
    } catch {
      // ignore
    }
  };

  // WebSocket（低延迟：10s 心跳 / 1s 重连）
  useEffect(() => {
    const conn = createWsConnection({
      path: '/ws/chat',
      onOpen: () => setConnected(true),
      onClose: () => setConnected(false),
      onError: () => setConnected(false),
      onMessage: (msg) => {
        if (msg.type === 'chat:ready') {
          const p = (msg.payload || {}) as { settings?: SupportSettings };
          if (p.settings) {
            setSettings(p.settings as SupportSettings);
            setWorkStart((p.settings as SupportSettings).work_start || '09:00');
            setWorkEnd((p.settings as SupportSettings).work_end || '23:00');
            setGreeting((p.settings as SupportSettings).auto_greeting || '');
          }
          return;
        }
        if (msg.type === 'chat:new' || msg.type === 'chat:reopen') {
          const p = (msg.payload || {}) as { conversation: ConversationItem };
          if (p.conversation) {
            setConversations(prev => {
              const exists = prev.some(c => c.id === p.conversation.id);
              if (exists) return prev.map(c => (c.id === p.conversation.id ? p.conversation : c));
              return [p.conversation, ...prev];
            });
            // 新会话到达即响铃
            if (soundOnRef.current) {
              playNewMessageSound();
              flashTitle();
            }
          }
          return;
        }
        if (msg.type === 'chat:message') {
          const p = (msg.payload || {}) as { conversation: ConversationItem; message: ChatMessage; clientMsgId?: string };
          if (p.conversation) {
            setConversations(prev => {
              const exists = prev.some(c => c.id === p.conversation.id);
              if (exists) return prev.map(c => (c.id === p.conversation.id ? p.conversation : c));
              return [p.conversation, ...prev];
            });
          }
          // 用户发来消息：当前未在看该会话 → 响铃 + 闪烁（客服端提示音）
          if (p.message?.sender === 'user') {
            const isActive = activeRef.current === p.conversation.id;
            if (!isActive && soundOnRef.current) {
              playNewMessageSound();
              flashTitle();
            }
            if (
              !isActive &&
              document.hidden &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              try {
                const u = p.conversation.users;
                const who = u?.real_name || u?.username || '客户';
                new Notification('新客户消息', {
                  body: `${who}：${p.message.content.slice(0, 60)}`,
                  tag: 'kefu-message',
                });
              } catch {
                // ignore
              }
            }
          }
          if (activeRef.current === p.conversation.id) {
            setMessages(prev => {
              const withoutLocal = p.clientMsgId ? prev.filter(m => m.id !== `local-${p.clientMsgId}`) : prev;
              return withoutLocal.some(m => m.id === p.message?.id) ? withoutLocal : [...withoutLocal, p.message];
            });
            setActiveConv(p.conversation || null);
            scrollToBottom();
          }
          return;
        }
        if (msg.type === 'chat:closed') {
          const p = (msg.payload || {}) as { conversation: ConversationItem };
          if (p.conversation) {
            setConversations(prev => prev.map(c => (c.id === p.conversation.id ? p.conversation : c)));
            if (activeRef.current === p.conversation.id) setActiveConv(p.conversation);
          }
          return;
        }
        if (msg.type === 'chat:settings:update') {
          const p = (msg.payload || {}) as { settings?: SupportSettings };
          if (p.settings) {
            setSettings(p.settings as SupportSettings);
            setWorkStart((p.settings as SupportSettings).work_start || '09:00');
            setWorkEnd((p.settings as SupportSettings).work_end || '23:00');
            setGreeting((p.settings as SupportSettings).auto_greeting || '');
          }
          return;
        }
        if (msg.type === 'chat:read') {
          const p = (msg.payload || {}) as { conversationId?: string; role?: string };
          if (p.conversationId && p.role === 'user') {
            setConversations(prev =>
              prev.map(c => (c.id === p.conversationId ? { ...c, unread_user: 0 } : c)),
            );
          }
          return;
        }
        if (msg.type === 'chat:tags' || msg.type === 'chat:remark') {
          const p = (msg.payload || {}) as { conversation: ConversationItem };
          if (p.conversation && activeRef.current === p.conversation.id) {
            setActiveConv(p.conversation);
            setConversations(prev =>
              prev.map(c => (c.id === p.conversation.id ? p.conversation : c)),
            );
          }
        }
      },
    });
    connRef.current = conn;
    return () => {
      conn.close();
      connRef.current = null;
    };
  }, [scrollToBottom]);

  // 初始化：会话与通知并行加载；话术库等打开面板时再加载，减少首屏请求
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    fetchConversations();
    fetchNotifications();
    const prefs = getSoundPrefs();
    setSoundOn(prefs.enabled);
    soundOnRef.current = prefs.enabled;
  }, [fetchConversations, fetchNotifications]);

  // 打开话术面板时才拉取话术库（150 条，避免首屏加载过重）
  useEffect(() => {
    if (leftPanel === 'quickreplies' && quickReplies.length === 0) {
      void fetchQuickReplies();
    }
  }, [leftPanel, quickReplies.length, fetchQuickReplies]);

  // 提示音开关
  const toggleSound = () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    setSoundOn(prev => {
      const next = !prev;
      soundOnRef.current = next;
      saveSoundPrefs({ enabled: next, volume: getSoundPrefs().volume });
      return next;
    });
  };

  // 强提醒：持久化开关
  useEffect(() => {
    try {
      const saved = localStorage.getItem('kefu_strong_alert');
      if (saved === '0') setStrongAlert(false);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('kefu_strong_alert', strongAlert ? '1' : '0');
    } catch {
      // ignore
    }
  }, [strongAlert]);

  const toggleStrongAlert = () => {
    const next = !strongAlert;
    setStrongAlert(next);
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  };

  // 有未处理会话且页面在后台时，每 20 秒重复提醒，直到处理完
  useEffect(() => {
    if (!strongAlert || unreadTotal <= 0) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) return;
      playNewMessageSound();
      flashTitle(`【${unreadTotal} 个客户会话待处理】`);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('客服消息待处理', {
            body: `还有 ${unreadTotal} 个客户会话未处理，请尽快回复`,
            tag: 'kefu-strong-reminder',
          });
        } catch {
          // ignore
        }
      }
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [strongAlert, unreadTotal]);

  // Supabase Realtime 信号：收到新消息/已读/关闭立即刷新，不可用时退回轮询
  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    void subscribeChatSignal(
      'admin',
      () => {
        void fetchConversations();
        const id = activeRef.current;
        if (id) void loadMessages(id, true);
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
  }, [fetchConversations, loadMessages]);

  // 轮询兜底：自适应间隔（Realtime 可用时降频；有当前会话 2.5s / 空闲 6s / 页面隐藏 20s）
  useEffect(() => {
    if (connected) return;
    let timer: number | null = null;
    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      const hidden = typeof document !== 'undefined' && document.hidden;
      const delay = realtimeConnected
        ? hidden
          ? 30_000
          : activeRef.current
            ? 10_000
            : 20_000
        : hidden
          ? 20_000
          : activeRef.current
            ? 2_500
            : 6_000;
      timer = window.setTimeout(async () => {
        await fetchConversations();
        const id = activeRef.current;
        if (id) await loadMessages(id, true);
        schedule();
      }, delay);
    };
    const onVisibility = () => {
      if (!document.hidden) {
        void fetchConversations();
        const id = activeRef.current;
        if (id) void loadMessages(id, true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    schedule();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [connected, realtimeConnected, fetchConversations, loadMessages]);

  // 发送（文本先本地乐观显示，WS 回执后用 clientMsgId 去重）
  const sendContent = useCallback(
    async (
      content: string,
      msgType: 'text' | 'image' = 'text',
      imageUrl?: string,
      options?: { clientMsgId?: string; skipOptimistic?: boolean },
    ) => {
      if (!content || !activeId) return;
      const clientMsgId = options?.clientMsgId || `c${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
      const localId = `local-${clientMsgId}`;
      if (msgType === 'text' && !options?.skipOptimistic) {
        const optimistic: ChatMessage = {
          id: localId,
          conversation_id: activeId,
          sender: 'admin',
          content,
          is_read: false,
          created_at: new Date().toISOString(),
          msg_type: 'text',
          image_url: null,
        };
        setMessages(prev => [...prev, optimistic]);
        scrollToBottom();
      }
      if (connRef.current && connRef.current.readyState === WebSocket.OPEN) {
        connRef.current.send({
          type: 'chat:send',
          payload: { conversationId: activeId, content, msgType, imageUrl, clientMsgId },
        });
        return;
      }
      try {
        const res = await fetch('/api/admin/support', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversationId: activeId, content, msgType, imageUrl }),
        });
        if (res.ok) {
          const data = await res.json();
          setMessages(prev => {
            const withoutLocal = prev.filter(m => m.id !== localId);
            return withoutLocal.some(m => m.id === data.message?.id) ? withoutLocal : [...withoutLocal, data.message];
          });
          setConversations(prev => prev.map(c => (c.id === activeId ? data.conversation || c : c)));
          scrollToBottom();
        }
      } catch {
        // ignore
      }
    },
    [activeId, scrollToBottom],
  );

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);
    await sendContent(text);
    setSending(false);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeId) return;
    if (!file.type.startsWith('image/')) return;
    setSendingImage(true);
    try {
      const dataUrl = await compressImage(file);
      let imageKey = dataUrl;
      let previewUrl = dataUrl;
      try {
        const blob = await (await fetch(dataUrl)).blob();
        const fd = new FormData();
        fd.append('file', new File([blob], `chat-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        fd.append('purpose', 'chat');
        const up = await fetch('/api/admin/upload', { method: 'POST', body: fd });
        if (up.ok) {
          const json = await up.json();
          if (json?.key) {
            imageKey = json.key as string;
            previewUrl = (json.url as string) || dataUrl;
          }
        }
      } catch {
        // 上传失败退回 dataURL
      }
      const clientMsgId = `c${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: ChatMessage = {
        id: `local-${clientMsgId}`,
        conversation_id: activeId,
        sender: 'admin',
        content: '[图片]',
        is_read: false,
        created_at: new Date().toISOString(),
        msg_type: 'image',
        image_url: chatImageSrc(imageKey) || previewUrl,
      };
      setMessages(prev => [...prev, optimistic]);
      scrollToBottom();
      await sendContent('[图片]', 'image', imageKey, { clientMsgId, skipOptimistic: true });
    } catch {
      // ignore
    } finally {
      setSendingImage(false);
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (sameDay) return hm;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  };

  // 过滤会话
  const filtered = conversations.filter(c => {
    // 待回复兜底：只允许进行中且有未读的会话
    if (filter === 'pending' && (c.status !== 'open' || (c.unread_admin || 0) <= 0)) return false;
    if (keyword) {
      const kw = keyword.toLowerCase();
      const name = (c.users?.real_name || c.users?.username || '').toLowerCase();
      const ip = (c.visitor_ip || '').toLowerCase();
      const lastMsg = (c.last_message || '').toLowerCase();
      if (!name.includes(kw) && !ip.includes(kw) && !lastMsg.includes(kw)) return false;
    }
    return true;
  });

  const activeIsClosed = activeConv?.status === 'closed';
  const activeStatus = STATUS_META[settings.online] || STATUS_META.online;
  const parseQuickReply = (r: QuickReply): { category: string; title: string } => {
    const raw = r.category || '未分类';
    const idx = raw.indexOf('\u001F');
    if (idx >= 0) return { category: raw.slice(0, idx) || '未分类', title: raw.slice(idx + 1) };
    return { category: raw, title: '' };
  };
  const qrKeyword = quickReplyKeyword.trim().toLowerCase();
  const matchedQuickReplies = quickReplies.filter((r) => {
    if (!qrKeyword) return true;
    const { category, title } = parseQuickReply(r);
    return (title + ' ' + r.content + ' ' + category).toLowerCase().includes(qrKeyword);
  });
  const replyGroups = matchedQuickReplies.reduce<Record<string, QuickReply[]>>((acc, r) => {
    const { category } = parseQuickReply(r);
    (acc[category] = acc[category] || []).push(r);
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-[100dvh] bg-[#0F1724] overflow-hidden">
      {/* ═══ 手机端顶栏（简洁版） ═══ */}
      <header className="flex sm:hidden h-[52px] flex-shrink-0 items-center justify-between gap-2 px-2.5 bg-gradient-to-r from-[#060E1A] via-[#0A1A30] to-[#060E1A] border-b border-white/10">
        <div className="flex min-w-0 items-center gap-2">
          <a href="/admin" aria-label="返回管理后台" className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-white/10 hover:text-white">
            ←
          </a>
          <span className="relative flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-bl from-[#00D4FF] to-[#7B61FF]">
            <HeadphoneIcon className="h-3.5 w-3.5 text-white" filled />
            <span className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border-2 border-[#060E1A] ${activeStatus.dot}`} />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[12px] font-semibold text-white">惠抢券客服</p>
            <p className={`text-[9.5px] ${connected ? 'text-green-400' : 'text-amber-400'}`}>{connected ? '● 实时在线' : '○ 连接中'}</p>
          </div>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          <select
            value={settings.online}
            onChange={e => updateOnline(e.target.value as 'online' | 'busy' | 'offline')}
            className="max-w-[86px] rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-gray-200 outline-none"
          >
            <option value="online" className="text-gray-800">在线</option>
            <option value="busy" className="text-gray-800">忙碌</option>
            <option value="offline" className="text-gray-800">离线</option>
          </select>
          <button
            onClick={() => setShowMobileMenu(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
            aria-label="更多操作"
          >
            <MoreIcon className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ═══ 桌面端顶栏：客服状态 + 工作设置 + 提示音 ═══ */}
      <header className="hidden sm:flex h-14 flex-shrink-0 items-center justify-between px-4 bg-gradient-to-r from-[#060E1A] via-[#0A1A30] to-[#060E1A] border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            {/* 客服头像（可点击更换） */}
            <button
              onClick={() => avatarInputRef.current?.click()}
              className="relative group flex-shrink-0"
              title="更换客服头像"
            >
              {settings.avatar ? (
                <img
                  src={settings.avatar}
                  alt="客服头像"
                  className="w-8 h-8 rounded-lg object-cover ring-2 ring-white/20 shadow-lg shadow-[#7B61FF]/30"
                />
              ) : (
                <span className="w-8 h-8 rounded-lg bg-gradient-to-bl from-[#00D4FF] to-[#7B61FF] flex items-center justify-center shadow-lg shadow-[#7B61FF]/30">
                  <HeadphoneIcon className="w-4 h-4 text-white" filled />
                </span>
              )}
              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#060E1A] ${activeStatus.dot}`} />
              <span className="absolute inset-0 rounded-lg bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                <EditIcon className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <div className="leading-tight">
              <h1 className="text-[13px] font-bold text-white tracking-wide">惠抢券·客服工作台</h1>
              <p className={`text-[10px] ${connected ? 'text-green-400' : 'text-amber-400'}`}>
                {connected ? '● 实时通道已连接' : '○ 轮询模式（延迟兜底）'}
              </p>
            </div>
          </div>
          <a
            href="/admin"
            className="ml-2 text-[11px] text-gray-400 hover:text-white border border-white/10 rounded-md px-2.5 py-1 transition-colors"
          >
            返回管理后台
          </a>
        </div>

        <div className="flex items-center gap-2.5">
          {/* 客服状态切换 */}
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg pl-3 pr-1.5 py-1.5">
            <span className={`w-2 h-2 rounded-full ${activeStatus.dot} animate-pulse`} />
            <select
              value={settings.online}
              onChange={e => updateOnline(e.target.value as 'online' | 'busy' | 'offline')}
              className="text-xs font-medium text-gray-200 bg-transparent outline-none cursor-pointer"
            >
              <option value="online" className="text-gray-800">在线（可接待）</option>
              <option value="busy" className="text-gray-800">忙碌</option>
              <option value="offline" className="text-gray-800">离线</option>
            </select>
          </div>
          {/* 工作时间 */}
          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-1.5 text-xs text-gray-300 bg-white/5 border border-white/10 rounded-lg px-3 py-2 hover:bg-white/10 transition-colors"
            title="修改工作时间与欢迎语"
          >
            <ClockIcon className="w-3.5 h-3.5" />
            {settings.work_start}-{settings.work_end}
          </button>
          {/* 提示音开关 */}
          <button
            onClick={toggleSound}
            className={`flex items-center gap-1.5 text-xs rounded-lg px-3 py-2 border transition-colors ${
              soundOn
                ? 'text-[#00D4FF] border-[#00D4FF]/40 bg-[#00D4FF]/10 hover:bg-[#00D4FF]/20'
                : 'text-gray-500 border-white/10 bg-white/5 hover:bg-white/10'
            }`}
            title={soundOn ? '新消息提示音：开（点击关闭）' : '新消息提示音：关（点击开启）'}
          >
            <MusicIcon className="w-3.5 h-3.5" />
            {soundOn ? '提示音开' : '提示音关'}
          </button>
          <button
            onClick={toggleStrongAlert}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
              strongAlert
                ? 'border-[#FE2C55]/50 bg-[#FE2C55]/15 text-[#FF8FA8] hover:bg-[#FE2C55]/25'
                : 'border-white/10 bg-white/5 text-gray-500 hover:bg-white/10'
            }`}
            title={strongAlert ? '强提醒：开（新消息循环提醒直到处理）' : '强提醒：关'}
          >
            <BellIcon className="h-3.5 w-3.5" />
            {strongAlert ? '强提醒开' : '强提醒关'}
          </button>
          <button
            onClick={fetchConversations}
            className="text-xs text-gray-300 bg-white/5 border border-white/10 rounded-lg px-3 py-2 hover:bg-white/10 transition-colors"
          >
            刷新
          </button>
        </div>
      </header>

      {showMobileMenu && (
        <div className="fixed inset-0 z-[70] flex items-end bg-black/50 sm:hidden" onClick={() => setShowMobileMenu(false)}>
          <div className="w-full rounded-t-2xl bg-white p-4 pb-7" onClick={e => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[14px] font-semibold text-gray-800">更多操作</span>
              <button onClick={() => setShowMobileMenu(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="关闭">×</button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <button onClick={() => { setShowMobileMenu(false); setShowSettings(true); }} className="flex flex-col items-center gap-1.5 rounded-xl border border-gray-100 bg-gray-50 py-3 text-[11px] text-gray-600">
                <ClockIcon className="h-4 w-4 text-[#1890FF]" /> 工作时间
              </button>
              <button onClick={() => { setShowMobileMenu(false); toggleSound(); }} className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[11px] ${soundOn ? 'border-[#1890FF]/30 bg-[#1890FF]/5 text-[#1890FF]' : 'border-gray-100 bg-gray-50 text-gray-600'}`}>
                <MusicIcon className="h-4 w-4" /> 提示音{soundOn ? '开' : '关'}
              </button>
              <button onClick={() => { setShowMobileMenu(false); toggleStrongAlert(); }} className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[11px] ${strongAlert ? 'border-[#FE2C55]/30 bg-[#FE2C55]/5 text-[#FE2C55]' : 'border-gray-100 bg-gray-50 text-gray-600'}`}>
                <BellIcon className="h-4 w-4" /> 强提醒{strongAlert ? '开' : '关'}
              </button>
              <button onClick={() => { setShowMobileMenu(false); fetchConversations(); }} className="flex flex-col items-center gap-1.5 rounded-xl border border-gray-100 bg-gray-50 py-3 text-[11px] text-gray-600">
                <ChartIcon className="h-4 w-4 text-[#1890FF]" /> 刷新
              </button>
              <button onClick={() => { setShowMobileMenu(false); setLeftPanel('history'); if (!historyCustomers.length) void fetchHistoryCustomers(historyCustomerStatus); }} className="flex flex-col items-center gap-1.5 rounded-xl border border-gray-100 bg-gray-50 py-3 text-[11px] text-gray-600">
                <ChatIcon className="h-4 w-4 text-[#1890FF]" /> 消息记录
              </button>
              <a href="/admin" className="flex flex-col items-center gap-1.5 rounded-xl border border-gray-100 bg-gray-50 py-3 text-[11px] text-gray-600">
                <EarthIcon className="h-4 w-4 text-[#1890FF]" /> 管理后台
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 强提醒横幅：有未处理会话时常驻，点击直达 */}
      {strongAlert && unreadTotal > 0 && (
        <div className="flex flex-shrink-0 items-center justify-center gap-2 bg-[#FE2C55] px-3 py-1.5 text-[12px] font-medium text-white">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
          </span>
          <span>有 {unreadTotal} 个客户会话待处理</span>
          <button
            onClick={() => {
              const target = conversations.find(c => (c.unread_admin || 0) > 0);
              if (target) selectConversation(target.id);
            }}
            className="ml-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11.5px] hover:bg-white/30"
          >
            立即查看
          </button>
          <button
            onClick={() => setStrongAlert(false)}
            className="ml-1 text-white/70 hover:text-white"
            aria-label="关闭强提醒"
            title="关闭强提醒（可在右上角重新开启）"
          >
            ×
          </button>
        </div>
      )}

      {/* ═══ 设置弹窗 ═══ */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setShowSettings(false)}
        >
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 max-h-[88vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-bold text-gray-800 text-[15px]">客服工作设置</h3>
              <button onClick={() => setShowSettings(false)} className="text-gray-400 hover:text-gray-600">
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4">
              {/* 客服头像设置 */}
              <div>
                <label className="text-xs text-gray-500 block mb-2">客服头像（用户端同步展示）</label>
                <div className="flex items-center gap-3">
                  <div className="relative">
                    {settings.avatar ? (
                      <img
                        src={settings.avatar}
                        alt="客服头像"
                        className="w-16 h-16 rounded-2xl object-cover shadow-md shadow-[#7B61FF]/20 ring-2 ring-[#00D4FF]/30"
                      />
                    ) : (
                      <span className="w-16 h-16 rounded-2xl bg-gradient-to-bl from-[#00D4FF] to-[#7B61FF] flex items-center justify-center shadow-md shadow-[#7B61FF]/20">
                        <HeadphoneIcon className="w-7 h-7 text-white" filled />
                      </span>
                    )}
                    <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${activeStatus.dot}`} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      onClick={() => avatarInputRef.current?.click()}
                      className="text-[11.5px] text-[#1890FF] bg-[#E6F7FF] border border-[#1890FF]/20 rounded-lg px-3 py-1.5 hover:bg-[#B9E6FF] transition-colors"
                    >
                      上传新头像
                    </button>
                    {settings.avatar && (
                      <button
                        onClick={clearAvatar}
                        className="text-[11.5px] text-red-400 bg-red-50/60 border border-red-100 rounded-lg px-3 py-1.5 hover:bg-red-50 transition-colors"
                      >
                        恢复默认图标
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-gray-300 mt-1.5">支持 JPG/PNG，自动压缩为 160px 圆形头像</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1.5">开始时间</label>
                  <input
                    type="time"
                    value={workStart}
                    onChange={e => setWorkStart(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#1890FF]"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1.5">结束时间</label>
                  <input
                    type="time"
                    value={workEnd}
                    onChange={e => setWorkEnd(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#1890FF]"
                  />
                </div>
              </div>
              <div className="rounded-lg border border-gray-100 bg-gray-50/50 p-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-gray-500">常见问题自动回复</label>
                  <button
                    type="button"
                    onClick={() => setAutoReplies(prev => [...prev, { keyword: '', reply: '' }])}
                    className="text-[11px] text-[#1890FF] hover:underline"
                  >
                    + 添加一条
                  </button>
                </div>
                <div className="space-y-2">
                  {autoReplies.map((rule, idx) => (
                    <div key={idx} className="rounded-lg border border-gray-100 bg-white p-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          value={rule.keyword}
                          onChange={e => setAutoReplies(prev => prev.map((r, i) => (i === idx ? { ...r, keyword: e.target.value } : r)))}
                          placeholder="关键词，逗号分隔：抢券,失败"
                          className="flex-1 border border-gray-100 rounded-md px-2 py-1.5 text-[11.5px] outline-none focus:border-[#1890FF]"
                        />
                        <button
                          type="button"
                          onClick={() => setAutoReplies(prev => prev.filter((_, i) => i !== idx))}
                          className="text-gray-300 hover:text-[#FE2C55] px-1"
                          title="删除"
                        >
                          <XIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        value={rule.reply}
                        onChange={e => setAutoReplies(prev => prev.map((r, i) => (i === idx ? { ...r, reply: e.target.value } : r)))}
                        rows={2}
                        placeholder="命中关键词时自动回复的内容"
                        className="mt-1.5 w-full resize-none border border-gray-100 rounded-md px-2 py-1.5 text-[11.5px] outline-none focus:border-[#1890FF]"
                      />
                    </div>
                  ))}
                  {autoReplies.length === 0 && (
                    <p className="text-[11px] text-gray-300">暂无规则，用户消息将不会自动回复</p>
                  )}
                </div>
                <p className="text-[10px] text-gray-300 mt-1.5">关键词命中任意一个即自动回复一次；留空的关键词/回复会被忽略</p>
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1.5">自动欢迎语</label>
                <textarea
                  value={greeting}
                  onChange={e => setGreeting(e.target.value)}
                  rows={3}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#1890FF] resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowSettings(false)}
                className="px-4 py-2 text-xs text-gray-500 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                取消
              </button>
              <button
                onClick={saveSettings}
                className="px-5 py-2 text-xs text-white bg-gradient-to-r from-[#1890FF] to-[#00B4FF] rounded-lg hover:opacity-90"
              >
                保存设置
              </button>
            </div>
          </div>
        </div>
      )}

      {showStats && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowStats(false)}
        >
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-gray-800">
                <ChartIcon className="h-4 w-4 text-[#1890FF]" /> 数据统计
              </h3>
              <button onClick={() => setShowStats(false)} className="text-gray-400 hover:text-gray-600">
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { label: '总会话', value: conversations.length, color: 'text-gray-800' },
                { label: '进行中', value: conversations.filter(c => c.status === 'open').length, color: 'text-emerald-600' },
                { label: '已结束', value: conversations.filter(c => c.status === 'closed').length, color: 'text-gray-400' },
                { label: '待回复', value: conversations.filter(c => c.status === 'open' && (c.unread_admin || 0) > 0).length, color: 'text-[#FE2C55]' },
                { label: '超时未回', value: conversations.filter(c => c.status === 'open' && (c.unread_admin || 0) > 0 && c.last_message_at && Date.now() - new Date(c.last_message_at).getTime() > 5 * 60 * 1000).length, color: 'text-amber-500' },
                { label: '今日新会话', value: conversations.filter(c => new Date(c.created_at).toDateString() === new Date().toDateString()).length, color: 'text-[#1890FF]' },
              ].map(item => (
                <div key={item.label} className="rounded-xl border border-gray-100 bg-gray-50/60 p-3 text-center">
                  <p className={`text-[20px] font-bold ${item.color}`}>{item.value}</p>
                  <p className="mt-0.5 text-[10.5px] text-gray-400">{item.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[10.5px] leading-relaxed text-gray-300">
              统计基于当前加载的会话列表；实时数据会随 2 秒轮询自动刷新。
            </p>
          </div>
        </div>
      )}

      {/* ═══ 工作台（垂直图标栏 + 左功能面板 + 聊天区 + 右客户信息）═══ */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* ── 最左：垂直图标栏（CRMChat 风格）── */}
        <aside className="hidden sm:flex min-h-0 w-[52px] flex-shrink-0 flex-col items-center bg-gradient-to-b from-[#060E1A] via-[#0A1A30] to-[#060E1A] border-r border-white/5 py-2.5 z-10">
          {/* 客服头像（可上传，绿点在线） */}
          <button
            onClick={() => avatarInputRef.current?.click()}
            className="relative group mb-4 cursor-pointer"
            title="更换客服头像"
          >
            {settings.avatar ? (
              <img
                src={settings.avatar}
                alt="客服"
                className="w-9 h-9 rounded-full object-cover ring-2 ring-white/20 shadow-lg shadow-[#7B61FF]/30"
              />
            ) : (
              <span className="w-9 h-9 rounded-full bg-gradient-to-bl from-[#00D4FF] to-[#7B61FF] flex items-center justify-center shadow-lg shadow-[#7B61FF]/30">
                <HeadphoneIcon className="w-4.5 h-4.5 text-white" filled />
              </span>
            )}
            <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0A1A30] ${activeStatus.dot}`} />
          </button>

          {/* 图标组 */}
          <div className="flex flex-col items-center gap-1 flex-1">
            {/* 对话（当前激活） */}
            <button
              onClick={() => setLeftPanel('conversations')}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all relative ${
                leftPanel === 'conversations'
                  ? 'bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] text-white shadow-lg shadow-[#7B61FF]/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title="会话列表"
            >
              <MoreIcon className="w-5 h-5" />
              {unreadTotal > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FE2C55] text-white text-[9px] font-bold flex items-center justify-center shadow-sm">
                  {unreadTotal > 99 ? '99+' : unreadTotal}
                </span>
              )}
            </button>
            {/* 访客监控 */}
            <button
              onClick={() => setLeftPanel('visitors')}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all relative ${
                leftPanel === 'visitors'
                  ? 'bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] text-white shadow-lg shadow-[#7B61FF]/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title="访客监控（当前在线/最近会话）"
            >
              <EarthIcon className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">
                {conversations.filter(c => c.status === 'open').length}
              </span>
            </button>
            {/* 消息记录 */}
            <button
              onClick={() => {
                  setLeftPanel('history');
                  void fetchHistoryCustomers(historyCustomerStatus);
                }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all relative ${
                leftPanel === 'history'
                  ? 'bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] text-white shadow-lg shadow-[#7B61FF]/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title="消息记录（跨会话搜索）"
            >
              <ChatIcon className="w-5 h-5" />
            </button>
            {/* 数据统计 */}
            <button
              onClick={() => setShowStats(true)}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all"
              title="数据统计"
            >
              <ChartIcon className="w-5 h-5" />
            </button>
            {/* 快捷话术（用户要求左侧功能栏） */}
            <button
              onClick={() => setLeftPanel(leftPanel === 'quickreplies' ? 'conversations' : 'quickreplies')}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                leftPanel === 'quickreplies'
                  ? 'bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] text-white shadow-lg shadow-[#7B61FF]/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title="快捷话术库"
            >
              <TagIcon className="w-5 h-5" />
            </button>
            {/* 系统通知 */}
            <button
              onClick={() => {
                setLeftPanel('notifications');
                void fetchNotifications();
              }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all relative ${
                leftPanel === 'notifications'
                  ? 'bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] text-white shadow-lg shadow-[#7B61FF]/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title="系统通知"
            >
              <BellIcon className="w-5 h-5" />
              {notifUnread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FE2C55] text-white text-[9px] font-bold flex items-center justify-center">
                  {notifUnread > 99 ? '99+' : notifUnread}
                </span>
              )}
            </button>
          </div>

          {/* 底部：设置 & 收起 */}
          <button
            onClick={() => setShowSettings(true)}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all"
            title="客服工作设置（头像/在线/工作时间）"
          >
            <GearIcon className="w-5 h-5" />
          </button>
        </aside>

        {/* ── 左功能面板：会话列表 / 快捷话术库 ── */}
        <aside className={`${activeId ? (leftPanel === 'quickreplies' ? 'flex' : 'hidden sm:flex') : 'flex'} min-h-0 w-full sm:w-72 lg:w-80 flex-shrink-0 flex-col bg-white border-r border-gray-100`}>
          {leftPanel === 'quickreplies' ? (
            <>
              <div className="px-4 pt-4 pb-2.5 border-b border-gray-100">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-gray-800">
                    <button
                      onClick={() => setLeftPanel('conversations')}
                      className="mr-1 rounded-md p-1 text-gray-400 hover:bg-gray-100 sm:hidden"
                      aria-label="返回会话"
                    >
                      ←
                    </button>
                    <TagIcon className="h-4 w-4 text-[#1890FF]" /> 快捷话术
                  </h2>
                  <span className="text-[10px] text-gray-300">{matchedQuickReplies.length} / {quickReplies.length} 条</span>
                </div>
                <input
                  value={quickReplyKeyword}
                  onChange={e => setQuickReplyKeyword(e.target.value)}
                  placeholder="搜索标题 / 内容 / 分类"
                  className="mt-2 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-[12px] outline-none focus:border-[#1890FF] focus:bg-white"
                />
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2">
                {Object.keys(replyGroups).length === 0 && (
                  <p className="py-8 text-center text-[11.5px] text-gray-300">没有匹配的话术</p>
                )}
                {Object.entries(replyGroups).map(([category, list]) => {
                  const collapsed = !!collapsedReplyCats[category];
                  return (
                    <div key={category} className="overflow-hidden rounded-lg border border-gray-100">
                      <button
                        onClick={() => setCollapsedReplyCats(prev => ({ ...prev, [category]: !collapsed }))}
                        className="flex w-full items-center justify-between bg-gray-50 px-3 py-2 text-[11.5px] font-semibold text-gray-600 hover:bg-gray-100"
                      >
                        <span className="truncate">{category}</span>
                        <span className="ml-2 flex-shrink-0 text-[10px] font-normal text-gray-400">{list.length} 条 {collapsed ? '▸' : '▾'}</span>
                      </button>
                      {!collapsed && (
                        <div className="space-y-0.5 p-1.5">
                          {list.map(r => {
                            const { title } = parseQuickReply(r);
                            const label = title || r.content.split('\n')[0].slice(0, 24) || '未命名话术';
                            return (
                              <div key={r.id} className="group flex items-start gap-1">
                                <button
                                  onClick={() => {
                                    if (activeId && !activeIsClosed) {
                                      const name = activeUser?.real_name || activeUser?.username || '您';
                                      const text = r.content
                                        .replace(/\{\{username\}\}|\{\{name\}\}/g, name)
                                        .replace(/\{\{date\}\}/g, new Date().toLocaleDateString('zh-CN'));
                                      setInput(text);
                                      if (typeof window !== 'undefined' && window.innerWidth < 640) {
                                        setLeftPanel('conversations');
                                      }
                                    }
                                  }}
                                  className="min-w-0 flex-1 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-[#F0F8FF]"
                                  title={r.content}
                                >
                                  <span className="block truncate text-[12px] font-medium text-gray-700 group-hover:text-[#1890FF]">{label}</span>
                                  <span className="mt-0.5 line-clamp-2 block text-[11px] leading-5 text-gray-400">{r.content}</span>
                                </button>
                                <button
                                  onClick={() => removeQuickReply(r.id)}
                                  className="mt-1.5 p-1 text-gray-300 opacity-0 transition-opacity hover:text-[#FE2C55] group-hover:opacity-100"
                                  title="删除话术"
                                >
                                  <TrashIcon className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2 border-t border-gray-100 bg-gray-50/60 px-3 py-3">
                <input
                  value={newReplyTitle}
                  onChange={e => setNewReplyTitle(e.target.value)}
                  placeholder="话术标题（可选，便于搜索）"
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] outline-none focus:border-[#1890FF]"
                />
                <textarea
                  value={newReplyContent}
                  onChange={e => setNewReplyContent(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addQuickReply();
                  }}
                  rows={4}
                  placeholder="输入话术内容，Ctrl+Enter 保存"
                  className="w-full resize-y rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] leading-6 outline-none min-h-[96px] focus:border-[#1890FF]"
                />
                <button
                  onClick={addQuickReply}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#1890FF] px-3 py-2 text-xs text-white hover:bg-[#1890FF]/90"
                >
                  <PlusIcon className="h-3 w-3" /> 保存话术
                </button>
              </div>
            </>
          ) : leftPanel === 'visitors' ? (
            <>
              <div className="px-4 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-[13px] font-bold text-gray-800 flex items-center gap-1.5">
                  <EarthIcon className="w-4 h-4 text-[#1890FF]" /> 访客监控
                </h2>
                <span className="text-[10px] text-gray-300">
                  {conversations.filter(c => c.status === 'open').length} 个在线会话
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {conversations
                  .filter(c => c.status === 'open')
                  .sort((a, b) => (b.last_message_at || '').localeCompare(a.last_message_at || ''))
                  .map(conv => {
                    const name = conv.users?.real_name || conv.users?.username || '访客';
                    const ms = conv.last_message_at ? Date.now() - new Date(conv.last_message_at).getTime() : Infinity;
                    const online = ms < 5 * 60 * 1000;
                    return (
                      <button
                        key={conv.id}
                        onClick={() => selectConversation(conv.id)}
                        className={`w-full text-left rounded-xl border p-3 transition-colors ${
                          activeId === conv.id ? 'border-[#1890FF]/40 bg-[#F0F8FF]' : 'border-gray-100 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-medium text-gray-800 truncate">{name}</span>
                          <span className={`text-[9px] px-1.5 py-px rounded-full ${online ? 'text-emerald-600 bg-emerald-50' : 'text-gray-400 bg-gray-100'}`}>
                            {online ? '在线' : '离线'}
                          </span>
                        </div>
                        <p className="mt-1 text-[10.5px] text-gray-400 truncate">
                          {conv.visitor_ip || 'IP 未知'} · {(conv.visitor_ua || '').slice(0, 42) || '未知设备'}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-gray-300">
                          <span className="truncate max-w-[170px]">{conv.last_message || '暂无消息'}</span>
                          <span className="flex-shrink-0">{conv.last_message_at ? formatTime(conv.last_message_at) : ''}</span>
                        </div>
                      </button>
                    );
                  })}
                {conversations.filter(c => c.status === 'open').length === 0 && (
                  <p className="py-10 text-center text-[11.5px] text-gray-300">当前没有在线访客</p>
                )}
              </div>
            </>
          ) : leftPanel === 'history' ? (
            <>
              <div className="px-4 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-[13px] font-bold text-gray-800 flex items-center gap-1.5">
                  <ChatIcon className="w-4 h-4 text-[#1890FF]" /> 消息记录
                </h2>
                <span className="text-[10px] text-gray-300">{historyCustomers.length} 位客户</span>
              </div>
              <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
                <div className="flex items-center gap-1">
                  {([
                    { key: 'all', label: '全部客户' },
                    { key: 'open', label: '进行中' },
                    { key: 'closed', label: '已结束' },
                  ] as const).map(tab => (
                    <button
                      key={tab.key}
                      onClick={() => {
                        setHistoryCustomerStatus(tab.key);
                        void fetchHistoryCustomers(tab.key);
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] transition-colors ${
                        historyCustomerStatus === tab.key
                          ? 'bg-[#1890FF] font-medium text-white'
                          : 'text-gray-400 hover:bg-gray-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="px-3 py-2.5 border-b border-gray-100">
                <div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-2.5 py-1.5 focus-within:border-[#1890FF]/50 focus-within:bg-white">
                  <SearchIcon className="w-3.5 h-3.5 text-gray-300" />
                  <input
                    value={historyKeyword}
                    onChange={e => setHistoryKeyword(e.target.value)}
                    placeholder="搜索客户昵称 / IP / 最后消息"
                    className="flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-gray-300"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                {historyCustomersLoading && <p className="py-8 text-center text-[11.5px] text-gray-300">加载客户中…</p>}
                {!historyCustomersLoading && historyCustomers.length === 0 && (
                  <p className="py-10 text-center text-[11.5px] text-gray-300">暂无客户记录</p>
                )}
                {!historyCustomersLoading && historyCustomers
                  .filter(c => {
                    const kw = historyKeyword.trim().toLowerCase();
                    if (!kw) return true;
                    const name = (c.users?.real_name || c.users?.username || '').toLowerCase();
                    return name.includes(kw) || (c.visitor_ip || '').toLowerCase().includes(kw) || (c.last_message || '').toLowerCase().includes(kw);
                  })
                  .map(c => {
                    const name = c.users?.real_name || c.users?.username || '访客';
                    const online = c.status === 'open';
                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          selectConversation(c.id);
                          setLeftPanel('conversations');
                        }}
                        className="flex w-full items-start gap-3 border-b border-gray-50 px-4 py-3 text-left transition-colors hover:bg-gray-50"
                      >
                        <span className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white ${online ? 'bg-gradient-to-br from-[#00D4FF] to-[#1890FF]' : 'bg-gray-300'}`}>
                          {name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12px] font-medium text-gray-700">{name}</span>
                            <span className="flex-shrink-0 text-[9.5px] text-gray-300">{c.last_message_at ? formatTime(c.last_message_at) : formatTime(c.updated_at)}</span>
                          </span>
                          <span className="mt-1 flex items-center justify-between gap-2">
                            <span className="truncate text-[11px] text-gray-400">{c.last_message || '暂无消息'}</span>
                            <span className={`flex-shrink-0 rounded-full px-1.5 py-px text-[9px] ${online ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-400'}`}>
                              {online ? '进行中' : '已结束'}
                            </span>
                          </span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            </>
          ) : leftPanel === 'notifications' ? (
            <>
              <div className="px-4 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-[13px] font-bold text-gray-800 flex items-center gap-1.5">
                  <BellIcon className="w-4 h-4 text-[#1890FF]" /> 系统通知
                </h2>
                <button onClick={() => void markNotificationsRead()} className="text-[10.5px] text-[#1890FF] hover:underline">
                  全部已读
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {notifications.length === 0 && (
                  <p className="py-10 text-center text-[11.5px] text-gray-300">暂无系统通知</p>
                )}
                {notifications.map(n => (
                  <div key={n.id} className={`border-b border-gray-50 px-4 py-3 ${n.is_read ? '' : 'bg-[#F0F8FF]/60'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-gray-700 truncate">{n.title}</span>
                      {!n.is_read && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-[#FE2C55]" />}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500 line-clamp-3">{n.content}</p>
                    <p className="mt-1 text-[9.5px] text-gray-300">{formatTime(n.created_at)}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="px-4 pt-4 pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 focus-within:border-[#1890FF]/50 focus-within:bg-white transition-colors">
              <SearchIcon className="w-4 h-4 text-gray-300" />
              <input
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                placeholder="搜索 昵称 / IP / 消息"
                className="flex-1 text-xs bg-transparent outline-none placeholder:text-gray-300"
              />
            </div>
            <div className="flex items-center gap-1 mt-3">
              {([
                { key: 'pending', label: `待回复${unreadTotal ? ` · ${unreadTotal}` : ''}` },
                { key: 'open', label: '进行中' },
                { key: 'all', label: '全部' },
                { key: 'closed', label: '已结束' },
              ] as const).map(f => (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className={`px-3 py-1.5 rounded-md text-[11.5px] transition-colors ${
                    filter === f.key
                      ? 'bg-[#1890FF] text-white font-medium shadow-sm shadow-[#1890FF]/30'
                      : 'text-gray-400 hover:bg-gray-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pb-2">
            {initialLoading && (
              <div className="space-y-1 px-4 py-3 animate-pulse">
                {[0, 1, 2, 3, 4].map(i => (
                  <div key={i} className="flex items-center gap-3 py-3">
                    <div className="h-8 w-8 flex-shrink-0 rounded-full bg-gray-100" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-2.5 w-1/3 rounded bg-gray-100" />
                      <div className="h-2 w-3/4 rounded bg-gray-50" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!initialLoading && filtered.length === 0 && (
              <div className="py-12 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-gray-50 flex items-center justify-center mb-3">
                  <HeadphoneIcon className="w-5 h-5 text-gray-300" />
                </div>
                <p className="text-xs text-gray-300">暂无{filter === 'pending' ? '待回复' : filter === 'open' ? '进行中' : ''}会话</p>
              </div>
            )}
            {/* 分组：排队中（有未读）/ 我的对话（已读进行中）/ 访问中（已结束） */}
            {!initialLoading && (() => {
              const waiting = filtered.filter(c => c.status === 'open' && (c.unread_admin || 0) > 0);
              const mine = filtered.filter(c => c.status === 'open' && !((c.unread_admin || 0) > 0));
              const closed = filtered.filter(c => c.status === 'closed');
              const groups: { title: string; count: number; list: ConversationItem[] }[] = [];
              if (waiting.length) groups.push({ title: '排队中', count: waiting.length, list: waiting });
              if (mine.length) groups.push({ title: '我的对话', count: mine.length, list: mine });
              if (closed.length) groups.push({ title: '访问中', count: closed.length, list: closed });
              if (filter === 'all' && groups.length === 0) groups.push({ title: '全部会话', count: filtered.length, list: filtered });
              if (filter === 'open' && groups.length === 0) groups.push({ title: '进行中', count: filtered.length, list: filtered });
              if (filter === 'pending' && groups.length === 0) groups.push({ title: '待回复', count: filtered.length, list: filtered });
              // 待回复只显示未处理的进行中会话，不展示已结束会话
              if (filter === 'closed' && groups.length === 0) groups.push({ title: '访问中', count: filtered.length, list: filtered });
              return groups.map(group => (
                <div key={group.title}>
                  <div className="px-4 pt-3 pb-1 flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 font-medium tracking-wide">{group.title}</span>
                    <span className="text-[9px] text-gray-300 bg-gray-50 rounded-full px-1.5 py-px">{group.count}</span>
                  </div>
                  {group.list.map(conv => {
                    const userName = conv.users?.real_name || conv.users?.username || '访客';
                    const isActive = conv.id === activeId;
                    const isClosed = conv.status === 'closed';
                    const unread = conv.unread_admin || 0;
                    return (
                      <button
                        key={conv.id}
                        onClick={() => selectConversation(conv.id)}
                        className={`w-full text-left px-4 py-3 border-b border-gray-50 transition-colors ${
                          isActive ? 'bg-[#1890FF]/5' : 'hover:bg-gray-50'
                        } ${isClosed ? 'opacity-55' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-[12px] font-bold text-white bg-gradient-to-br ${
                                isClosed ? 'from-gray-300 to-gray-400' : 'from-[#00D4FF] to-[#7B61FF]'
                              }`}
                            >
                              {userName.slice(0, 1)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-[12.5px] font-medium truncate ${isActive ? 'text-[#1890FF]' : 'text-gray-800'}`}>
                                  {userName}
                                </span>
                                {isClosed && (
                                  <span className="text-[9px] text-gray-400 bg-gray-100 rounded px-1 py-px flex-shrink-0">已结束</span>
                                )}
                                {(conv.tags || []).slice(0, 2).map(tag => (
                                  <span key={tag} className="text-[9px] text-[#1890FF] bg-[#E6F7FF] rounded px-1 py-px flex-shrink-0">
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                              <p className="text-[10.5px] text-gray-400 truncate mt-0.5">
                                {conv.last_message ? (
                                  (conv.last_message || '').startsWith('[图片]') ? '[图片]' : conv.last_message
                                ) : (
                                  <span className="text-gray-300">新会话，等待消息…</span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 flex-shrink-0">
                            {unread > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold flex items-center justify-center shadow-sm shadow-[#FE2C55]/40">
                                {unread > 99 ? '99+' : unread}
                              </span>
                            )}
                            {!isClosed && unread > 0 && conv.last_message_at && Date.now() - new Date(conv.last_message_at).getTime() > 5 * 60 * 1000 && (
                              <span className="text-[9px] text-[#FE2C55] bg-[#FE2C55]/10 rounded px-1 py-px whitespace-nowrap">
                                超时 {Math.floor((Date.now() - new Date(conv.last_message_at).getTime()) / 60000)}m
                              </span>
                            )}
                            {conv.last_message_at && (
                              <span className="text-[10px] text-gray-300">{formatTime(conv.last_message_at)}</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ));
            })()}
          </div>

          {/* 左栏底部：未读汇总 */}
          <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50/60 text-[10.5px] text-gray-400 flex items-center justify-between">
            <span>共 {filtered.length} 个会话</span>
            {unreadTotal > 0 && <span className="text-[#FE2C55] font-medium">{unreadTotal} 个待处理</span>}
          </div>
            </>
          )}
        </aside>

        {/* ── 中：聊天区 ── */}
        <main className={`${activeId ? (leftPanel === 'quickreplies' ? 'hidden sm:flex' : 'flex') : 'hidden sm:flex'} min-h-0 flex-1 flex-col min-w-0 bg-[#F5F7FA]`}>
          {/* 会话头 */}
          {activeId ? (
            <div className="h-14 flex-shrink-0 flex items-center justify-between px-3 sm:px-5 bg-white border-b border-gray-100">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  onClick={() => setActiveId(null)}
                  className="sm:hidden flex-shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100"
                  aria-label="返回会话列表"
                >
                  ←
                </button>
                <span className="w-9 h-9 rounded-full flex-shrink-0 bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] flex items-center justify-center text-[13px] font-bold text-white">
                  {(activeUser?.real_name || activeUser?.username || '访').slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-gray-800">
                      {activeUser?.real_name || activeUser?.username || '访客'}
                    </span>
                    <span className="text-[10.5px] text-gray-400">@{activeUser?.username || '-'}</span>
                    {activeIsClosed && (
                      <span className="text-[9.5px] text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">会话已结束</span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-gray-400 truncate">
                    {device?.device || '未知设备'} · {device?.os || '-'} · {device?.browser || '-'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {(activeConv?.tags || []).slice(0, 3).map(tag => (
                  <span key={tag} className="text-[10px] text-[#1890FF] bg-[#E6F7FF] rounded px-2 py-0.5">
                    #{tag}
                  </span>
                ))}
                {activeIsClosed ? (
                  <button
                    onClick={reopenActiveConversation}
                    className="text-[11px] text-[#1890FF] bg-[#E6F7FF] border border-[#1890FF]/20 rounded-md px-3 py-1.5 hover:bg-[#B9E6FF] transition-colors inline-flex items-center gap-1"
                  >
                    <CheckIcon className="w-3 h-3" /> 重新接待
                  </button>
                ) : (
                  <button
                    onClick={closeActiveConversation}
                    className="text-[11px] text-[#FE2C55] bg-[#FE2C55]/5 border border-[#FE2C55]/25 rounded-md px-3 py-1.5 hover:bg-[#FE2C55]/10 transition-colors inline-flex items-center gap-1"
                  >
                    <PowerIcon className="w-3 h-3" /> 结束会话
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="h-14 flex-shrink-0 flex items-center px-5 bg-white border-b border-gray-100 text-sm text-gray-400">
              选择一个会话开始接待
            </div>
          )}

          {/* 消息流 */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-1">
            {!activeId && (
              <div className="h-full flex flex-col items-center justify-center text-gray-300">
                <HeadphoneIcon className="w-14 h-14 mb-3" filled />
                <p className="text-sm">从左侧选择会话，开始为用户服务</p>
                <p className="text-xs text-gray-200 mt-1">新消息会实时送达并响铃提醒</p>
              </div>
            )}
            {messages.map((msg, idx) => {
              const isUser = msg.sender === 'user';
              const isImage = msg.msg_type === 'image';
              const prev = messages[idx - 1];
              const showTime = !prev || prev.sender !== msg.sender || new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() > 5 * 60 * 1000;
              return (
                <div key={msg.id}>
                  {showTime && (
                    <div className="flex items-center justify-center my-3">
                      <span className="text-[10px] text-gray-300 bg-white rounded-full px-2 py-0.5 border border-gray-50">
                        {formatTime(msg.created_at)}
                      </span>
                    </div>
                  )}
                  <div className={`flex ${isUser ? 'justify-start' : 'justify-end'} mb-2`}>
                    {isUser && (
                      <span className="w-7 h-7 rounded-full flex-shrink-0 mr-2 mt-1 bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] flex items-center justify-center text-[10px] font-bold text-white">
                        {(activeUser?.real_name || activeUser?.username || '访').slice(0, 1)}
                      </span>
                    )}
                    <div className={`max-w-[65%] ${isUser ? '' : 'flex flex-col items-end'}`}>
                      {isImage ? (
                        <img
                          src={msg.image_url || msg.content}
                          alt="图片消息"
                          className="rounded-xl max-w-[240px] border border-gray-100 shadow-sm"
                          onClick={() => window.open(msg.image_url || msg.content, '_blank')}
                        />
                      ) : (
                        <div
                          className={`px-3.5 py-2.5 text-[13px] leading-relaxed rounded-xl whitespace-pre-wrap break-words ${
                            isUser
                              ? 'bg-white text-gray-700 border border-gray-100 rounded-bl-sm shadow-sm'
                              : 'bg-gradient-to-r from-[#1890FF] to-[#00B4FF] text-white rounded-br-sm shadow-md shadow-[#00B4FF]/15'
                          }`}
                        >
                          {msg.content}
                        </div>
                      )}
                    </div>
                    {!isUser && (
                      settings.avatar ? (
                        <img
                          src={settings.avatar}
                          alt="客服"
                          className="w-7 h-7 rounded-full flex-shrink-0 ml-2 mt-1 object-cover ring-1 ring-[#00B4FF]/30"
                        />
                      ) : (
                        <span className="w-7 h-7 rounded-full flex-shrink-0 ml-2 mt-1 bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] flex items-center justify-center">
                          <HeadphoneIcon className="w-3.5 h-3.5 text-white" filled />
                        </span>
                      )
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入区 */}
          <div className="flex-shrink-0 bg-white border-t border-gray-100">
            {activeIsClosed && activeId ? (
              <div className="px-5 py-4 text-center">
                <span className="text-xs text-gray-400 mr-3">会话已结束，无法发送消息</span>
                <button
                  onClick={reopenActiveConversation}
                  className="text-xs text-[#1890FF] bg-[#E6F7FF] rounded-md px-3 py-1.5 hover:bg-[#B9E6FF]"
                >
                  点击重新接待
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-end gap-2 px-4 py-3">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sendingImage}
                    className="flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#1890FF] hover:bg-[#1890FF]/5 transition-colors"
                    title="发送图片"
                  >
                    <PictureIcon className="w-5 h-5" />
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
                  <button
                    onClick={() => {
                      if (activeId && !activeIsClosed) {
                        setLeftPanel('quickreplies');
                        fetchQuickReplies();
                      }
                    }}
                    className={`flex-shrink-0 h-9 px-3 rounded-lg flex items-center gap-1 text-[11px] transition-colors ${
                      leftPanel === 'quickreplies'
                        ? 'bg-[#1890FF] text-white'
                        : 'text-gray-400 hover:text-[#1890FF] hover:bg-[#1890FF]/5'
                    }`}
                    title="快捷话术（左侧面板）"
                  >
                    <TagIcon className="w-4 h-4" /> 话术
                  </button>
                  <textarea
                    value={input}
                    onChange={e => {
                      setInput(e.target.value);
                      const el = e.currentTarget;
                      el.style.height = 'auto';
                      el.style.height = Math.min(el.scrollHeight, 220) + 'px';
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    rows={1}
                    placeholder={activeId ? '输入消息…' : '请先选择会话'}
                    title="Enter 发送，Shift+Enter 换行"
                    disabled={!activeId}
                    className="flex-1 bg-gray-50 border border-gray-100 rounded-xl px-4 py-2.5 text-[14px] leading-6 outline-none resize-y focus:border-[#1890FF]/40 focus:bg-white min-h-[44px] sm:min-h-[84px] max-h-[140px] sm:max-h-[220px] transition-colors disabled:opacity-50"
                  />
                  <button
                    onClick={handleSend}
                    disabled={!input.trim() || !activeId || sending}
                    className="flex-shrink-0 h-9 px-5 rounded-xl bg-gradient-to-r from-[#1890FF] to-[#00B4FF] text-white text-[12px] font-medium flex items-center gap-1.5 shadow-md shadow-[#00B4FF]/20 hover:opacity-90 active:scale-95 transition-all disabled:opacity-40 disabled:shadow-none"
                  >
                    <SendIcon className="w-3.5 h-3.5" /> 发送
                  </button>
                </div>
              </>
            )}
          </div>
        </main>

        {/* ── 右：客户信息面板 ── */}
        <aside className="w-72 xl:w-80 min-h-0 flex-shrink-0 flex-col overflow-y-auto bg-white border-l border-gray-100 hidden md:flex">
          {activeId && activeConv ? (
            <>
              {/* 客户档案 */}
              <div className="px-5 pt-5 pb-4 bg-gradient-to-b from-[#F0F8FF] to-white border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-full bg-gradient-to-br from-[#00D4FF] to-[#7B61FF] flex items-center justify-center text-[16px] font-bold text-white shadow-md shadow-[#7B61FF]/20">
                    {(activeUser?.real_name || activeUser?.username || '访').slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-bold text-gray-800 truncate">
                        {activeUser?.real_name || activeUser?.username || '访客'}
                      </span>
                      {activeUser?.verify_status === 'verified' && (
                        <span className="text-[9px] text-green-600 bg-green-50 border border-green-100 rounded px-1 py-px flex-shrink-0">
                          已实名
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5">@{activeUser?.username || '未登录访客'}</p>
                    <p className="text-[10px] text-gray-300 mt-0.5">
                      注册于 {activeUser?.created_at ? formatTime(activeUser.created_at) : '-'}
                    </p>
                  </div>
                </div>
                {/* 访客网络信息 */}
                <div className="mt-3.5 grid grid-cols-1 gap-1.5">
                  <div className="flex items-center gap-2 text-[11px] text-gray-500">
                    <EarthIcon className="w-3.5 h-3.5 text-gray-300" />
                    <span className="text-gray-400">IP</span>
                    <span className="font-mono text-gray-600">{activeConv.visitor_ip || '-'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-gray-500">
                    <MoreIcon className="w-3.5 h-3.5 text-gray-300" />
                    <span className="text-gray-400">设备</span>
                    <span className="truncate">
                      {device?.device || '未知'} · {device?.os || '-'} · {device?.browser || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 账户信息 */}
              <div className="px-5 py-4 border-b border-gray-50">
                <p className="text-[11px] font-medium text-gray-400 mb-2.5 uppercase tracking-wide">账户信息</p>
                <div className="space-y-2 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">手机号</span>
                    <span className="text-gray-700 font-mono">{activeUser?.phone || '未绑定'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">实名认证</span>
                    <span className="text-gray-700">
                      {VERIFY_LABEL[activeUser?.verify_status || 'unverified'] || '未实名'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">账户冻结</span>
                    <span className={activeUser?.login_frozen || activeUser?.funds_frozen ? 'text-[#FE2C55]' : 'text-green-500'}>
                      {activeUser?.login_frozen || activeUser?.funds_frozen ? '已冻结' : '正常'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 资产与待办（客户 360） */}
              <div className="px-5 py-4 border-b border-gray-50">
                <p className="text-[11px] font-medium text-gray-400 mb-2.5 uppercase tracking-wide">资产与待办</p>
                <div className="space-y-2 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">账户余额</span>
                    <span className="font-medium text-[#FE2C55]">
                      ¥{(customer?.balance ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">信用分</span>
                    <span className="text-gray-700">{customer?.credit_score ?? '-'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">收款银行卡</span>
                    <span className="text-gray-700 truncate max-w-[150px]">
                      {customer?.bankBound
                        ? `${customer.bankName || '已绑定'}${customer.bankCardLast4 ? `（尾号${customer.bankCardLast4}）` : ''}`
                        : '未绑定'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">持券数量</span>
                    <span className="text-gray-700">{customer?.couponCount ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">待审核提现</span>
                    <span className={(customer?.pendingWithdrawals || 0) > 0 ? 'text-[#FE2C55] font-medium' : 'text-gray-700'}>
                      {customer?.pendingWithdrawals ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">待审核回兑</span>
                    <span className={(customer?.pendingRedemptions || 0) > 0 ? 'text-[#FE2C55] font-medium' : 'text-gray-700'}>
                      {customer?.pendingRedemptions ?? 0}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <a href="/admin/users" target="_blank" rel="noreferrer" className="text-[10.5px] text-[#1890FF] bg-[#E6F7FF] rounded px-2 py-1 hover:bg-[#B9E6FF]">用户管理</a>
                  <a href="/admin/withdrawals" target="_blank" rel="noreferrer" className="text-[10.5px] text-[#1890FF] bg-[#E6F7FF] rounded px-2 py-1 hover:bg-[#B9E6FF]">提现审核</a>
                  <a href="/admin/redemptions" target="_blank" rel="noreferrer" className="text-[10.5px] text-[#1890FF] bg-[#E6F7FF] rounded px-2 py-1 hover:bg-[#B9E6FF]">回兑审核</a>
                  <a href="/admin/orders" target="_blank" rel="noreferrer" className="text-[10.5px] text-[#1890FF] bg-[#E6F7FF] rounded px-2 py-1 hover:bg-[#B9E6FF]">订单</a>
                </div>
              </div>

              {/* 标签管理 */}
              <div className="px-5 py-4 border-b border-gray-50">
                <p className="text-[11px] font-medium text-gray-400 mb-2.5 uppercase tracking-wide">客户标签</p>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {(activeConv.tags || []).length === 0 && (
                    <span className="text-[11px] text-gray-300">暂无标签</span>
                  )}
                  {(activeConv.tags || []).map(tag => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#1890FF] bg-[#E6F7FF] rounded-md pl-2 pr-1 py-1"
                    >
                      #{tag}
                      <button
                        onClick={() => setTags((activeConv.tags || []).filter(t => t !== tag))}
                        className="text-[#1890FF]/50 hover:text-[#FE2C55] transition-colors"
                      >
                        <XIcon className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <QuickTagAdder
                  current={activeConv.tags || []}
                  onAdd={tags => setTags(tags)}
                />
              </div>

              {/* 备注 */}
              <div className="px-5 py-4 border-b border-gray-50">
                <p className="text-[11px] font-medium text-gray-400 mb-2.5 uppercase tracking-wide">客户备注</p>
                <RemarkEditor value={activeConv.remark || ''} onSave={setRemark} />
              </div>

              {/* 会话信息 */}
              <div className="px-5 py-4">
                <p className="text-[11px] font-medium text-gray-400 mb-2.5 uppercase tracking-wide">会话信息</p>
                <div className="space-y-2 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">会话编号</span>
                    <span className="text-gray-600 font-mono">{activeConv.id.slice(0, 8)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">开始时间</span>
                    <span className="text-gray-600">{formatTime(activeConv.created_at)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">状态</span>
                    <span className={activeIsClosed ? 'text-gray-400' : 'text-green-500'}>
                      {activeIsClosed ? '已结束' : '进行中'}
                    </span>
                  </div>
                  {activeConv.closed_at && (
                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">结束时间</span>
                      <span className="text-gray-600">{formatTime(activeConv.closed_at)}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-200 text-xs">
              选择会话查看客户信息
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

// ─── 子组件：快捷标签添加 ───
function QuickTagAdder({ current, onAdd }: { current: string[]; onAdd: (tags: string[]) => void }) {
  const [value, setValue] = useState('');
  const SUGGESTIONS = ['VIP', '高意向', '投诉', '售后', '咨询', '复购'];

  const submit = (tag: string) => {
    const t = tag.trim();
    if (!t || current.includes(t) || current.length >= 10) return;
    onAdd([...current, t]);
    setValue('');
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {SUGGESTIONS.filter(s => !current.includes(s)).slice(0, 4).map(s => (
          <button
            key={s}
            onClick={() => submit(s)}
            className="text-[10px] text-gray-400 bg-gray-50 border border-gray-100 rounded px-2 py-1 hover:text-[#1890FF] hover:border-[#1890FF]/30 transition-colors"
          >
            +{s}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') submit(value);
          }}
          placeholder="自定义标签"
          maxLength={20}
          className="flex-1 text-[11px] bg-gray-50 border border-gray-100 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#1890FF]/40"
        />
        <button
          onClick={() => submit(value)}
          className="text-[11px] text-white bg-[#1890FF] rounded-lg px-2.5 py-1.5 hover:bg-[#1890FF]/90 inline-flex items-center gap-0.5"
        >
          <PlusIcon className="w-3 h-3" /> 添加
        </button>
      </div>
    </div>
  );
}

// ─── 子组件：备注编辑 ───
function RemarkEditor({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  if (!editing) {
    return (
      <div>
        <div className="group flex items-start justify-between gap-2">
          <p className="text-[11.5px] text-gray-500 leading-relaxed whitespace-pre-wrap">
            {value || <span className="text-gray-300">暂无备注，点击右侧按钮添加</span>}
          </p>
          <button
            onClick={() => setEditing(true)}
            className="text-gray-300 hover:text-[#1890FF] flex-shrink-0"
            title="编辑备注"
          >
            <EditIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <textarea
        value={draft}
        onChange={e => setDraft(e.target.value)}
        rows={3}
        maxLength={200}
        autoFocus
        placeholder="记录客户特征、需求等（最多200字）"
        className="w-full text-[11.5px] bg-gray-50 border border-gray-100 rounded-lg px-2.5 py-2 outline-none focus:border-[#1890FF]/40 resize-none"
      />
      <div className="flex justify-end gap-2 mt-1.5">
        <button
          onClick={() => {
            setDraft(value);
            setEditing(false);
          }}
          className="text-[10.5px] text-gray-400 hover:text-gray-600 px-2 py-1"
        >
          取消
        </button>
        <button
          onClick={() => {
            onSave(draft.trim());
            setEditing(false);
          }}
          className="text-[10.5px] text-white bg-[#1890FF] rounded-md px-3 py-1 hover:bg-[#1890FF]/90"
        >
          保存
        </button>
      </div>
    </div>
  );
}