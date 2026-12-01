import { Router } from 'express';
import { desc, eq, gte, lte, and } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  customers,
  notifications,
  orderItems,
  orders,
  payments,
  products,
  refunds,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth, requirePermission } from '../middleware/auth.ts';

export const dashboardRouter = Router();

function resolveDateRange(range: string, startStr?: string, endStr?: string): { start: Date; end: Date } {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  switch (range) {
    case 'today':
      return { start, end };
    case 'yesterday': {
      const yStart = new Date(start);
      yStart.setDate(yStart.getDate() - 1);
      const yEnd = new Date(yStart);
      yEnd.setHours(23, 59, 59, 999);
      return { start: yStart, end: yEnd };
    }
    case '7d':
      start.setDate(start.getDate() - 6);
      return { start, end };
    case '30d':
      start.setDate(start.getDate() - 29);
      return { start, end };
    case 'this_month':
      start.setDate(1);
      return { start, end };
    case 'year':
      start.setMonth(0, 1);
      return { start, end };
    case 'custom': {
      const parsedStart = startStr ? new Date(startStr) : new Date(now.getTime() - 29 * 86400000);
      const parsedEnd = endStr ? new Date(endStr) : now;
      parsedStart.setHours(0, 0, 0, 0);
      parsedEnd.setHours(23, 59, 59, 999);
      return {
        start: Number.isNaN(parsedStart.getTime()) ? start : parsedStart,
        end: Number.isNaN(parsedEnd.getTime()) ? end : parsedEnd,
      };
    }
    default:
      start.setDate(start.getDate() - 29);
      return { start, end };
  }
}

