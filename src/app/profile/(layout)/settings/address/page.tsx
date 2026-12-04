'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { AlertIcon, CheckIcon, MapPinIcon, PlusIcon, PlusMarkIcon, TrashIcon } from '@/components/icons';
import { PageHeader, ProfileContent, SectionCard, TipCard, FaqCard, SupportEntry } from '@/components/profile/ui';

interface Address {
  id: string;
  name: string;
  phone: string;
  province: string;
  city: string;
  district: string;
  detail: string;
  is_default: boolean;
}

export default function AddressPage() {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', province: '', city: '', district: '', detail: '' });
  const [isDefault, setIsDefault] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchAddresses = () => {
    if (!user) return;
    fetch('/api/user/addresses').then((r) => r.json()).then((d) => setAddresses(d.addresses || [])).catch(() => {});
  };
  useEffect(fetchAddresses, [user]);

  const handleAdd = async () => {
    setMessage(null);
    if (!form.name || !form.phone || !form.detail) {
      setMessage({ type: 'error', text: '请填写收货人、手机号与详细地址' });
      return;
    }
    if (!/^1\d{10}$/.test(form.phone)) {
      setMessage({ type: 'error', text: '请输入正确的 11 位手机号' });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/user/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, isDefault }),
      });
      const data = await res.json();
      if (data.error) { setMessage({ type: 'error', text: data.error }); return; }
      setMessage({ type: 'success', text: '收货地址已保存' });
      setShowForm(false);
      setForm({ name: '', phone: '', province: '', city: '', district: '', detail: '' });
      setIsDefault(false);
      fetchAddresses();
    } catch {
      setMessage({ type: 'error', text: '操作失败，请重试' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除该收货地址吗？')) return;
    try {
      await fetch('/api/user/addresses', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      fetchAddresses();
    } catch {
      setMessage({ type: 'error', text: '删除失败，请重试' });
    }
  };

  const aside = (
    <>
      <TipCard
        items={[
          '收货地址用于实物商品发货，请填写真实有效信息',
          '可设置一个默认地址，下单时优先使用',
          '手机号用于物流联系，请确保可正常接听',
        ]}
      />
      <FaqCard
        items={[
          { q: '地址填错了怎么办？', a: '删除后重新新增即可；已发货订单请联系客服处理。' },
          { q: '可以保存多个地址吗？', a: '可以，下单时可在地址列表中选择。' },
        ]}
      />
      <SupportEntry />
    </>
  );

  return (
    <div>
      <PageHeader
        breadcrumb={[
          { label: '个人中心', href: '/profile' },
          { label: '账户设置', href: '/profile/settings/info' },
          { label: '收货地址' },
        ]}
        title="收货地址"
        description="管理实物商品的收货信息，默认地址将优先用于发货"
        actions={
          <button onClick={() => { setShowForm(!showForm); setMessage(null); }} className="dq-btn dq-btn-primary dq-btn-sm">
            <PlusIcon className="h-4 w-4" />
            {showForm ? '取消新增' : '新增地址'}
          </button>
        }
      />

      <ProfileContent aside={aside}>
        {showForm && (
          <SectionCard
            icon={<MapPinIcon className="h-4 w-4" />}
            title="新增收货地址"
            description="请填写完整的收货人、联系方式与地址信息"
            footer={
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button onClick={() => { setShowForm(false); setMessage(null); }} className="dq-btn dq-btn-outline">取消</button>
                <button onClick={handleAdd} disabled={loading} className="dq-btn dq-btn-primary sm:min-w-[120px]">
                  {loading ? '保存中...' : '保存地址'}
                </button>
              </div>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="address-name" className="dq-label">收货人</label>
                <input id="address-name" type="text" placeholder="请输入收货人姓名" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} className="dq-input mt-1.5" />
              </div>
              <div>
                <label htmlFor="address-phone" className="dq-label">手机号</label>
                <input id="address-phone" type="text" inputMode="numeric" maxLength={11} placeholder="请输入 11 位手机号" value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} className="dq-input mt-1.5 tabular-nums" />
              </div>
              <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                <div>
                  <label htmlFor="address-province" className="dq-label">省</label>
                  <input id="address-province" type="text" placeholder="省" value={form.province}
                    onChange={(e) => setForm({ ...form, province: e.target.value })} className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="address-city" className="dq-label">市</label>
                  <input id="address-city" type="text" placeholder="市" value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })} className="dq-input mt-1.5" />
                </div>
                <div>
                  <label htmlFor="address-district" className="dq-label">区</label>
                  <input id="address-district" type="text" placeholder="区" value={form.district}
                    onChange={(e) => setForm({ ...form, district: e.target.value })} className="dq-input mt-1.5" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="address-detail" className="dq-label">详细地址</label>
                <input id="address-detail" type="text" placeholder="请输入街道、门牌号等详细地址" value={form.detail}
                  onChange={(e) => setForm({ ...form, detail: e.target.value })} className="dq-input mt-1.5" />
              </div>
              <label className="flex items-center gap-2 text-[13px] text-[var(--ink-2)] sm:col-span-2">
                <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--brand)]" />
                设为默认地址
              </label>
            </div>

            {message && (
              <div className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] ${message.type === 'success' ? 'border-[#22CEE0]/30 bg-[#22CEE0]/5 text-[#0B7F8C]' : 'border-[rgba(254,44,85,0.28)] bg-[rgba(254,44,85,0.08)] text-[#FE2C55]'}`}>
                {message.type === 'success' ? <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />}
                {message.text}
              </div>
            )}
          </SectionCard>
        )}

        {addresses.length === 0 ? (
          <section className="dq-card flex flex-col items-center justify-center px-6 py-14">
            <div className="relative mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[var(--brand-soft)] to-white ring-1 ring-[var(--hairline)]">
              <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand)] text-white shadow-sm">
                <PlusMarkIcon className="h-3.5 w-3.5" />
              </span>
              <MapPinIcon className="h-9 w-9 text-[var(--brand)]" />
            </div>
            <p className="mt-4 text-[14px] font-medium text-[var(--ink)]">暂无收货地址</p>
            <p className="mt-1 text-[12px] text-[var(--ink-4)]">添加收货地址后，实物商品可正常发货</p>
            <button onClick={() => setShowForm(true)} className="dq-btn dq-btn-primary dq-btn-sm mt-4">
              <PlusIcon className="h-4 w-4" />
              新增地址
            </button>
          </section>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {addresses.map((a) => (
              <div key={a.id} className="dq-card dq-card-hover flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                      <MapPinIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-[var(--ink)]">{a.name}</span>
                      <span className="mt-0.5 block text-[12px] tabular-nums text-[var(--ink-4)]">{a.phone}</span>
                    </div>
                  </div>
                  {a.is_default && <span className="dq-badge dq-badge-brand shrink-0">默认</span>}
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-2)]">
                  {[a.province, a.city, a.district, a.detail].filter(Boolean).join(' ')}
                </p>
                <div className="mt-3 flex justify-end border-t border-[var(--hairline)] pt-3">
                  <button onClick={() => handleDelete(a.id)} className="dq-btn dq-btn-ghost dq-btn-sm text-[var(--price)]">
                    <TrashIcon className="h-3.5 w-3.5" />
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ProfileContent>
    </div>
  );
}
