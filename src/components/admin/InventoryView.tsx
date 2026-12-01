import React, { useCallback, useEffect, useState } from 'react';
import { Boxes, AlertTriangle, PackageX, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { apiRequest, formatDateTime } from '../../lib/api';
import { InventoryItemRecord, InventoryTransactionRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

interface InventoryResponse {
  summary: {
    totalAvailableStock: number;
    totalReservedStock: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  items: InventoryItemRecord[];
  transactions: InventoryTransactionRecord[];
}

export const InventoryView: React.FC = () => {
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [adjustItem, setAdjustItem] = useState<InventoryItemRecord | null>(null);
  const [adjType, setAdjType] = useState<'stock_in' | 'stock_out' | 'adjustment'>('stock_in');
  const [adjQty, setAdjQty] = useState('5');
  const [adjThreshold, setAdjThreshold] = useState('5');
  const [adjNotes, setAdjNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<InventoryResponse>('/api/inventory');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const openAdjust = (item: InventoryItemRecord) => {
    setAdjustItem(item);
    setAdjType('stock_in');
    setAdjQty('5');
    setAdjThreshold(String(item.lowStockThreshold));
    setAdjNotes('');
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/inventory/adjust', {
        method: 'POST',
        body: {
          inventoryId: adjustItem.id,
          type: adjType,
          quantity: Number(adjQty),
          lowStockThreshold: Number(adjThreshold),
          notes: adjNotes.trim() || undefined,
        },
      });
      setAdjustItem(null);
      await loadInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust stock');
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = (data?.items ?? []).filter((item) => {
    if (filter === 'low') return item.status === 'Low Stock';
    if (filter === 'out') return item.status === 'Out of Stock';
    return true;
  });

  return (
    <div className="space-y-5">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <div className="flex items-center justify-between text-xs text-[#7A5E87]">
            <span className="font-semibold">Available Units</span>
            <Boxes className="w-4 h-4 text-[#9D174D]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#26112C] mt-2 tabular-nums">
            {data?.summary.totalAvailableStock ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <div className="flex items-center justify-between text-xs text-[#7A5E87]">
            <span className="font-semibold">Reserved in Orders</span>
            <ShieldCheck className="w-4 h-4 text-[#C9A24D]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#26112C] mt-2 tabular-nums">
            {data?.summary.totalReservedStock ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <div className="flex items-center justify-between text-xs text-[#7A5E87]">
            <span className="font-semibold">Low Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-semibold text-amber-700 mt-2 tabular-nums">
            {data?.summary.lowStockCount ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <div className="flex items-center justify-between text-xs text-[#7A5E87]">
            <span className="font-semibold">Out of Stock</span>
            <PackageX className="w-4 h-4 text-rose-600" />
          </div>
          <p className="font-mono text-2xl font-semibold text-rose-700 mt-2 tabular-nums">
            {data?.summary.outOfStockCount ?? 0}
          </p>
        </div>
      </div>

      {/* View Switcher & Filters */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'stock' ? 'bg-[#9D174D] text-white' : 'text-[#594364]'
            }`}
          >
            Size & Color Stock Matrix
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'history' ? 'bg-[#9D174D] text-white' : 'text-[#594364]'
            }`}
          >
            Stock Ledger ({data?.transactions.length ?? 0})
          </button>
        </div>

        {tab === 'stock' && (
          <div className="flex items-center gap-2 text-xs">
            {(['all', 'low', 'out'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg border font-semibold capitalize cursor-pointer ${
                  filter === f
                    ? 'bg-[#3B0D44] text-white border-[#3B0D44]'
                    : 'bg-white text-[#594364] border-[#E8DCF2]'
                }`}
              >
                {f === 'all' ? 'All Variants' : f === 'low' ? 'Low Stock' : 'Out of Stock'}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {tab === 'stock' ? (
        <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                  <th className="px-5 py-3.5 font-semibold">Product & SKU</th>
                  <th className="px-4 py-3.5 font-semibold">Size / Color</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Available</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Reserved</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Low Alert At</th>
                  <th className="px-4 py-3.5 font-semibold">Health</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8] text-xs">
                {filteredItems.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF7FC]/75 transition">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#26112C]">{row.productName}</p>
                      <p className="font-mono text-[11px] text-[#8C6D9B]">{row.productSku}</p>
                    </td>
                    <td className="px-4 py-3.5 text-[#3B0D44] font-medium whitespace-nowrap">
                      Size <span className="font-mono font-semibold">{row.size}</span> · {row.color}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#26112C] tabular-nums">
                      {row.quantityAvailable}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#6B5475] tabular-nums">
                      {row.quantityReserved}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#6B5475] tabular-nums">
                      ≤ {row.lowStockThreshold}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={row.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openAdjust(row)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-[#9D174D] text-[#3B0D44] font-semibold cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#9D174D]" />
                        Adjust Stock
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-[#8C6D9B]">
                      No inventory rows match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                  <th className="px-5 py-3.5 font-semibold">Timestamp</th>
                  <th className="px-4 py-3.5 font-semibold">Product</th>
                  <th className="px-4 py-3.5 font-semibold">Movement</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Change</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Stock After</th>
                  <th className="px-5 py-3.5 font-semibold">Notes & Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8] text-xs">
                {(data?.transactions ?? []).map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-3 text-[#6B5475] whitespace-nowrap">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#26112C]">{tx.productName}</p>
                      <p className="font-mono text-[11px] text-[#8C6D9B]">{tx.productSku}</p>
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-[11px] font-semibold text-[#3B0D44]">
                      {tx.type.replace('_', ' ')}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                        tx.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {tx.quantityChange >= 0 ? `+${tx.quantityChange}` : tx.quantityChange}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#26112C] tabular-nums">
                      {tx.newQuantity}
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-[#4B3456]">{tx.notes || '—'}</p>
                      <p className="text-[11px] text-[#8C6D9B]">By {tx.performedBy}</p>
                    </td>
                  </tr>
                ))}
                {!loading && (data?.transactions ?? []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#8C6D9B]">
                      No stock transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/55 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                  Stock Adjustment
                </h3>
                <p className="text-xs text-[#6B5475]">
                  {adjustItem.productName} ({adjustItem.size} / {adjustItem.color})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdjust} className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] flex justify-between">
                <span className="text-[#6B5475]">Current Available</span>
                <span className="font-mono font-bold text-[#26112C]">
                  {adjustItem.quantityAvailable} units
                </span>
              </div>

              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1.5">Operation</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'stock_in', label: 'Stock In (+)' },
                    { key: 'stock_out', label: 'Stock Out (-)' },
                    { key: 'adjustment', label: 'Set Exact' },
                  ].map((op) => (
                    <button
                      key={op.key}
                      type="button"
                      onClick={() => setAdjType(op.key as typeof adjType)}
                      className={`py-2 px-2 rounded-lg border font-semibold cursor-pointer ${
                        adjType === op.key
                          ? 'bg-[#9D174D] text-white border-[#9D174D]'
                          : 'bg-white text-[#594364] border-[#E8DCF2]'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Quantity *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={adjQty}
                    onChange={(e) => setAdjQty(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Low-Stock Threshold
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={adjThreshold}
                    onChange={(e) => setAdjThreshold(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Audit Note</label>
                <input
                  type="text"
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  placeholder="e.g., Restocked from Dhaka Atelier batch #42"
                  className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustItem(null)}
                  className="px-4 py-2 rounded-lg border border-[#E8DCF2] font-semibold text-[#594364] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Updating...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