// GET /api/dashboard/overview
dashboardRouter.get(
  '/dashboard/overview',
  requireAuth,
  requirePermission('dashboard.view'),
  async (req: AuthRequest, res) => {
    try {
      const range = String(req.query.range ?? '30d');
      const startStr = req.query.start ? String(req.query.start) : undefined;
      const endStr = req.query.end ? String(req.query.end) : undefined;
      const { start, end } = resolveDateRange(range, startStr, endStr);

      const [allOrders, rangeOrders, allProducts, allCustomers, allOrderItems, unreadNotifs] =
        await Promise.all([
          db.select().from(orders).orderBy(desc(orders.createdAt)),
          db
            .select()
            .from(orders)
            .where(and(gte(orders.createdAt, start), lte(orders.createdAt, end)))
            .orderBy(desc(orders.createdAt)),
          db.select().from(products),
          db.select().from(customers).orderBy(desc(customers.createdAt)),
          db.select().from(orderItems),
          db.select().from(notifications).where(eq(notifications.isRead, false)),
        ]);

      const activeOrders = rangeOrders.filter(
        (o) => o.status !== 'Cancelled' && o.status !== 'Refunded'
      );
      const totalRevenue = activeOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

      const statusCounts = {
        Pending: 0,
        Confirmed: 0,
        Processing: 0,
        Packed: 0,
        Shipped: 0,
        Delivered: 0,
        Cancelled: 0,
        Refunded: 0,
      };
      for (const o of rangeOrders) {
        if (o.status in statusCounts) {
          statusCounts[o.status as keyof typeof statusCounts] += 1;
        }
      }

      const lowStockProducts = allProducts.filter(
        (p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold
      );
      const outOfStockProducts = allProducts.filter((p) => p.stockQuantity <= 0);

      // Aggregate Daily / Weekly / Monthly / Yearly revenue series from actual DB orders
      const dailyMap = new Map<string, { label: string; revenue: number; orders: number }>();
      const weeklyMap = new Map<string, { label: string; revenue: number; orders: number }>();
      const monthlyMap = new Map<string, { label: string; revenue: number; orders: number }>();
      const yearlyMap = new Map<string, { label: string; revenue: number; orders: number }>();

      for (const o of allOrders) {
        if (o.status === 'Cancelled' || o.status === 'Refunded') continue;
        const d = new Date(o.createdAt);
        const amount = Number(o.totalAmount || 0);

        const dayKey = d.toISOString().slice(0, 10);
        const dayEntry = dailyMap.get(dayKey) ?? {
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          revenue: 0,
          orders: 0,
        };
        dayEntry.revenue += amount;
        dayEntry.orders += 1;
        dailyMap.set(dayKey, dayEntry);

        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        const weekKey = weekStart.toISOString().slice(0, 10);
        const weekEntry = weeklyMap.get(weekKey) ?? {
          label: `Wk ${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
          revenue: 0,
          orders: 0,
        };
        weekEntry.revenue += amount;
        weekEntry.orders += 1;
        weeklyMap.set(weekKey, weekEntry);

        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthEntry = monthlyMap.get(monthKey) ?? {
          label: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          revenue: 0,
          orders: 0,
        };
        monthEntry.revenue += amount;
        monthEntry.orders += 1;
        monthlyMap.set(monthKey, monthEntry);

        const yearKey = String(d.getFullYear());
        const yearEntry = yearlyMap.get(yearKey) ?? {
          label: yearKey,
          revenue: 0,
          orders: 0,
        };
        yearEntry.revenue += amount;
        yearEntry.orders += 1;
        yearlyMap.set(yearKey, yearEntry);
      }

      const sortSeries = (map: Map<string, { label: string; revenue: number; orders: number }>) =>
        Array.from(map.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, val]) => val);

      // Best-selling products from real order_items
      const salesByProduct = new Map<
        string,
        { productId: number | null; name: string; sku: string; unitsSold: number; revenue: number }
      >();
      const validOrderIds = new Set(
        allOrders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Refunded').map((o) => o.id)
      );

      for (const item of allOrderItems) {
        if (!validOrderIds.has(item.orderId)) continue;
        const key = item.sku;
        const curr = salesByProduct.get(key) ?? {
          productId: item.productId,
          name: item.productName,
          sku: item.sku,
          unitsSold: 0,
          revenue: 0,
        };
        curr.unitsSold += item.quantity;
        curr.revenue += Number(item.lineTotal || 0);
        salesByProduct.set(key, curr);
      }

      const bestSellers = Array.from(salesByProduct.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6);

      return res.json({
        kpis: {
          totalRevenue,
          totalOrders: rangeOrders.length,
          totalCustomers: allCustomers.length,
          totalProducts: allProducts.length,
          pendingOrders: statusCounts.Pending,
          processingOrders: statusCounts.Processing + statusCounts.Confirmed + statusCounts.Packed,
          deliveredOrders: statusCounts.Delivered,
          cancelledOrders: statusCounts.Cancelled,
          lowStockProducts: lowStockProducts.length,
          outOfStockProducts: outOfStockProducts.length,
          unreadNotifications: unreadNotifs.length,
        },
        orderStats: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
        charts: {
          daily: sortSeries(dailyMap),
          weekly: sortSeries(weeklyMap),
          monthly: sortSeries(monthlyMap),
          yearly: sortSeries(yearlyMap),
        },
        bestSellers,
        recentOrders: allOrders.slice(0, 6),
        recentCustomers: allCustomers.slice(0, 5),
        stockAlerts: {
          lowStock: lowStockProducts.slice(0, 6),
          outOfStock: outOfStockProducts.slice(0, 6),
        },
      });
    } catch (error) {
      console.error('Dashboard overview error:', error);
      return res.status(500).json({ error: 'Failed to load dashboard analytics' });
    }
  }
);

// GET /api/reports/sales (and multi-report analytics)
dashboardRouter.get(
  '/reports/sales',
  requireAuth,
  requirePermission('reports.view'),
  async (req: AuthRequest, res) => {
    try {
      const range = String(req.query.range ?? '30d');
      const startStr = req.query.start ? String(req.query.start) : undefined;
      const endStr = req.query.end ? String(req.query.end) : undefined;
      const { start, end } = resolveDateRange(range, startStr, endStr);

      const [rangeOrders, allItems, allCustomers, allProducts, rangePayments, allRefunds] =
        await Promise.all([
          db
            .select()
            .from(orders)
            .where(and(gte(orders.createdAt, start), lte(orders.createdAt, end)))
            .orderBy(desc(orders.createdAt)),
          db.select().from(orderItems),
          db.select().from(customers).orderBy(desc(customers.totalSpending)),
          db.select().from(products),
          db
            .select()
            .from(payments)
            .where(and(gte(payments.transactionDate, start), lte(payments.transactionDate, end)))
            .orderBy(desc(payments.transactionDate)),
          db.select().from(refunds).orderBy(desc(refunds.createdAt)),
        ]);

      const rangeOrderIds = new Set(rangeOrders.map((o) => o.id));
      const rangeItems = allItems.filter((i) => rangeOrderIds.has(i.orderId));

      const grossRevenue = rangeOrders
        .filter((o) => o.status !== 'Cancelled' && o.status !== 'Refunded')
        .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

      const totalDiscount = rangeOrders.reduce((sum, o) => sum + Number(o.discountAmount || 0), 0);
      const totalRefunded = allRefunds.reduce((sum, r) => sum + Number(r.amount || 0), 0);

      // Revenue by payment method
      const paymentBreakdownMap = new Map<string, { method: string; count: number; amount: number }>();
      for (const p of rangePayments) {
        const entry = paymentBreakdownMap.get(p.method) ?? { method: p.method, count: 0, amount: 0 };
        entry.count += 1;
        entry.amount += Number(p.amount || 0);
        paymentBreakdownMap.set(p.method, entry);
      }

      // Product performance
      const perfMap = new Map<
        string,
        { sku: string; name: string; units: number; revenue: number }
      >();
      for (const item of rangeItems) {
        const entry = perfMap.get(item.sku) ?? {
          sku: item.sku,
          name: item.productName,
          units: 0,
          revenue: 0,
        };
        entry.units += item.quantity;
        entry.revenue += Number(item.lineTotal || 0);
        perfMap.set(item.sku, entry);
      }

      return res.json({
        dateRange: { start: start.toISOString(), end: end.toISOString() },
        summary: {
          grossRevenue,
          netRevenue: Math.max(0, grossRevenue - totalRefunded),
          totalOrders: rangeOrders.length,
          averageOrderValue: rangeOrders.length > 0 ? Math.round(grossRevenue / rangeOrders.length) : 0,
          totalDiscount,
          totalRefunded,
          totalCustomers: allCustomers.length,
          totalSkus: allProducts.length,
          totalStockUnits: allProducts.reduce((s, p) => s + p.stockQuantity, 0),
        },
        orders: rangeOrders,
        payments: rangePayments,
        paymentBreakdown: Array.from(paymentBreakdownMap.values()),
        productPerformance: Array.from(perfMap.values()).sort((a, b) => b.revenue - a.revenue),
        inventoryReport: allProducts.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          stockQuantity: p.stockQuantity,
          lowStockThreshold: p.lowStockThreshold,
          regularPrice: Number(p.regularPrice),
          inventoryValue: p.stockQuantity * Number(p.salePrice ?? p.regularPrice),
          status:
            p.stockQuantity <= 0
              ? 'Out of Stock'
              : p.stockQuantity <= p.lowStockThreshold
                ? 'Low Stock'
                : 'In Stock',
        })),
        customerReport: allCustomers,
        refundReport: allRefunds,
      });
    } catch (error) {
      console.error('Reports generation error:', error);
      return res.status(500).json({ error: 'Failed to generate reports' });
    }
  }
);
