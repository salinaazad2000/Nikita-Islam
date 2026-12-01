import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Eye,
  Printer,
  X,
  Clock,
  CheckCircle2,
  MapPin,
  Phone,
  Mail,
  FileText,
} from 'lucide-react';
import { apiRequest, formatBDT, formatDateTime, formatShortDate } from '../../lib/api';
import { OrderRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

const ORDER_STATUSES: OrderRecord['status'][] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Refunded',
];

interface OrdersViewProps {
  globalSearch: string;
}

export const OrdersView: React.FC<OrdersViewProps> = ({ globalSearch }) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderRecord['status']>('Pending');
  const [statusNote, setStatusNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const effectiveSearch = search || globalSearch;

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (effectiveSearch.trim()) qs.set('search', effectiveSearch.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (paymentFilter !== 'all') qs.set('paymentStatus', paymentFilter);
      const data = await apiRequest<OrderRecord[]>(`/api/orders?${qs.toString()}`);
      setOrders(data);
      if (selectedOrder) {
        const refreshed = data.find((o) => o.id === selectedOrder.id);
        if (refreshed) {
          setSelectedOrder(refreshed);
          setNextStatus(refreshed.status);
          setInternalNotes(refreshed.internalNotes ?? '');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [effectiveSearch, statusFilter, paymentFilter, selectedOrder?.id]);

  useEffect(() => {
    loadOrders();
  }, [effectiveSearch, statusFilter, paymentFilter]);

  const openOrderDetail = (ord: OrderRecord) => {
    setSelectedOrder(ord);
    setNextStatus(ord.status);
    setStatusNote('');
    setInternalNotes(ord.internalNotes ?? '');
    setFeedback(null);
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setUpdating(true);
    setFeedback(null);
    setError(null);
    try {
      await apiRequest(`/api/orders/${selectedOrder.id}/status`, {
        method: 'PATCH',
        body: {
          status: nextStatus,
          note: statusNote.trim() || undefined,
          internalNotes: internalNotes.trim(),
          notifyCustomer,
        },
      });
      setStatusNote('');
      setFeedback(`Order ${selectedOrder.orderNumber} updated to ${nextStatus}.`);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filters Toolbar */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-4 h-4 text-[#8C6D9B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search NIK-2026-..., customer, phone..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            <option value="all">All Order Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            <option value="all">All Payment Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Paid">Paid</option>
            <option value="Failed">Failed</option>
            <option value="Refunded">Refunded</option>
            <option value="Partially Refunded">Partially Refunded</option>
          </select>
        </div>

        <span className="font-mono text-xs text-[#6B5475]">{orders.length} order(s)</span>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 no-print">
          {error}
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                <th className="px-5 py-3.5 font-semibold">Order ID</th>
                <th className="px-4 py-3.5 font-semibold">Customer</th>
                <th className="px-4 py-3.5 font-semibold">Items</th>
                <th className="px-4 py-3.5 font-semibold">Payment</th>
                <th className="px-4 py-3.5 font-semibold">Order Status</th>
                <th className="px-4 py-3.5 font-semibold text-right">Total</th>
                <th className="px-5 py-3.5 font-semibold text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECF8] text-xs">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#FAF7FC]/80 transition">
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <p className="font-mono font-semibold text-[#3B0D44]">{ord.orderNumber}</p>
                    <p className="text-[11px] text-[#8C6D9B]">{formatShortDate(ord.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-[#26112C]">{ord.customerName}</p>
                    <p className="text-[11px] text-[#7A5E87]">
                      {ord.customerPhone} · {ord.shippingCity}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-[#594364]">
                    {(ord.items ?? []).length} item(s)
                    {ord.stockReserved && (
                      <span className="block text-[10px] text-emerald-700 font-medium">
                        Stock reserved
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <p className="text-[#3B0D44] font-medium mb-1">{ord.paymentMethod}</p>
                    <StatusBadge value={ord.paymentStatus} />
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge value={ord.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#26112C] tabular-nums whitespace-nowrap">
                    {formatBDT(ord.totalAmount)}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openOrderDetail(ord)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-[#9D174D] text-[#3B0D44] font-semibold transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#9D174D]" />
                      Details
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[#8C6D9B]">
                    No orders found matching your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Details Drawer + Printable NIKITA Invoice */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#26112C]/55 backdrop-blur-xs print:static print:bg-white">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl print:max-w-none print:h-auto print:shadow-none">
            {/* Sticky Header */}
            <div className="sticky top-0 z-10 px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between no-print">
              <div>
                <p className="font-mono text-xs font-semibold text-[#9D174D]">
                  {selectedOrder.orderNumber}
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                  Order Processing & Invoice
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E8DCF2] hover:border-[#C9A24D] text-xs font-semibold text-[#3B0D44] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#9D174D]" />
                  Print Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-1.5 text-[#6B5475] hover:text-[#26112C] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 print-surface">
              {/* Printable Invoice Brand Header */}
              <div className="flex items-start justify-between border-b border-[#EFE6F7] pb-5">
                <div>
                  <p className="font-display text-3xl font-bold tracking-[0.2em] text-[#26112C]">
                    NIKITA
                  </p>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#9D174D] font-semibold">
                    Luxury Haute Couture · Official Tax Invoice
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-mono font-semibold text-[#26112C]">
                    {selectedOrder.orderNumber}
                  </p>
                  <p className="text-[#7A5E87] mt-0.5">{formatDateTime(selectedOrder.createdAt)}</p>
                  <div className="mt-1.5 flex justify-end gap-1.5">
                    <StatusBadge value={selectedOrder.status} />
                    <StatusBadge value={selectedOrder.paymentStatus} />
                  </div>
                </div>
              </div>

              {/* Customer & Shipping Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#9D174D]">
                    Customer Details
                  </p>
                  <p className="font-semibold text-sm text-[#26112C]">
                    {selectedOrder.customerName}
                  </p>
                  <p className="text-[#594364] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#8C6D9B]" />
                    {selectedOrder.customerEmail}
                  </p>
                  <p className="text-[#594364] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#8C6D9B]" />
                    {selectedOrder.customerPhone}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#9D174D]">
                    Shipping & Payment
                  </p>
                  <p className="text-[#26112C] flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#8C6D9B] shrink-0 mt-0.5" />
                    <span>
                      {selectedOrder.shippingAddress}, {selectedOrder.shippingCity}
                    </span>
                  </p>
                  <p className="text-[#594364]">
                    Method: <strong className="text-[#26112C]">{selectedOrder.paymentMethod}</strong>
                  </p>
                  <p className="text-[#594364]">
                    Est. Delivery:{' '}
                    <strong className="text-[#26112C]">
                      {selectedOrder.expectedDeliveryDate || 'Standard Express'}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Purchased Items */}
              <div className="border border-[#E8DCF2] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                      <th className="px-4 py-2.5 font-semibold">Item</th>
                      <th className="px-3 py-2.5 font-semibold">Variant</th>
                      <th className="px-3 py-2.5 font-semibold text-center">Qty</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3ECF8]">
                    {(selectedOrder.items ?? []).map((it) => (
                      <tr key={it.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#26112C]">{it.productName}</p>
                          <p className="font-mono text-[11px] text-[#8C6D9B]">{it.sku}</p>
                        </td>
                        <td className="px-3 py-3 text-[#594364]">
                          Size {it.size} · {it.color}
                        </td>
                        <td className="px-3 py-3 text-center font-mono">{it.quantity}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-[#26112C] tabular-nums">
                          {formatBDT(it.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-4 py-3.5 bg-[#FAF7FC] border-t border-[#EFE6F7] space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#594364]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatBDT(selectedOrder.subtotal)}</span>
                  </div>
                  {selectedOrder.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        Coupon Discount {selectedOrder.couponCode ? `(${selectedOrder.couponCode})` : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        -{formatBDT(selectedOrder.discountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#594364]">
                    <span>Shipping</span>
                    <span className="font-mono tabular-nums">
                      {selectedOrder.shippingCharge === 0
                        ? 'Complimentary'
                        : formatBDT(selectedOrder.shippingCharge)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#26112C] pt-2 border-t border-[#E8DCF2]">
                    <span>Total Amount</span>
                    <span className="font-mono tabular-nums text-[#9D174D]">
                      {formatBDT(selectedOrder.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Update & Internal Notes Form (Hidden on Print) */}
              <form
                onSubmit={handleUpdateOrder}
                className="p-5 rounded-xl border border-[#E8DCF2] bg-[#FAF7FC] space-y-4 text-xs no-print"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-[#26112C] flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#9D174D]" />
                    Update Order Status & Notes
                  </h4>
                  <span className="text-[11px] text-[#7A5E87]">
                    {selectedOrder.stockReserved
                      ? 'Stock reserved (cancelling restores stock)'
                      : 'Confirming reserves stock automatically'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">Order Status</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as OrderRecord['status'])}
                      className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white font-semibold text-[#26112C]"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">
                      Status Change Note
                    </label>
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="e.g., Dispatched via RedX Courier"
                      className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Internal Admin Notes
                  </label>
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Private fulfillment instructions..."
                    className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 font-medium text-[#3B0D44] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyCustomer}
                      onChange={(e) => setNotifyCustomer(e.target.checked)}
                      className="accent-[#9D174D]"
                    />
                    Log customer notification on status update
                  </label>

                  <button
                    type="submit"
                    disabled={updating}
                    className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {updating ? 'Updating...' : 'Save Order Update'}
                  </button>
                </div>

                {feedback && (
                  <p className="text-emerald-700 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {feedback}
                  </p>
                )}
              </form>

              {/* Status History Timeline */}
              <div className="space-y-3 no-print">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7A5E87] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#C9A24D]" />
                  Order Status History
                </h4>
                <div className="space-y-2.5 border-l-2 border-[#E8DCF2] pl-4 ml-1.5">
                  {(selectedOrder.statusHistory ?? []).map((h) => (
                    <div key={h.id} className="text-xs">
                      <div className="flex items-center gap-2">
                        <StatusBadge value={h.newStatus} />
                        <span className="text-[11px] text-[#8C6D9B]">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                      {h.note && <p className="text-[#4B3456] mt-1">{h.note}</p>}
                      <p className="text-[11px] text-[#8C6D9B]">By {h.changedBy}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
