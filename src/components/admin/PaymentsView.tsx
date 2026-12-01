import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, RotateCcw, CheckCircle2, X, CreditCard } from 'lucide-react';
import { apiRequest, formatBDT, formatDateTime } from '../../lib/api';
import { PaymentRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

interface PaymentsResponse {
  items: PaymentRecord[];
  gatewayConfig: {
    provider: string;
    configured: boolean;
    mode: string;
  };
}

const METHODS = ['all', 'bKash', 'Nagad', 'Rocket', 'Visa', 'MasterCard', 'Cash on Delivery'];
const STATUSES = ['all', 'Pending', 'Paid', 'Failed', 'Cancelled', 'Refunded', 'Partially Refunded'];

export const PaymentsView: React.FC = () => {
  const [data, setData] = useState<PaymentsResponse | null>(null);
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [refundTarget, setRefundTarget] = useState<PaymentRecord | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (methodFilter !== 'all') qs.set('method', methodFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const res = await apiRequest<PaymentsResponse>(`/api/payments?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [methodFilter, statusFilter]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleVerify = async (p: PaymentRecord) => {
    setError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/payments/${p.id}/verify`, { method: 'POST', body: {} });
      setActionMsg(`Transaction ${p.transactionId} verified and marked Paid server-side.`);
      await loadPayments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const openRefundModal = (p: PaymentRecord) => {
    const refunded = (p.refunds ?? []).reduce((s, r) => s + r.amount, 0);
    setRefundTarget(p);
    setRefundAmount(String(Math.max(0, p.amount - refunded)));
    setRefundReason('');
  };

  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setProcessing(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/payments/${refundTarget.id}/refund`, {
        method: 'POST',
        body: {
          amount: Number(refundAmount),
          reason: refundReason.trim(),
        },
      });
      setActionMsg(`Refund of ${formatBDT(refundAmount)} processed for ${refundTarget.orderNumber}.`);
      setRefundTarget(null);
      await loadPayments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed');
    } finally {
      setProcessing(false);
    }
  };

  const settledVolume = (data?.items ?? [])
    .filter((p) => p.status === 'Paid')
    .reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-5">
      {/* Gateway Overview Banner */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5 text-[#9D174D]" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#26112C]">
              Payments, Settlement & Refunds
            </h2>
            <p className="text-xs text-[#6B5475] mt-0.5">
              Supporting bKash, Nagad, Rocket, Visa, MasterCard & Cash on Delivery with server-side
              SSLCOMMERZ verification.
            </p>
          </div>
        </div>
        <div className="text-left md:text-right text-xs">
          <p className="text-[#7A5E87]">Settled Volume</p>
          <p className="font-mono text-xl font-bold text-[#9D174D] tabular-nums">
            {formatBDT(settledVolume)}
          </p>
          <p className="text-[11px] text-[#6B5475] mt-0.5">
            SSLCOMMERZ ({data?.gatewayConfig.mode ?? 'Sandbox'}) ·{' '}
            {data?.gatewayConfig.configured ? 'API Credentials Active' : 'Manual Reconciliation Mode'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m === 'all' ? 'All Payment Methods' : m}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'all' ? 'All Payment Statuses' : s}
              </option>
            ))}
          </select>
        </div>
        <span className="font-mono text-xs text-[#6B5475]">
          {(data?.items ?? []).length} transaction(s)
        </span>
      </div>

      {actionMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {actionMsg}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Payments Table */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                <th className="px-5 py-3.5 font-semibold">Transaction ID</th>
                <th className="px-4 py-3.5 font-semibold">Order & Customer</th>
                <th className="px-4 py-3.5 font-semibold">Method</th>
                <th className="px-4 py-3.5 font-semibold text-right">Amount</th>
                <th className="px-4 py-3.5 font-semibold">Status & Refund</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECF8] text-xs">
              {(data?.items ?? []).map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF7FC]/75 transition">
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <p className="font-mono font-semibold text-[#3B0D44]">{p.transactionId}</p>
                    <p className="text-[11px] text-[#8C6D9B]">
                      {formatDateTime(p.transactionDate)}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-mono font-semibold text-[#26112C]">{p.orderNumber}</p>
                    <p className="text-[11px] text-[#7A5E87]">{p.customerName}</p>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <p className="font-semibold text-[#3B0D44]">{p.method}</p>
                    <p className="text-[11px] text-[#8C6D9B]">
                      {p.gateway} {p.verifiedServerSide ? '· Verified' : '· Unverified'}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#26112C] tabular-nums whitespace-nowrap">
                    {formatBDT(p.amount)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge value={p.status} />
                      {p.refundStatus !== 'None' && (
                        <span className="text-[11px] text-[#7A5E87]">
                          Refund: {p.refundStatus}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {p.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => handleVerify(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verify Paid
                        </button>
                      )}
                      {(p.status === 'Paid' || p.status === 'Partially Refunded') && (
                        <button
                          type="button"
                          onClick={() => openRefundModal(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-rose-400 text-rose-700 font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refund
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && (data?.items ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#8C6D9B]">
                    No payment records match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/55 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                  Process Refund
                </h3>
                <p className="text-xs text-[#6B5475]">
                  {refundTarget.orderNumber} · {refundTarget.transactionId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleProcessRefund} className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] flex justify-between">
                <span className="text-[#6B5475]">Original Paid Amount</span>
                <span className="font-mono font-semibold text-[#26112C]">
                  {formatBDT(refundTarget.amount)}
                </span>
              </div>
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">
                  Refund Amount (BDT) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={refundTarget.amount}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Refund Reason *</label>
                <textarea
                  required
                  rows={3}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g., Customer requested size return within 7-day policy"
                  className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="px-4 py-2 rounded-lg border border-[#E8DCF2] font-semibold text-[#594364] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer"
                >
                  {processing ? 'Processing...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
