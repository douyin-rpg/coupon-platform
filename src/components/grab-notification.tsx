'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';

interface GrabRecord {
  username: string;
  couponName: string;
  time: string;
}

interface GrabNotificationProps {
  /** 是否处于抢券时间内 */
  isActive: boolean;
  /** 兜底券名（接口无数据时随机使用） */
  couponNames?: string[];
}

/** 真实感账户名：手机号掩码 / 昵称 混合 */
const RANDOM_ACCOUNTS = [
  () => `1${[3, 5, 7, 8, 9][Math.floor(Math.random() * 5)]}${Math.floor(Math.random() * 10)}****${String(Math.floor(1000 + Math.random() * 9000))}`,
  () => `${['138', '159', '186', '137', '188', '135', '150', '177', '189', '133'][Math.floor(Math.random() * 10)]}****${String(Math.floor(1000 + Math.random() * 9000))}`,
  () => `用户${String(Math.floor(1000 + Math.random() * 9000))}`,
  () => `小*${['鱼', '雨', '宇', '琳', '雪', '阳', '晨', '悦'][Math.floor(Math.random() * 8)]}`,
  () => `阿*${['强', '杰', '敏', '涛', '丽', '磊', '静', '鹏'][Math.floor(Math.random() * 8)]}`,
  () => `抖音用户_${String(Math.floor(1000 + Math.random() * 9000))}`,
  () => `wx_${Math.random().toString(36).slice(2, 6)}${Math.floor(10 + Math.random() * 89)}`,
];

const RANDOM_TIMES = ['刚刚', '1 分钟前', '2 分钟前', '3 分钟前'];
const DEFAULT_COUPONS = ['抖音1,000元无门槛优惠券', '抖音5,000元无门槛优惠券', '抖音10,000元无门槛优惠券', '抖音50,000元无门槛优惠券'];

function buildRandomRecords(couponNames: string[]): GrabRecord[] {
  const names = couponNames.length > 0 ? couponNames : DEFAULT_COUPONS;
  const seen = new Set<string>();
  const records: GrabRecord[] = [];
  let guard = 0;
  while (records.length < 8 && guard < 60) {
    guard += 1;
    const username = RANDOM_ACCOUNTS[Math.floor(Math.random() * RANDOM_ACCOUNTS.length)]();
    if (seen.has(username)) continue;
    seen.add(username);
    records.push({
      username,
      couponName: names[Math.floor(Math.random() * names.length)],
      time: RANDOM_TIMES[Math.floor(Math.random() * RANDOM_TIMES.length)],
    });
  }
  return records;
}

/** 抢券时段「已抢轮播提示」：随机展示 真实感账户 已抢 某券 */
export default function GrabNotification({ isActive, couponNames = [] }: GrabNotificationProps) {
  const [records, setRecords] = useState<GrabRecord[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [animating, setAnimating] = useState(false);

  const loadRecords = useCallback(async () => {
    // 优先使用后端真实抢购记录（过滤掉形如 u***1 的脱敏占位数据）
    try {
      const res = await fetch('/api/coupons/recent-grabs');
      const data = await res.json();
      const list = (data.records || data.grabs || []) as Array<Record<string, unknown>>;
      const mapped = list
        .map((item) => ({
          username: String(item.username ?? item.user_name ?? ''),
          couponName: String(item.couponName ?? item.coupon_name ?? ''),
          time: String(item.time ?? '刚刚'),
        }))
        .filter((item) => item.username.length >= 6 && !/^u\*+\d+$/i.test(item.username) && item.couponName);
      if (mapped.length >= 3) {
        setRecords([...mapped].sort(() => Math.random() - 0.5));
        return;
      }
    } catch {
      // 接口失败时走本地随机
    }
    setRecords(buildRandomRecords(couponNames));
  }, [couponNames]);

  useEffect(() => {
    if (!isActive) {
      setVisible(false);
      return;
    }
    loadRecords();
    const startTimer = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(startTimer);
  }, [isActive, loadRecords]);

  // 随机间隔轮播（2.4s - 4.2s），每次随机取一条不同的记录
  useEffect(() => {
    if (!visible || records.length <= 1) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setAnimating(true);
      setTimeout(() => {
        setCurrentIndex((prev) => {
          let next = prev;
          let guard = 0;
          while (next === prev && guard < 10) {
            next = Math.floor(Math.random() * records.length);
            guard += 1;
          }
          return next;
        });
        setAnimating(false);
      }, 300);
      timer = setTimeout(tick, 2400 + Math.random() * 1800);
    };
    timer = setTimeout(tick, 2400 + Math.random() * 1800);
    return () => clearTimeout(timer);
  }, [visible, records.length]);

  const record = useMemo(() => records[currentIndex], [records, currentIndex]);

  if (!isActive || !record) return null;

  return (
    <div className="pointer-events-none fixed bottom-24 left-4 z-40 md:bottom-8">
      <div
        className={`flex items-center gap-2.5 rounded-full border border-[var(--hairline)] bg-white/95 py-1 pl-1.5 pr-4 shadow-[0_8px_24px_rgba(22,24,35,0.12)] backdrop-blur-md transition-all duration-300 ${
          animating ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: 'var(--brand-grad)' }}>
          {record.username.replace(/[^0-9A-Za-z\u4e00-\u9fa5]/g, '').slice(0, 1) || '用'}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[12px] font-medium text-[var(--ink)]">
            {record.username}
            <span className="ml-1 font-normal text-[var(--ink-3)]">已抢</span>
            <span className="ml-1 text-[11px] font-normal text-[var(--ink-4)]">{record.time}</span>
          </span>
          <span className="max-w-[240px] truncate text-[11px] text-[var(--ink-4)]">{record.couponName}</span>
        </span>
      </div>
    </div>
  );
}
