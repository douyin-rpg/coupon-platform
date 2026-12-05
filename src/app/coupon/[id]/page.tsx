"use client";

import { useState, useEffect, use, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { getBeijingMinutes, getBeijingTime } from "@/lib/utils";
import { ArrowLeftIcon, CheckCircleIcon, ClockIcon, CouponIcon, CreditCardIcon, InfoIcon, LockIcon, ShieldIcon, ShoppingCartIcon, XIcon } from '@/components/icons';
import BottomNav from "@/components/bottom-nav";
import Footer from "@/components/footer";

interface Session {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

interface Coupon {
  id: string;
  name: string;
  description: string;
  price: number;
  remaining_quantity: number;
  sold_count: number;
  image_url: string | null;
  session_id: string | null;
  is_active: boolean;
}

type SessionState = 'active' | 'upcoming' | 'ended';

const pad = (n: number) => String(n).padStart(2, '0');

/** 场次状态：与抢券 API 保持一致（左闭右开） */
function getSessionState(session: Session | undefined, minutes: number): SessionState {
  if (!session || !session.is_active) return 'ended';
  const [sh, sm] = session.start_time.split(':').map(Number);
  const [eh, em] = session.end_time.split(':').map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (minutes >= start && minutes < end) return 'active';
  if (minutes < start) return 'upcoming';
  return 'ended';
}

function formatPrice(price: number) {
  return price.toLocaleString('zh-CN');
}

export default function CouponDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentPassword, setPaymentPassword] = useState("");
  const [grabbing, setGrabbing] = useState(false);
  const [msg, setMsg] = useState("");
  const [grabSuccess, setGrabSuccess] = useState(false);
  const [cartAdding, setCartAdding] = useState(false);
  const [cartAdded, setCartAdded] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [lastGrab, setLastGrab] = useState<{ quantity: number; total: number } | null>(null);

  const loadCoupon = useCallback(async () => {
    const [couponRes, sessionRes] = await Promise.all([
      fetch(`/api/coupons?id=${id}`),
      fetch('/api/sessions'),
    ]);
    if (couponRes.ok) {
      const data = await couponRes.json();
      if (data.coupons && data.coupons.length > 0) setCoupon(data.coupons[0]);
    }
    if (sessionRes.ok) {
      const data = await sessionRes.json();
      setSessions(data.sessions || []);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { loadCoupon(); }, [loadCoupon]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const minutes = getBeijingMinutes(new Date(now));
  const sortedSessions = [...sessions].sort((a, b) => a.start_time.localeCompare(b.start_time));
  const couponSession = sortedSessions.find((s) => s.id === coupon?.session_id);
  const activeSession = sortedSessions.find((s) => getSessionState(s, minutes) === 'active');
  const nextSession = sortedSessions.find((s) => getSessionState(s, minutes) === 'upcoming');

  /**
   * 场次是全局时间窗口：只要当前有开放场次，券即可抢购；
   * 没有开放场次时，按「下一场」显示即将开始，否则已结束。
   */
  const displaySession = activeSession || nextSession || null;
  const sessionState: SessionState = activeSession ? 'active' : nextSession ? 'upcoming' : 'ended';

  /** 场次倒计时（到当前场次结束 / 下一场开始） */
  const sessionCountdown = (() => {
    if (!displaySession) return null;
    const [sh, sm] = displaySession.start_time.split(':').map(Number);
    const [eh, em] = displaySession.end_time.split(':').map(Number);
    const start = sh * 60 + sm;
    const end = eh * 60 + em;
    const target = sessionState === 'active' ? end : sessionState === 'upcoming' ? start : null;
    if (target === null) return null;
    const bt = getBeijingTime(new Date(now));
    const nowSeconds = bt.hours * 3600 + bt.minutes * 60 + bt.seconds;
    const diff = Math.max(0, target * 60 - nowSeconds);
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  })();

  const soldOut = (coupon?.remaining_quantity ?? 0) <= 0;
  const balanceNotEnough = !!user && !!coupon && user.balance < coupon.price;
  const verified = user?.verifyStatus === 'verified';
  const canGrab = !!user && verified && !soldOut && coupon?.is_active !== false && sessionState === 'active' && !balanceNotEnough;
  const affordableCount = coupon && coupon.price > 0 ? Math.floor((user?.balance ?? 0) / coupon.price) : 1;
  const maxQuantity = Math.max(1, Math.min(20, coupon?.remaining_quantity ?? 1, affordableCount || 1));

  const openPaymentModal = () => {
    if (!user) { router.push('/login'); return; }
    if (!verified) { router.push('/profile/settings/verify'); return; }
    if (balanceNotEnough) { setMsg('余额不足，请联系客服充值后再抢券'); return; }
    setMsg('');
    setPaymentPassword('');
    setQuantity(1);
    setShowPaymentModal(true);
  };

  const handleGrab = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!paymentPassword) { setMsg('请输入支付密码'); return; }
    if (paymentPassword.length < 6) { setMsg('支付密码为 6 位'); return; }
    setGrabbing(true);
    setMsg('');
    try {
      const res = await fetch('/api/coupons/grab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponId: id, paymentPassword, quantity }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLastGrab({ quantity, total: Number(coupon?.price || 0) * quantity });
        setGrabSuccess(true);
        setMsg('');
        setShowPaymentModal(false);
        setPaymentPassword('');
        setQuantity(1);
        await Promise.all([refreshUser(), loadCoupon()]);
      } else {
        setMsg(data.error || '抢券失败');
      }
    } catch {
      setMsg('网络错误，请重试');
    } finally {
      setGrabbing(false);
    }
  };

  const handleAddToCart = async () => {
    if (!user) { router.push('/login'); return; }
    setCartAdding(true);
    try {
      const res = await fetch('/api/user/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponId: id, quantity: 1 }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCartAdded(true);
        setTimeout(() => setCartAdded(false), 2000);
      } else {
        setMsg(data.error || '加入购物车失败');
      }
    } catch {
      setMsg('网络错误');
    } finally {
      setCartAdding(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-[var(--surface-2)] text-[13px] text-[var(--ink-4)]">加载中...</div>;
  }
  if (!coupon) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--surface-2)]">
        <CouponIcon className="h-14 w-14 text-[var(--ink-4)]/40" />
        <p className="text-[13px] text-[var(--ink-4)]">抵扣券不存在或已下架</p>
        <button onClick={() => router.push('/')} className="dq-btn dq-btn-outline">返回首页</button>
      </div>
    );
  }

  const stateBadge = soldOut
    ? { text: '已售罄', cls: 'dq-badge dq-badge-gray' }
    : coupon.is_active === false
      ? { text: '已下架', cls: 'dq-badge dq-badge-gray' }
      : sessionState === 'active'
        ? { text: '抢购中', cls: 'dq-badge dq-badge-red' }
        : sessionState === 'upcoming'
          ? { text: '即将开始', cls: 'dq-badge dq-badge-brand' }
          : { text: '已结束', cls: 'dq-badge dq-badge-gray' };

  return (
    <div className="min-h-screen bg-[var(--surface-2)] pb-40 md:pb-10">
      {/* 顶部导航 */}
      <div className="sticky top-0 z-40 border-b border-[var(--hairline)] bg-white/95 backdrop-blur-md">
        <div className="dq-container flex h-[56px] items-center gap-3">
          <button onClick={() => router.back()} className="text-[var(--ink-3)] transition-colors hover:text-[var(--ink)]">
            <ArrowLeftIcon className="h-5 w-5" />
          </button>
          <span className="text-[15px] font-semibold text-[var(--ink)]">抵扣券详情</span>
        </div>
      </div>

      <div className="dq-container py-4 md:py-6">
        <div className="md:flex md:gap-6">
          {/* 券图 */}
          <div className="md:w-1/2 md:flex-shrink-0">
            <div className="dq-card overflow-hidden">
              <div className="relative aspect-square overflow-hidden bg-[var(--surface-3)]">
                {coupon.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coupon.image_url} alt={coupon.name} className="h-full w-full object-contain" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[var(--brand-soft)]">
                    <CouponIcon className="h-20 w-20 text-[var(--brand)]/30" />
                  </div>
                )}
                <span className={`absolute right-3 top-3 ${stateBadge.cls}`}>{stateBadge.text}</span>
                <span className="absolute bottom-3 left-3 rounded-full bg-[#FE2C55]/90 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">已抢 999+</span>
              </div>
            </div>
          </div>

          {/* 右侧信息 */}
          <div className="mt-4 space-y-3 md:mt-0 md:w-1/2">
            {/* 名称 + 价格 */}
            <div className="dq-card p-4 md:p-5">
              <h1 className="text-lg font-semibold text-[var(--ink)] md:text-xl">{coupon.name}</h1>
              {coupon.description && <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">{coupon.description}</p>}
              <div className="mt-4 flex items-end justify-between border-t border-[var(--hairline)] pt-4">
                <div>
                  <div className="text-xs text-[var(--ink-4)]">面值</div>
                  <div className="dq-price text-3xl leading-none">¥{formatPrice(coupon.price)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[var(--ink-4)]">需支付</div>
                  <div className="text-lg font-semibold tabular-nums text-[var(--ink)]">¥{formatPrice(coupon.price)}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3 text-xs text-[var(--ink-4)]">
                <span className="font-medium text-[var(--price)]">库存 99+</span>
                <span className="h-3 w-px bg-[var(--hairline)]" />
                <span>已抢 999+</span>
                <span className="h-3 w-px bg-[var(--hairline)]" />
                <span>余额充足可抢多张</span>
              </div>
            </div>

            {/* 本券场次 */}
            <div className="dq-card p-4 md:p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="dq-card-title flex items-center gap-1.5">
                  <ClockIcon className="h-4 w-4 text-[var(--brand)]" />
                  抢购场次
                </span>
                {sessionCountdown && (sessionState === 'active' || sessionState === 'upcoming') && (
                  <span className="flex items-center gap-1.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--brand)]">
                    {displaySession && <span className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-normal">{displaySession.name}</span>}
                    {sessionState === 'active' ? '距结束 ' : '距开始 '}{sessionCountdown}
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {sortedSessions.map((s) => {
                  const state = getSessionState(s, minutes);
                  const isCouponSession = s.id === coupon.session_id;
                  const isActive = state === 'active';
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between rounded-lg px-3 py-2.5 ${
                        isActive ? 'border border-[var(--brand)]/35 bg-[var(--brand-soft)]' : 'bg-[var(--surface-3)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-[var(--brand-2)]' : state === 'upcoming' ? 'bg-[#FFB020]' : 'bg-[#C9CFD8]'}`} />
                        <span className={`text-[13px] font-medium ${isActive ? 'text-[var(--brand)]' : 'text-[var(--ink)]'}`}>{s.name}</span>
                        <span className="text-xs text-[var(--ink-4)]">{s.start_time}-{s.end_time}</span>
                        {isCouponSession && <span className="dq-badge dq-badge-brand">推荐场次</span>}
                      </div>
                      <span className={`text-xs ${isActive ? 'font-medium text-[var(--brand)]' : 'text-[var(--ink-4)]'}`}>
                        {isActive ? '抢购中' : state === 'upcoming' ? '即将开始' : '已结束'}
                      </span>
                    </div>
                  );
                })}
                {sortedSessions.length === 0 && <p className="text-xs text-[var(--ink-4)]">暂未配置抢购场次</p>}
                <p className="pt-1 text-[11px] text-[var(--ink-4)]">券可在任意开放场次抢购，先到先得</p>
              </div>
            </div>

            {/* 抢购须知 */}
            <div className="dq-card p-4 md:p-5">
              <div className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                <ShieldIcon className="h-4 w-4 text-[var(--brand)]" />
                抢购须知
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--ink-3)]">
                <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>需完成实名认证并设置支付密码后才能参与抢购</li>
                <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>使用账户余额支付，抢购成功后可在「我的订单」查看</li>
                <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>同一账号可抢多张，余额充足即可重复抢购，先到先得</li>
                <li className="flex gap-2"><span className="text-[var(--brand)]">·</span>如需回兑，请在「快捷回兑」中提交，审核通过后返还</li>
              </ul>
            </div>

            {/* 成功 */}
            {grabSuccess && (
              <div className="dq-card border-[#22CEE0]/40 bg-[#F2FAFA] p-5 text-center">
                <CheckCircleIcon className="mx-auto mb-2 h-11 w-11 text-[#22CEE0]" />
                <p className="text-base font-semibold text-[var(--ink)]">抢券成功！</p>
                <p className="mt-1 text-[13px] text-[var(--ink-3)]">
                  已支付 ¥{formatPrice(lastGrab?.total ?? coupon.price * quantity)}，共 {lastGrab?.quantity ?? quantity} 张，请前往订单查看
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <button onClick={() => router.push('/profile/order')} className="dq-btn dq-btn-primary">查看订单</button>
                  <button onClick={() => router.push('/')} className="dq-btn dq-btn-outline">继续逛逛</button>
                </div>
              </div>
            )}

            {/* 提示 */}
            {msg && !grabSuccess && (
              <div className="rounded-lg border border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] px-3 py-2.5 text-center text-[13px] text-[var(--price)]">{msg}</div>
            )}
          </div>
        </div>
      </div>

      {/* 底部操作栏 */}
      <div className="fixed bottom-14 left-0 right-0 z-40 border-t border-[var(--hairline)] bg-white p-3 md:relative md:bottom-auto md:mt-4 md:rounded-xl md:border md:p-4">
        <div className="dq-container flex items-center gap-3">
          <div className="flex-1">
            <span className="text-[11px] text-[var(--ink-4)]">需支付</span>
            <div className="text-xl font-bold tabular-nums text-[var(--price)]">¥{formatPrice(coupon.price)}</div>
            {user && (
              <div className="text-[11px] text-[var(--ink-4)]">
                余额 ¥{formatPrice(user.balance)}
                {balanceNotEnough && <span className="ml-1 text-[var(--price)]">（不足）</span>}
              </div>
            )}
          </div>

          {!user ? (
            <button onClick={() => router.push('/login')} className="dq-btn dq-btn-primary dq-btn-lg">登录抢购</button>
          ) : !verified ? (
            <button onClick={() => router.push('/profile/settings/verify')} className="dq-btn dq-btn-outline dq-btn-lg">去实名认证</button>
          ) : grabSuccess ? (
            <button onClick={() => router.push('/profile/order')} className="dq-btn dq-btn-primary dq-btn-lg">查看订单</button>
          ) : soldOut ? (
            <button disabled className="dq-btn dq-btn-lg bg-[var(--ink-4)] text-white">已抢光</button>
          ) : sessionState !== 'active' ? (
            <div className="text-right">
              <button disabled className="dq-btn dq-btn-lg bg-[var(--brand)]/40 text-white">
                {sessionState === 'upcoming' ? '未到抢购时间' : '本场已结束'}
              </button>
              {nextSession && (
                <div className="mt-1 text-[11px] text-[var(--ink-4)]">{nextSession.name} {nextSession.start_time} 开始</div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={handleAddToCart}
                disabled={cartAdding || cartAdded}
                className={`dq-btn dq-btn-lg ${cartAdded ? 'bg-[#22CEE0]/10 text-[#0E8F9C]' : 'dq-btn-outline'}`}
              >
                {cartAdding ? '加入中...' : cartAdded ? '已加入' : '加入购物车'}
              </button>
              <button onClick={openPaymentModal} className="dq-btn dq-btn-danger dq-btn-lg">
                立即抢购
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 支付弹窗 */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(22,24,35,0.5)] md:items-center" onClick={() => { if (!grabbing) { setShowPaymentModal(false); setPaymentPassword(''); setMsg(''); } }}>
          <div className="w-full rounded-t-2xl bg-white p-6 md:max-w-md md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--ink)]">确认抢购</h3>
              <button
                onClick={() => { if (!grabbing) { setShowPaymentModal(false); setPaymentPassword(''); setMsg(''); } }}
                disabled={grabbing}
                className="text-[var(--ink-4)] transition-colors hover:text-[var(--ink)] disabled:opacity-40"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-[var(--hairline)] bg-[var(--surface-3)] p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-soft)]">
                  <CreditCardIcon className="h-6 w-6 text-[var(--brand)]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[var(--ink)]">{coupon.name}</div>
                  <div className="mt-0.5 text-xs text-[var(--ink-4)]">面值 ¥{formatPrice(coupon.price)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[var(--ink-4)]">单价</div>
                  <div className="text-xl font-bold tabular-nums text-[var(--price)]">¥{formatPrice(coupon.price)}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--hairline)] pt-2.5 text-xs text-[var(--ink-4)]">
                <span>场次：{couponSession?.name || activeSession?.name || '-'}（{couponSession?.start_time}-{couponSession?.end_time}）</span>
                <span>余额 ¥{formatPrice(user?.balance ?? 0)}</span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--hairline)] pt-3">
                <span className="text-[13px] text-[var(--ink-2)]">抢购数量</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                    disabled={quantity <= 1 || grabbing}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hairline)] text-lg text-[var(--ink-2)] transition-colors hover:border-[var(--brand)]/40 disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="w-10 text-center text-[15px] font-semibold tabular-nums text-[var(--ink)]">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((n) => Math.min(maxQuantity, n + 1))}
                    disabled={quantity >= maxQuantity || grabbing}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hairline)] text-lg text-[var(--ink-2)] transition-colors hover:border-[var(--brand)]/40 disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[12px] text-[var(--ink-4)]">
                <span>单价 ¥{formatPrice(coupon.price)} · 最多可抢 {maxQuantity} 张</span>
                <span>合计 <span className="text-[15px] font-bold tabular-nums text-[var(--price)]">¥{formatPrice(coupon.price * quantity)}</span></span>
              </div>
            </div>

            <form onSubmit={handleGrab}>
              <label htmlFor="pay-password" className="dq-label flex items-center gap-1">
                <LockIcon className="h-4 w-4 text-[var(--ink-4)]" />
                支付密码
              </label>
              <input
                id="pay-password"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={paymentPassword}
                onChange={(e) => { setPaymentPassword(e.target.value.replace(/\D/g, '')); setMsg(''); }}
                placeholder="请输入 6 位支付密码"
                autoFocus
                className={`dq-input mt-2 text-center text-xl tracking-[0.5em] ${msg ? 'border-[#FE2C55]' : ''}`}
                aria-invalid={!!msg}
              />
              {msg && (
                <div role="alert" className="mt-2 rounded-lg border border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] px-3 py-2 text-[12.5px] text-[#FE2C55]">
                  {msg}
                </div>
              )}
              <button type="submit" disabled={grabbing || paymentPassword.length < 6} className="dq-btn dq-btn-danger dq-btn-lg mt-4 w-full">
                {grabbing ? '抢购中...' : `确认支付 ¥${formatPrice(coupon.price * quantity)}`}
              </button>
              <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-[var(--ink-4)]">
                <InfoIcon className="h-3 w-3" />
                抢购成功后不可撤销，请确认场次与金额
              </p>
            </form>
          </div>
        </div>
      )}

      <Footer />
      <BottomNav active="mall" />
    </div>
  );
}
