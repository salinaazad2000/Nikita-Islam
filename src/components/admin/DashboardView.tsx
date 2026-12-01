import React, { useCallback, useEffect, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  TrendingUp,
  ShoppingBag,
  Users,
  Package,
  Clock,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PackageX,
  Calendar,
  ArrowRight,
} from 'lucide-react';
import { apiRequest, formatBDT, formatShortDate } from '../../lib/api';
import { AdminModuleKey, DashboardOverviewResponse } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

interface DashboardViewProps {
  onNavigate: (mod: AdminModuleKey) => void;
}

type DateRangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'this_month' | 'custom';
type ChartTab = 'daily' | 'weekly' | 'monthly' | 'yearly';

const DATE_PRESETS: { key: DateRangeKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: 'this_month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [chartTab, setChartTab] = useState<ChartTab>('daily');
  const [data, setData] = useState<DashboardOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom') {
        qs.set('start', customStart);
        qs.set('end', customEnd);
      }
      const res = await apiRequest<DashboardOverviewResponse>(
        `/api/dashboard/overview?${qs.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeSeries = data ? data.charts[chartTab] : [];

  return (
    <div className="space-y-6">
      {/* Top Filter Toolbar */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#9D174D] font-semibold">
            NIKITA Executive Overview
          </p>
          <p className="text-xs text-[#6B5475] mt-0.5">
            Live revenue, order pipeline, best sellers, and stock health from PostgreSQL records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg p-1 gap-1">
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => setRange(preset.key)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                  range === preset.key
                    ? 'bg-[#9D174D] text-white'
                    : 'text-[#594364] hover:text-[#9D174D]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <Calendar className="w-3.5 h-3.5 text-[#9D174D]" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E8DCF2] rounded-lg bg-white text-xs"
              />
              <span className="text-[#8C6D9B]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E8DCF2] rounded-lg bg-white text-xs"
              />
            </div>
          )}

          <button
            type="button"
            onClick={loadDashboard}
            className="p-2 rounded-lg border border-[#E8DCF2] text-[#4B3456] hover:bg-[#F6F0FA] transition cursor-pointer"
            title="Refresh analytics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Primary KPI Row (4 Hero Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#7A5E87]">
              Total Revenue
            </span>
            <TrendingUp className="w-4 h-4 text-[#C9A24D]" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#26112C] mt-3 tabular-nums">
            {data ? formatBDT(data.kpis.totalRevenue) : '—'}
          </p>
          <p className="text-xs text-[#7A5E87] mt-1.5">Active non-cancelled orders in range</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#7A5E87]">
              Total Orders
            </span>
            <ShoppingBag className="w-4 h-4 text-[#9D174D]" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#26112C] mt-3 tabular-nums">
            {data ? data.kpis.totalOrders : '—'}
          </p>
          <p className="text-xs text-[#7A5E87] mt-1.5">
            {data ? `${data.kpis.deliveredOrders} delivered · ${data.kpis.pendingOrders} pending` : 'Loading...'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#7A5E87]">
              Total Customers
            </span>
            <Users className="w-4 h-4 text-[#6B21A8]" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#26112C] mt-3 tabular-nums">
            {data ? data.kpis.totalCustomers : '—'}
          </p>
          <p className="text-xs text-[#7A5E87] mt-1.5">Registered NIKITA clientele</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#7A5E87]">
              Total Products
            </span>
            <Package className="w-4 h-4 text-[#C9A24D]" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#26112C] mt-3 tabular-nums">
            {data ? data.kpis.totalProducts : '—'}
          </p>
          <p className="text-xs text-[#7A5E87] mt-1.5">
            {data ? `${data.kpis.lowStockProducts} low stock · ${data.kpis.outOfStockProducts} out` : 'Loading...'}
          </p>
        </div>
      </div>

      {/* Operational Status Strip (6 Secondary KPIs) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Pending Orders', value: data?.kpis.pendingOrders ?? 0, icon: Clock, tone: 'text-amber-700', target: 'orders' as AdminModuleKey },
          { label: 'Processing Orders', value: data?.kpis.processingOrders ?? 0, icon: RefreshCw, tone: 'text-indigo-700', target: 'orders' as AdminModuleKey },
          { label: 'Delivered Orders', value: data?.kpis.deliveredOrders ?? 0, icon: CheckCircle2, tone: 'text-emerald-700', target: 'orders' as AdminModuleKey },
          { label: 'Cancelled Orders', value: data?.kpis.cancelledOrders ?? 0, icon: XCircle, tone: 'text-rose-700', target: 'orders' as AdminModuleKey },
          { label: 'Low Stock Products', value: data?.kpis.lowStockProducts ?? 0, icon: AlertTriangle, tone: 'text-amber-700', target: 'inventory' as AdminModuleKey },
          { label: 'Out of Stock', value: data?.kpis.outOfStockProducts ?? 0, icon: PackageX, tone: 'text-rose-700', target: 'inventory' as AdminModuleKey },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className="text-left bg-white rounded-xl border border-[#E8DCF2] hover:border-[#C9A24D] p-4 transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#6B5475]">{card.label}</span>
                <Icon className={`w-3.5 h-3.5 ${card.tone}`} />
              </div>
              <p className="font-mono text-xl font-semibold text-[#26112C] mt-2 tabular-nums">
                {card.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Revenue & Sales Trend Chart */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-[#E8DCF2] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">
                Revenue & Sales Performance
              </h2>
              <p className="text-xs text-[#7A5E87]">
                Calculated directly from confirmed and delivered order totals
              </p>
            </div>
            <div className="inline-flex bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg p-1 gap-1 self-start">
              {(['daily', 'weekly', 'monthly', 'yearly'] as ChartTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setChartTab(tab)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded capitalize transition cursor-pointer ${
                    chartTab === tab
                      ? 'bg-[#3B0D44] text-white'
                      : 'text-[#594364] hover:text-[#9D174D]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[290px] w-full">
            {activeSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activeSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="nikitaRevenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#9D174D" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#9D174D" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE6F7" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B5475' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#6B5475' }}
                    tickFormatter={(v) => `৳${Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : v}`}
                  />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      name === 'revenue' ? formatBDT(Number(val)) : String(val),
                      name === 'revenue' ? 'Revenue' : 'Orders',
                    ]}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E8DCF2',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#9D174D"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#nikitaRevenueFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#8C6D9B]">
                No revenue records in this time window yet.
              </div>
            )}
          </div>
        </div>

        {/* Order Statistics Distribution */}
        <div className="bg-white rounded-xl border border-[#E8DCF2] p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-2xl font-semibold text-[#26112C]">Order Statistics</h2>
            <p className="text-xs text-[#7A5E87]">Current pipeline across fulfillment stages</p>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(data?.orderStats ?? []).filter((s) => s.count > 0 || ['Pending', 'Confirmed', 'Shipped', 'Delivered'].includes(s.status))}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE6F7" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#6B5475' }} />
                <YAxis
                  type="category"
                  dataKey="status"
                  width={76}
                  tick={{ fontSize: 11, fill: '#3B0D44' }}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '10px', border: '1px solid #E8DCF2', fontSize: '12px' }}
                />
                <Bar dataKey="count" fill="#C9A24D" radius={[0, 6, 6, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-auto pt-4 border-t border-[#EFE6F7] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#26112C]">Inventory Alerts</span>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-[#9D174D] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Manage Stock <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {(data?.stockAlerts.outOfStock ?? []).slice(0, 2).map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs py-1">
                <span className="truncate text-[#4B3456] pr-2">{p.name}</span>
                <StatusBadge value="Out of Stock" />
              </div>
            ))}
            {(data?.stockAlerts.lowStock ?? []).slice(0, 2).map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs py-1">
                <span className="truncate text-[#4B3456] pr-2">
                  {p.name} · <span className="font-mono">{p.stockQuantity} left</span>
                </span>
                <StatusBadge value="Low Stock" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Tables: Recent Orders, Best Sellers & Recent Customers */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Orders */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFE6F7] flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">Recent Orders</h2>
              <p className="text-xs text-[#7A5E87]">Latest purchases across storefront & checkout</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-semibold text-[#9D174D] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View All Orders <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                  <th className="px-5 py-3 font-semibold">Order ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Payment</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8] text-xs">
                {(data?.recentOrders ?? []).map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#FAF7FC]/70 transition">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[#3B0D44] whitespace-nowrap">
                      {ord.orderNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#26112C]">{ord.customerName}</p>
                      <p className="text-[11px] text-[#8C6D9B]">
                        {ord.shippingCity} · {formatShortDate(ord.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-[#594364] whitespace-nowrap">
                      {ord.paymentMethod}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={ord.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-[#26112C] tabular-nums whitespace-nowrap">
                      {formatBDT(ord.totalAmount)}
                    </td>
                  </tr>
                ))}
                {!loading && (data?.recentOrders ?? []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#8C6D9B]">
                      No orders found yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Best Selling Products & Recent Customers */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">Best Sellers</h2>
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="text-xs font-semibold text-[#9D174D] hover:underline cursor-pointer"
              >
                Catalog
              </button>
            </div>
            <div className="space-y-3">
              {(data?.bestSellers ?? []).slice(0, 5).map((item, idx) => (
                <div
                  key={item.sku}
                  className="flex items-center justify-between gap-3 pb-3 border-b border-[#F3ECF8] last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#26112C] truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-[11px] text-[#8C6D9B] font-mono">
                      {item.sku} · {item.unitsSold} sold
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#9D174D] tabular-nums shrink-0">
                    {formatBDT(item.revenue)}
                  </span>
                </div>
              ))}
              {!loading && (data?.bestSellers ?? []).length === 0 && (
                <p className="text-xs text-[#8C6D9B]">Sales data will populate as orders confirm.</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E8DCF2] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">
                Recent Customers
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="text-xs font-semibold text-[#9D174D] hover:underline cursor-pointer"
              >
                Directory
              </button>
            </div>
            <div className="space-y-3">
              {(data?.recentCustomers ?? []).slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 text-xs pb-2.5 border-b border-[#F3ECF8] last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#26112C] truncate">{c.fullName}</p>
                    <p className="text-[11px] text-[#8C6D9B] truncate">
                      {c.city} · {c.email}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#3B0D44] shrink-0">
                    {formatBDT(c.totalSpending)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
