import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/auth-context';
import IntroAnimation from '@/components/intro-animation';
import { InviteGuard } from '@/components/invite-guard';
import AutoReloadOnStale from '@/components/auto-reload-on-stale';

export const metadata: Metadata = {
  title: '惠抢券 - 抵扣券抢购平台',
  description: '限时抢购抵扣券，快速回兑',
};

// 移动端禁止页面缩放（避免输入框聚焦时自动放大）
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="font-sans antialiased bg-gray-50 text-gray-900 min-h-screen">
        <AuthProvider>
          <InviteGuard>
            <AutoReloadOnStale />
            <IntroAnimation />
            {children}
          </InviteGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
