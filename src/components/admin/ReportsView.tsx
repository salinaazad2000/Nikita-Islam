import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { apiRequest, downloadCsv, formatBDT, formatShortDate } from '../../lib/api';
import { SalesReportResponse } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

type ReportTab = 'sales' | 'products' | 'inventory' | 'customers' | 'payments' | 'refunds';
const PIE_COLORS = ['#9D174D', '#C9A24D', '#6B21A8', '#3B0D44', '#B51763', '#8B5CF6'];

export const ReportsView: React.FC = () => {
  const [range, setRange] = useState('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [tab, setTab] = useState<ReportTab>('sales');
  const [data, setData] = useState<SalesReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom') {
        qs.set('start', customStart);
        qs.set('end', customEnd);
      }
      const res = await apiRequest<SalesReportResponse>(`/api/reports/sales?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportCsv = () => {
    if (!data) return;
    if (tab === 'sales') {
      downloadCsv(
        `nikita-sales-report-${range}.csv`,
        ['Order ID', 'Date', 'Customer', 'City', 'Method', 'Status', 'Payment Status', 'Total (BDT)'],
        data.orders.map((o) => [
          o.orderNumber,
          formatShortDate(o.createdAt),
          o.customerName,
          o.shippingCity,
          o.paymentMethod,
          o.status,
          o.paymentStatus,
          o.totalAmount,
        ])
      );
    } else if (tab === 'products') {
      downloadCsv(
        `nikita-product-performance-${range}.csv`,
        ['SKU', 'Product Name', 'Units Sold', 'Revenue (BDT)'],
        data.productPerformance.map((p) => [p.sku, p.name, p.units, p.revenue])
      );
    } else if (tab === 'inventory') {
      downloadCsv(
        `nikita-inventory-valuation.csv`,
        ['SKU', 'Product', 'Stock Qty', 'Low Threshold', 'Unit Price', 'Valuation (BDT)', 'Status'],
        data.inventoryReport.map((i) => [
          i.sku,
          i.name,
          i.stockQuantity,
          i.lowStockThreshold,
          i.regularPrice,
          i.inventoryValue,
          i.status,
        ])
      );
    } else if (tab === 'customers') {
      downloadCsv(
        `nikita-customer-report.csv`,
        ['Name', 'Email', 'Phone', 'City', 'Orders', 'Total Spending (BDT)', 'Status'],
        data.customerReport.map((c) => [
          c.fullName,
          c.email,
          c.phone,
          c.city,
          c.totalOrders,
          c.totalSpending,
          c.status,
        ])
      );
    } else if (tab === 'payments') {
      downloadCsv(
        `nikita-payments-report-${range}.csv`,
        ['Transaction ID', 'Order ID', 'Customer', 'Method', 'Amount (BDT)', 'Status'],
        data.payments.map((p) => [
          p.transactionId,
          p.orderNumber,
          p.customerName,
          p.method,
          p.amount,
          p.status,
        ])
      );
    } else {
      downloadCsv(
        `nikita-refunds-report.csv`,
        ['Refund ID', 'Order ID', 'Amount (BDT)', 'Reason', 'Processed By', 'Date'],
        data.refundReport.map((r) => [
          r.id,
          r.orderId,
          r.amount,
          r.reason,
          r.processedBy,
          formatShortDate(r.createdAt),
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg font-semibold text-[#3B0D44]"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="year">This Year</option>
            <option value="custom">Custom Range</option>
          </select>

          {range === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E8DCF2] rounded-lg"
              />
              <span>to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E8DCF2] rounded-lg"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8DCF2] bg-[#FAF7FC] hover:border-[#9D174D] text-xs font-semibold text-[#3B0D44] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#9D174D]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg nikita-royal-gradient text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#E6C775]" />
            Print Report
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Executive Financial Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#7A5E87] font-semibold">
            Gross Revenue
          </p>
          <p className="font-mono text-2xl font-semibold text-[#26112C] mt-1.5 tabular-nums">
            {formatBDT(data?.summary.grossRevenue)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#7A5E87] font-semibold">
            Net Revenue
          </p>
          <p className="font-mono text-2xl font-semibold text-emerald-700 mt-1.5 tabular-nums">
            {formatBDT(data?.summary.netRevenue)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#7A5E87] font-semibold">
            Avg Order Value
          </p>
          <p className="font-mono text-2xl font-semibold text-[#9D174D] mt-1.5 tabular-nums">
            {formatBDT(data?.summary.averageOrderValue)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#7A5E87] font-semibold">
            Refunded / Discounts
          </p>
          <p className="font-mono text-lg font-semibold text-[#26112C] mt-1.5 tabular-nums">
            {formatBDT(data?.summary.totalRefunded)} / {formatBDT(data?.summary.totalDiscount)}
          </p>
        </div>
      </div>

      {/* Visual Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
          <h3 className="font-display text-xl font-semibold text-[#26112C] mb-3">
            Top Performing Products (Revenue)
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data?.productPerformance ?? []).slice(0, 6)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE6F7" />
                <XAxis dataKey="sku" tick={{ fontSize: 11, fill: '#6B5475' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6B5475' }} />
                <Tooltip formatter={(v: unknown) => formatBDT(Number(v))} />
                <Bar dataKey="revenue" fill="#9D174D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
          <h3 className="font-display text-xl font-semibold text-[#26112C] mb-3">
            Payment Method Mix
          </h3>
          <div className="h-60 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.paymentBreakdown ?? []}
                  dataKey="amount"
                  nameKey="method"
                  cx="50%"
                  cy="50%"
                  outerRadius={82}
                  label={({ name }) => String(name)}
                >
                  {(data?.paymentBreakdown ?? []).map((entry, index) => (
                    <Cell key={entry.method} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: unknown) => formatBDT(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Multi-Report Tabs */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#EFE6F7] bg-[#FAF7FC] flex flex-wrap gap-1.5 no-print">
          {(
            [
              { key: 'sales', label: 'Sales & Orders' },
              { key: 'products', label: 'Product Performance' },
              { key: 'inventory', label: 'Inventory Report' },
              { key: 'customers', label: 'Customer Report' },
              { key: 'payments', label: 'Payment Report' },
              { key: 'refunds', label: 'Refund Report' },
            ] as { key: ReportTab; label: string }[]
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === t.key
                  ? 'bg-[#3B0D44] text-white'
                  : 'text-[#594364] hover:bg-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {tab === 'sales' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase text-[#7A5E87]">
                  <th className="px-5 py-3">Order ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {(data?.orders ?? []).map((o) => (
                  <tr key={o.id}>
                    <td className="px-5 py-3 font-mono font-semibold text-[#3B0D44]">
                      {o.orderNumber}
                    </td>
                    <td className="px-4 py-3">{o.customerName}</td>
                    <td className="px-4 py-3 text-[#6B5475]">{formatShortDate(o.createdAt)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.status} />
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatBDT(o.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'products' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase text-[#7A5E87]">
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3 text-right">Units Sold</th>
                  <th className="px-5 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {(data?.productPerformance ?? []).map((p) => (
                  <tr key={p.sku}>
                    <td className="px-5 py-3 font-mono font-semibold text-[#3B0D44]">{p.sku}</td>
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-right font-mono">{p.units}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-[#9D174D]">
                      {formatBDT(p.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'inventory' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase text-[#7A5E87]">
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Stock Qty</th>
                  <th className="px-4 py-3 text-right">Inventory Value</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {(data?.inventoryReport ?? []).map((i) => (
                  <tr key={i.id}>
                    <td className="px-5 py-3 font-mono font-semibold">{i.sku}</td>
                    <td className="px-4 py-3 font-medium">{i.name}</td>
                    <td className="px-4 py-3 text-right font-mono">{i.stockQuantity}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {formatBDT(i.inventoryValue)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge value={i.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'customers' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase text-[#7A5E87]">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-5 py-3 text-right">Total Spending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {(data?.customerReport ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3 font-semibold">{c.fullName}</td>
                    <td className="px-4 py-3">{c.city}</td>
                    <td className="px-4 py-3 text-right font-mono">{c.totalOrders}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-[#9D174D]">
                      {formatBDT(c.totalSpending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'payments' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase text-[#7A5E87]">
                  <th className="px-5 py-3">Transaction</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {(data?.payments ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-mono font-semibold">{p.transactionId}</td>
                    <td className="px-4 py-3">{p.method}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={p.status} />
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold">
                      {formatBDT(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'refunds' && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase text-[#7A5E87]">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Processed By</th>
                  <th className="px-5 py-3 text-right">Refunded Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {(data?.refundReport ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3">{formatShortDate(r.createdAt)}</td>
                    <td className="px-4 py-3">{r.reason}</td>
                    <td className="px-4 py-3">{r.processedBy}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-rose-700">
                      {formatBDT(r.amount)}
                    </td>
                  </tr>
                ))}
                {!loading && (data?.refundReport ?? []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-[#8C6D9B]">
                      No refunds processed in this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
