import React, { useCallback, useEffect, useState } from 'react';
import { Save, Upload, CheckCircle2 } from 'lucide-react';
import { apiRequest, uploadProductImages } from '../../lib/api';
import { WebsiteSettingsRecord } from '../../types/admin';

export const SettingsView: React.FC = () => {
  const [form, setForm] = useState<WebsiteSettingsRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'logo' | 'banner' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<WebsiteSettingsRecord>('/api/settings');
      setForm(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load website settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleUploadAsset = async (
    field: 'logo' | 'banner',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!e.target.files || e.target.files.length === 0 || !form) return;
    setUploadingField(field);
    setError(null);
    try {
      const urls = await uploadProductImages([e.target.files[0]]);
      if (urls[0]) {
        setForm({
          ...form,
          brandLogoUrl: field === 'logo' ? urls[0] : form.brandLogoUrl,
          homepageBannerImageUrl: field === 'banner' ? urls[0] : form.homepageBannerImageUrl,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: {
          websiteName: form.websiteName,
          tagline: form.tagline,
          brandLogoUrl: form.brandLogoUrl,
          homepageBannerTitle: form.homepageBannerTitle,
          homepageBannerSubtitle: form.homepageBannerSubtitle,
          homepageBannerImageUrl: form.homepageBannerImageUrl,
          businessEmail: form.businessEmail,
          phoneNumber: form.phoneNumber,
          contactAddress: form.contactAddress,
          facebookUrl: form.facebookUrl,
          instagramUrl: form.instagramUrl,
          whatsappNumber: form.whatsappNumber,
          shippingChargeDhaka: Number(form.shippingChargeDhaka),
          shippingChargeOutside: Number(form.shippingChargeOutside),
          freeShippingThreshold: Number(form.freeShippingThreshold),
          lowStockDefaultThreshold: Number(form.lowStockDefaultThreshold),
          returnPolicy: form.returnPolicy,
          refundPolicy: form.refundPolicy,
          privacyPolicy: form.privacyPolicy,
          termsAndConditions: form.termsAndConditions,
        },
      });
      setSavedMsg('Website settings saved and synced live to the NIKITA storefront.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save website settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) {
    return (
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-10 text-center text-xs text-[#8C6D9B]">
        {error || 'Loading NIKITA website settings...'}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 text-xs">
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#26112C]">
            Storefront & Brand Settings
          </h2>
          <p className="text-[#6B5475] mt-0.5">
            Every update here updates the live customer-facing NIKITA storefront immediately.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg nikita-royal-gradient text-white font-semibold hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4 text-[#E6C775]" />
          {saving ? 'Saving Settings...' : 'Save Website Settings'}
        </button>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {savedMsg}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
          {error}
        </div>
      )}

      {/* Brand Identity & Homepage Banner */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-6 space-y-4">
        <h3 className="font-display text-xl font-semibold text-[#26112C] border-b border-[#EFE6F7] pb-2">
          Brand Identity & Homepage Campaign Banner
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Website / Brand Name</label>
            <input
              type="text"
              required
              value={form.websiteName}
              onChange={(e) => setForm({ ...form, websiteName: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Luxury Tagline</label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Homepage Banner Title</label>
            <input
              type="text"
              value={form.homepageBannerTitle}
              onChange={(e) => setForm({ ...form, homepageBannerTitle: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">
              Homepage Banner Subtitle
            </label>
            <input
              type="text"
              value={form.homepageBannerSubtitle}
              onChange={(e) => setForm({ ...form, homepageBannerSubtitle: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[#26112C]">Brand Logo Asset</p>
              <p className="text-[11px] text-[#7A5E87] mt-0.5 truncate max-w-[200px]">
                {form.brandLogoUrl || 'Using NIKITA Gold Monogram'}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E8DCF2] hover:border-[#9D174D] font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#9D174D]" />
              {uploadingField === 'logo' ? 'Uploading...' : 'Upload Logo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleUploadAsset('logo', e)}
                className="hidden"
              />
            </label>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[#26112C]">Homepage Hero Banner Image</p>
              <p className="text-[11px] text-[#7A5E87] mt-0.5 truncate max-w-[200px]">
                {form.homepageBannerImageUrl || 'Default NIKITA Couture Campaign'}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E8DCF2] hover:border-[#9D174D] font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#9D174D]" />
              {uploadingField === 'banner' ? 'Uploading...' : 'Upload Banner'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleUploadAsset('banner', e)}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Contact, Social & Shipping */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-6 space-y-4">
          <h3 className="font-display text-xl font-semibold text-[#26112C] border-b border-[#EFE6F7] pb-2">
            Contact & Social Links
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">Business Email</label>
              <input
                type="email"
                required
                value={form.businessEmail}
                onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
                className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#3B0D44] mb-1">Flagship Address</label>
              <input
                type="text"
                value={form.contactAddress}
                onChange={(e) => setForm({ ...form, contactAddress: e.target.value })}
                className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">Instagram URL</label>
              <input
                type="text"
                value={form.instagramUrl}
                onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">Facebook URL</label>
              <input
                type="text"
                value={form.facebookUrl}
                onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#3B0D44] mb-1">WhatsApp Concierge</label>
              <input
                type="text"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E8DCF2] p-6 space-y-4">
          <h3 className="font-display text-xl font-semibold text-[#26112C] border-b border-[#EFE6F7] pb-2">
            Shipping & Inventory Rules
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">
                Inside Dhaka Shipping (BDT)
              </label>
              <input
                type="number"
                min={0}
                value={form.shippingChargeDhaka}
                onChange={(e) => setForm({ ...form, shippingChargeDhaka: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">
                Outside Dhaka Shipping (BDT)
              </label>
              <input
                type="number"
                min={0}
                value={form.shippingChargeOutside}
                onChange={(e) =>
                  setForm({ ...form, shippingChargeOutside: Number(e.target.value) })
                }
                className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">
                Free Shipping Threshold (BDT)
              </label>
              <input
                type="number"
                min={0}
                value={form.freeShippingThreshold}
                onChange={(e) =>
                  setForm({ ...form, freeShippingThreshold: Number(e.target.value) })
                }
                className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#3B0D44] mb-1">
                Default Low-Stock Alert Threshold
              </label>
              <input
                type="number"
                min={1}
                value={form.lowStockDefaultThreshold}
                onChange={(e) =>
                  setForm({ ...form, lowStockDefaultThreshold: Number(e.target.value) })
                }
                className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Policies */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-6 space-y-4">
        <h3 className="font-display text-xl font-semibold text-[#26112C] border-b border-[#EFE6F7] pb-2">
          Storefront Policies & Legal Terms
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Return Policy</label>
            <textarea
              rows={3}
              value={form.returnPolicy}
              onChange={(e) => setForm({ ...form, returnPolicy: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Refund Policy</label>
            <textarea
              rows={3}
              value={form.refundPolicy}
              onChange={(e) => setForm({ ...form, refundPolicy: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Privacy Policy</label>
            <textarea
              rows={3}
              value={form.privacyPolicy}
              onChange={(e) => setForm({ ...form, privacyPolicy: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#3B0D44] mb-1">Terms & Conditions</label>
            <textarea
              rows={3}
              value={form.termsAndConditions}
              onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
            />
          </div>
        </div>
      </div>
    </form>
  );
};
