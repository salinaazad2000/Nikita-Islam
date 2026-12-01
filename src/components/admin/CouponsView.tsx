import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, X, TicketPercent } from 'lucide-react';
import { apiRequest, formatBDT, formatShortDate } from '../../lib/api';
import { CouponRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

export const CouponsView: React.FC = () => {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRecord | null>(null);

  const [code, setCode] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('15');
  const [minPurchaseAmount, setMinPurchaseAmount] = useState('5000');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('4000');
  const [usageLimit, setUsageLimit] = useState('200');
  const [perCustomerLimit, setPerCustomerLimit] = useState('1');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return d.toISOString().slice(0, 10);
  });
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await apiRequest<CouponRecord[]>('/api/coupons');
      setCoupons(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load coupons');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const openModal = (c?: CouponRecord) => {
    if (c) {
      setEditing(c);
      setCode(c.code);
      setCampaignName(c.campaignName);
      setDiscountType(c.discountType);
      setDiscountValue(String(c.discountValue));
      setMinPurchaseAmount(String(c.minPurchaseAmount));
      setMaxDiscountAmount(c.maxDiscountAmount !== null ? String(c.maxDiscountAmount) : '');
      setUsageLimit(String(c.usageLimit));
      setPerCustomerLimit(String(c.perCustomerLimit));
      setStartDate(new Date(c.startDate).toISOString().slice(0, 10));
      setExpiryDate(new Date(c.expiryDate).toISOString().slice(0, 10));
      setIsActive(c.isActive);
    } else {
      setEditing(null);
      setCode('');
      setCampaignName('');
      setDiscountType('percentage');
      setDiscountValue('15');
      setMinPurchaseAmount('5000');
      setMaxDiscountAmount('3000');
      setUsageLimit('100');
      setPerCustomerLimit('1');
      setStartDate(new Date().toISOString().slice(0, 10));
      const d = new Date();
      d.setDate(d.getDate() + 45);
      setExpiryDate(d.toISOString().slice(0, 10));
      setIsActive(true);
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        code: code.trim().toUpperCase(),
        campaignName: campaignName.trim(),
        discountType,
        discountValue: Number(discountValue),
        minPurchaseAmount: Number(minPurchaseAmount),
        maxDiscountAmount: maxDiscountAmount.trim() ? Number(maxDiscountAmount) : null,
        usageLimit: Number(usageLimit),
        perCustomerLimit: Number(perCustomerLimit),
        startDate,
        expiryDate,
        isActive,
      };
      if (editing) {
        await apiRequest(`/api/coupons/${editing.id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/api/coupons', { method: 'POST', body });
      }
      setModalOpen(false);
      await loadCoupons();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/coupons/${id}`, { method: 'DELETE' });
      await loadCoupons();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete coupon');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#26112C]">
            Coupons & Promotional Campaigns
          </h2>
          <p className="text-xs text-[#6B5475]">
            Validated server-side at checkout on the live NIKITA storefront.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg nikita-royal-gradient text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#E6C775]" />
          Create Coupon
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                <th className="px-5 py-3.5 font-semibold">Code & Campaign</th>
                <th className="px-4 py-3.5 font-semibold">Discount</th>
                <th className="px-4 py-3.5 font-semibold">Constraints</th>
                <th className="px-4 py-3.5 font-semibold">Validity</th>
                <th className="px-4 py-3.5 font-semibold text-center">Usage</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECF8] text-xs">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF7FC]/75 transition">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <TicketPercent className="w-4 h-4 text-[#C9A24D] shrink-0" />
                      <div>
                        <p className="font-mono font-bold text-[#9D174D]">{c.code}</p>
                        <p className="text-[11px] text-[#6B5475]">{c.campaignName}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono font-semibold text-[#26112C]">
                    {c.discountType === 'percentage'
                      ? `${c.discountValue}% OFF`
                      : `${formatBDT(c.discountValue)} OFF`}
                  </td>
                  <td className="px-4 py-3.5 text-[#594364]">
                    <p>Min: {formatBDT(c.minPurchaseAmount)}</p>
                    {c.maxDiscountAmount && (
                      <p className="text-[11px] text-[#8C6D9B]">
                        Max cap: {formatBDT(c.maxDiscountAmount)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-[#594364] whitespace-nowrap">
                    {formatShortDate(c.startDate)} → {formatShortDate(c.expiryDate)}
                  </td>
                  <td className="px-4 py-3.5 text-center font-mono">
                    {c.usedCount} / {c.usageLimit}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge value={c.isActive ? 'active' : 'inactive'} />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openModal(c)}
                        className="p-1.5 rounded-lg text-[#594364] hover:bg-[#F6F0FA] hover:text-[#9D174D] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className="p-1.5 rounded-lg text-[#594364] hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && coupons.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[#8C6D9B]">
                    No promotional coupons configured.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/55 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                {editing ? 'Edit Coupon' : 'Create Promotional Coupon'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Coupon Code *</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="NIKITA20"
                    className="w-full px-3 py-2 font-mono uppercase border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Campaign Name *</label>
                  <input
                    type="text"
                    required
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="Festive Couture Offer"
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (BDT)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Discount Value *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Min Purchase (BDT)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minPurchaseAmount}
                    onChange={(e) => setMinPurchaseAmount(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Max Discount Cap (BDT)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Usage Limit</label>
                  <input
                    type="number"
                    min={1}
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Per Customer Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={perCustomerLimit}
                    onChange={(e) => setPerCustomerLimit(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-semibold text-[#3B0D44] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#9D174D] w-4 h-4"
                />
                Coupon is active for customer checkout
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E8DCF2] font-semibold text-[#594364] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
