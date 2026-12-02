'use client';

import { useState } from 'react';

const DEFAULT_AVATAR = '/images/default-avatar.svg';

/**
 * 统一用户头像：
 * - 有自定义头像显示图片
 * - 无头像显示默认头像（渐变人像）
 * - 图片加载失败时回退为「用户名首字母」渐变头像
 */
export default function UserAvatar({
  avatar,
  username,
  size = 40,
  className = '',
  rounded = 'full',
}: {
  avatar?: string | null;
  username?: string | null;
  size?: number;
  className?: string;
  rounded?: 'full' | 'xl';
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = avatar || DEFAULT_AVATAR;
  const failed = failedSrc === src;
  const radius = rounded === 'full' ? '9999px' : '16px';
  const style = { width: size, height: size, borderRadius: radius };

  if (!failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={username ? `${username} 的头像` : '用户头像'}
        style={style}
        className={`shrink-0 object-cover ring-1 ring-black/5 ${className}`}
        loading="lazy"
        onError={() => setFailedSrc(src)}
      />
    );
  }

  const initial = (username || '?').slice(0, 1).toUpperCase();
  return (
    <span
      style={{ ...style, background: 'var(--brand-grad)', fontSize: Math.round(size * 0.38) }}
      className={`flex shrink-0 items-center justify-center font-semibold text-white ${className}`}
    >
      {initial}
    </span>
  );
}
