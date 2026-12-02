'use client';

import { useState, useEffect } from 'react';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/admin/settings');
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (data.success) {
        setMessage('保存成功');
        setTimeout(() => setMessage(''), 2000);
      } else {
        setMessage(data.error || '保存失败');
      }
    } catch {
      setMessage('保存失败');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="admin-page py-16 text-center text-[13px] text-[var(--ink-4)]">加载中...</div>;
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">系统设置</h1>
          <p className="admin-page-sub">配置提现费率、客服入口、邀请码与页脚信息</p>
        </div>
      </div>

      <div className="dq-card max-w-4xl p-6">
        <div className="space-y-7">
          {/* 提现设置 */}
          <div>
            <h2 className="mb-4 text-[15px] font-semibold text-[var(--ink)]">提现设置</h2>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-[13px] text-[var(--ink-2)]">提现手续费率（%）</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={settings.withdraw_fee_rate || '1'}
                    onChange={e => setSettings({ ...settings, withdraw_fee_rate: e.target.value })}
                    className="w-40"
                    placeholder="1"
                  />
                  <span className="text-[13px] text-[var(--ink-3)]">%</span>
                </div>
                <p className="mt-2 text-xs text-[var(--ink-4)]">用户提现时按此比例收取手续费（如填 1，表示每笔提现收取 1%）。手续费从提现金额中扣除，实际到账 = 提现金额 - 手续费。</p>
              </div>
            </div>
          </div>

          {/* 客服设置 */}
          <div className="border-t border-[var(--hairline)] pt-6">
            <h2 className="mb-4 text-[15px] font-semibold text-[var(--ink)]">客服设置</h2>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-[13px] text-[var(--ink-2)]">客服链接</label>
                <input
                  type="text"
                  value={settings.customer_service_url || ''}
                  onChange={e => setSettings({ ...settings, customer_service_url: e.target.value })}
                  placeholder="https://example.com/customer-service"
                  className="w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] text-[var(--ink-2)]">客服按钮文字</label>
                <input
                  type="text"
                  value={settings.customer_service_text || ''}
                  onChange={e => setSettings({ ...settings, customer_service_text: e.target.value })}
                  placeholder="在线客服"
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* 邀请码设置 */}
          <div className="border-t border-[var(--hairline)] pt-6">
            <h2 className="mb-4 text-[15px] font-semibold text-[var(--ink)]">邀请码设置</h2>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <label className="text-[13px] text-[var(--ink-2)]">首次访问需要邀请码</label>
                <button
                  onClick={() => setSettings({ ...settings, invite_code_required: settings.invite_code_required === 'true' ? 'false' : 'true' })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${settings.invite_code_required === 'true' ? 'bg-[var(--brand)]' : 'bg-[#d9dee7]'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.invite_code_required === 'true' ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
                <span className="text-xs text-[var(--ink-4)]">{settings.invite_code_required === 'true' ? '已开启' : '已关闭'}</span>
              </div>
              <p className="text-xs text-[var(--ink-4)]">开启后，用户首次访问平台需输入有效的邀请码（注册码）才能进入</p>
            </div>
          </div>

          {/* 页脚设置 */}
          <div className="border-t border-[var(--hairline)] pt-6">
            <h2 className="mb-4 text-[15px] font-semibold text-[var(--ink)]">页脚设置</h2>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-[13px] text-[var(--ink-2)]">公司信息（显示在页脚底部）</label>
                <input
                  type="text"
                  value={settings.company_info || ''}
                  onChange={e => setSettings({ ...settings, company_info: e.target.value })}
                  placeholder="上海格物致品网络科技有限公司"
                  className="w-full"
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--ink-4)]">
              页脚链接（关联官网/关联平台/联系我们）请在
              <a href="/admin/footer-links" className="text-[var(--brand)] hover:underline">页脚链接管理</a>
              中编辑
            </p>
          </div>

          {/* 保存按钮 */}
          <div className="flex items-center gap-4 border-t border-[var(--hairline)] pt-6">
            <button
              onClick={handleSave}
              disabled={saving}
              className="dq-btn dq-btn-primary"
            >
              {saving ? '保存中...' : '保存设置'}
            </button>
            {message && (
              <span className={`text-[13px] ${message.includes('成功') ? 'text-[var(--brand)]' : 'text-[var(--price)]'}`}>
                {message}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
