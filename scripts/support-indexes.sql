-- 客服系统高并发优化：索引（在 Supabase SQL Editor 执行一次即可）
-- 目的：聊天轮询 / 消息记录搜索 / 通知未读数 在高并发下走索引，避免全表扫描导致延迟

-- 1) 按会话拉消息（最常用的轮询查询：conversation_id + created_at）
create index if not exists idx_chat_messages_conversation_created
  on public.chat_messages (conversation_id, created_at desc);

-- 2) 消息记录按时间倒序 / 日期筛选
create index if not exists idx_chat_messages_created_at
  on public.chat_messages (created_at desc);

-- 3) 消息内容模糊搜索（需要 pg_trgm 扩展；如果无权限可跳过，搜索会走顺序扫描）
create extension if not exists pg_trgm;
create index if not exists idx_chat_messages_content_trgm
  on public.chat_messages using gin (content gin_trgm_ops);

-- 4) 用户端取自己的 open 会话（每次轮询都会执行）
create index if not exists idx_chat_conversations_user_status_updated
  on public.chat_conversations (user_id, status, updated_at desc);

-- 5) 客服端会话列表 / 自动关闭过期会话
create index if not exists idx_chat_conversations_status_updated
  on public.chat_conversations (status, updated_at desc);

-- 6) 后台系统通知未读数
create index if not exists idx_admin_notifications_unread_created
  on public.admin_notifications (is_read, created_at desc);

-- 7) 实名审核列表按状态排序
create index if not exists idx_users_verify_status_created
  on public.users (verify_status, created_at desc);
