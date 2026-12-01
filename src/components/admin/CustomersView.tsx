import React, { useCallback, useEffect, useState } from 'react';
import { Search, User, Mail, Phone, MapPin, X, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatBDT, formatShortDate } from '../../lib/api';
import { CustomerRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

interface CustomersViewProps {
  globalSearch: string;
}

export const CustomersView: React.FC<CustomersViewProps> = ({ globalSearch }) => {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<CustomerRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'inactive' | 'blocked'>('active');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const effectiveSearch = search || globalSearch;

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (effectiveSearch.trim()) qs.set('search', effectiveSearch.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const data = await apiRequest<CustomerRecord[]>(`/api/customers?${qs.toString()}`);
      setCustomers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [effectiveSearch, statusFilter]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openProfile = (c: CustomerRecord) => {
    setSelected(c);
    setEditName(c.fullName);
    setEditPhone(c.phone);
    setEditAddress(c.defaultAddress);
    setEditCity(c.city);
    setEditStatus(c.status);
    setEditNotes(c.notes ?? '');
    setSavedMsg(null);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiRequest(`/api/customers/${selected.id}`, {
        method: 'PATCH',
        body: {
          fullName: editName.trim(),
          phone: editPhone.trim(),
          defaultAddress: editAddress.trim(),
          city: editCity.trim(),
          status: editStatus,
          notes: editNotes.trim(),
        },
      });
      setSavedMsg('Customer account updated.');
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-[#8C6D9B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone, city..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            <option value="all">All Account Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>
        <span className="font-mono text-xs text-[#6B5475]">{customers.length} client(s)</span>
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
                <th className="px-5 py-3.5 font-semibold">Customer</th>
                <th className="px-4 py-3.5 font-semibold">Contact</th>
                <th className="px-4 py-3.5 font-semibold">Location</th>
                <th className="px-4 py-3.5 font-semibold text-center">Orders</th>
                <th className="px-4 py-3.5 font-semibold text-right">Total Spending</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECF8] text-xs">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF7FC]/75 transition">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#26112C]">{c.fullName}</p>
                    <p className="text-[11px] text-[#8C6D9B]">
                      Joined {formatShortDate(c.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="text-[#3B0D44]">{c.email}</p>
                    <p className="text-[11px] text-[#7A5E87] font-mono">{c.phone}</p>
                  </td>
                  <td className="px-4 py-3.5 text-[#594364]">{c.city}</td>
                  <td className="px-4 py-3.5 text-center font-mono font-semibold text-[#26112C]">
                    {c.totalOrders}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#9D174D] tabular-nums">
                    {formatBDT(c.totalSpending)}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge value={c.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => openProfile(c)}
                      className="px-3 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-[#9D174D] text-[#3B0D44] font-semibold cursor-pointer"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && customers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[#8C6D9B]">
                    No customers found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Profile & Order History Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#26112C]/55 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-start justify-between border-b border-[#EFE6F7] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full nikita-royal-gradient text-white font-display text-xl font-bold flex items-center justify-center">
                  {selected.fullName.charAt(0)}
                </div>
                <div>
                  <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                    {selected.fullName}
                  </h3>
                  <p className="text-xs text-[#7A5E87] flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5" /> {selected.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2]">
                <span className="text-[#7A5E87]">Total Orders</span>
                <p className="font-mono text-lg font-semibold text-[#26112C] mt-1">
                  {selected.totalOrders}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2]">
                <span className="text-[#7A5E87]">Lifetime Spend</span>
                <p className="font-mono text-lg font-semibold text-[#9D174D] mt-1">
                  {formatBDT(selected.totalSpending)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2]">
                <span className="text-[#7A5E87]">Member Since</span>
                <p className="font-semibold text-[#26112C] mt-1.5">
                  {formatShortDate(selected.createdAt)}
                </p>
              </div>
            </div>

            {/* Edit Form */}
            <form
              onSubmit={handleSaveCustomer}
              className="p-5 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] space-y-3.5 text-xs"
            >
              <h4 className="font-semibold text-[#26112C] flex items-center gap-1.5">
                <User className="w-4 h-4 text-[#9D174D]" />
                Update Customer Profile & Status
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Phone</label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-[#8C6D9B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border border-[#E8DCF2] rounded-lg bg-white font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">City</label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Account Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as 'active' | 'inactive' | 'blocked')
                    }
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white font-semibold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Shipping Address</label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-[#8C6D9B] absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Clienteling Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                {savedMsg ? (
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    {savedMsg}
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>

            {/* Order History */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7A5E87]">
                Order History ({(selected.orderHistory ?? []).length})
              </h4>
              <div className="divide-y divide-[#F3ECF8] border border-[#E8DCF2] rounded-xl overflow-hidden">
                {(selected.orderHistory ?? []).map((o) => (
                  <div
                    key={o.id}
                    className="px-4 py-3 flex items-center justify-between text-xs bg-white"
                  >
                    <div>
                      <p className="font-mono font-semibold text-[#3B0D44]">{o.orderNumber}</p>
                      <p className="text-[11px] text-[#8C6D9B]">{formatShortDate(o.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <StatusBadge value={o.status} />
                      <span className="font-mono font-semibold text-[#26112C]">
                        {formatBDT(o.totalAmount)}
                      </span>
                    </div>
                  </div>
                ))}
                {(selected.orderHistory ?? []).length === 0 && (
                  <p className="p-4 text-center text-xs text-[#8C6D9B]">No orders placed yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
