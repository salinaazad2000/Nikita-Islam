import crypto from 'crypto';
import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  inventory,
  inventoryTransactions,
  notifications,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  products,
  productVariants,
  refunds,
} from '../../db/schema.ts';
import {
  AuthRequest,
  logAudit,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';

export const ordersRouter = Router();

const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Refunded',
] as const;

const statusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
  internalNotes: z.string().trim().max(1000).optional(),
  notifyCustomer: z.boolean().default(true),
});

const refundSchema = z.object({
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(3).max(500),
});

// GET /api/orders
ordersRouter.get(
  '/orders',
  requireAuth,
  requirePermission('orders.view'),
  async (req: AuthRequest, res) => {
    try {
      const search = String(req.query.search ?? '').trim().toLowerCase();
      const status = String(req.query.status ?? '').trim();
      const paymentStatus = String(req.query.paymentStatus ?? '').trim();

      const [allOrders, allItems, allHistory, allPayments] = await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(orderItems),
        db.select().from(orderStatusHistory).orderBy(desc(orderStatusHistory.createdAt)),
        db.select().from(payments),
      ]);

      const itemsByOrder = new Map<number, typeof allItems>();
      for (const it of allItems) {
        const list = itemsByOrder.get(it.orderId) ?? [];
        list.push(it);
        itemsByOrder.set(it.orderId, list);
      }
      const historyByOrder = new Map<number, typeof allHistory>();
      for (const h of allHistory) {
        const list = historyByOrder.get(h.orderId) ?? [];
        list.push(h);
        historyByOrder.set(h.orderId, list);
      }
      const paymentByOrder = new Map<number, (typeof allPayments)[number]>();
      for (const p of allPayments) {
        paymentByOrder.set(p.orderId, p);
      }

      let enriched = allOrders.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        discountAmount: Number(o.discountAmount),
        shippingCharge: Number(o.shippingCharge),
        totalAmount: Number(o.totalAmount),
        items: (itemsByOrder.get(o.id) ?? []).map((it) => ({
          ...it,
          unitPrice: Number(it.unitPrice),
          lineTotal: Number(it.lineTotal),
        })),
        statusHistory: historyByOrder.get(o.id) ?? [],
        payment: paymentByOrder.get(o.id) ?? null,
      }));

      if (search) {
        enriched = enriched.filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(search) ||
            o.customerName.toLowerCase().includes(search) ||
            o.customerEmail.toLowerCase().includes(search) ||
            o.customerPhone.toLowerCase().includes(search)
        );
      }
      if (status && status !== 'all') {
        enriched = enriched.filter((o) => o.status === status);
      }
      if (paymentStatus && paymentStatus !== 'all') {
        enriched = enriched.filter((o) => o.paymentStatus === paymentStatus);
      }

      return res.json(enriched);
    } catch (error) {
      console.error('Fetch orders error:', error);
      return res.status(500).json({ error: 'Failed to load orders' });
    }
  }
);

// GET /api/orders/:id
ordersRouter.get(
  '/orders/:id',
  requireAuth,
  requirePermission('orders.view'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid order ID' });
    try {
      const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!order) return res.status(404).json({ error: 'Order not found' });

      const [items, history, orderPayments, orderRefunds] = await Promise.all([
        db.select().from(orderItems).where(eq(orderItems.orderId, id)),
        db
          .select()
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, id))
          .orderBy(desc(orderStatusHistory.createdAt)),
        db.select().from(payments).where(eq(payments.orderId, id)),
        db.select().from(refunds).where(eq(refunds.orderId, id)),
      ]);

      return res.json({
        ...order,
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discountAmount),
        shippingCharge: Number(order.shippingCharge),
        totalAmount: Number(order.totalAmount),
        items,
        statusHistory: history,
        payments: orderPayments,
        refunds: orderRefunds,
      });
    } catch (error) {
      console.error('Fetch single order error:', error);
      return res.status(500).json({ error: 'Failed to load order details' });
    }
  }
);

// PATCH /api/orders/:id/status (Transactional stock reservation / restoration + audit + notification)
ordersRouter.patch(
  '/orders/:id/status',
  requireAuth,
  requirePermission('orders.manage'),
  async (req: AuthRequest, res) => {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'Invalid order ID' });
    }

    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid status payload', issues: parsed.error.issues });
    }

    const { status: nextStatus, note, internalNotes, notifyCustomer } = parsed.data;
    const actor = req.adminUser!.email;

    try {
      const updatedOrder = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, orderId))
          .limit(1);

        if (!existing) {
          throw new Error('ORDER_NOT_FOUND');
        }

        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, orderId));

        let stockReserved = existing.stockReserved;

        // Reserve stock atomically when transitioning into Confirmed/Processing/Packed/Shipped/Delivered
        const shouldReserve =
          !stockReserved &&
          ['Confirmed', 'Processing', 'Packed', 'Shipped', 'Delivered'].includes(nextStatus);

        if (shouldReserve) {
          for (const item of items) {
            if (!item.productId) continue;
            const [prod] = await tx
              .select()
              .from(products)
              .where(eq(products.id, item.productId))
              .limit(1);

            if (!prod || prod.stockQuantity < item.quantity) {
              throw new Error(
                `INSUFFICIENT_STOCK:${item.productName} (Available: ${prod?.stockQuantity ?? 0})`
              );
            }

            const newQty = prod.stockQuantity - item.quantity;
            await tx
              .update(products)
              .set({ stockQuantity: newQty, updatedAt: new Date() })
              .where(eq(products.id, prod.id));

            // Deduct from matching inventory record if present
            const invRows = await tx
              .select()
              .from(inventory)
              .where(eq(inventory.productId, prod.id));
            const matchingInv =
              invRows.find((r) => r.size === item.size && r.color === item.color) ?? invRows[0];

            if (matchingInv) {
              const prevInv = matchingInv.quantityAvailable;
              const nextInv = Math.max(0, prevInv - item.quantity);
              await tx
                .update(inventory)
                .set({
                  quantityAvailable: nextInv,
                  quantityReserved: matchingInv.quantityReserved + item.quantity,
                  updatedAt: new Date(),
                })
                .where(eq(inventory.id, matchingInv.id));

              if (matchingInv.variantId) {
                await tx
                  .update(productVariants)
                  .set({ stockQuantity: nextInv })
                  .where(eq(productVariants.id, matchingInv.variantId));
              }

              await tx.insert(inventoryTransactions).values({
                inventoryId: matchingInv.id,
                productId: prod.id,
                type: 'reservation',
                quantityChange: -item.quantity,
                previousQuantity: prevInv,
                newQuantity: nextInv,
                referenceType: 'order',
                referenceId: existing.orderNumber,
                notes: `Reserved upon order status ${nextStatus}`,
                performedBy: actor,
              });
            }

            // Trigger Low/Out of Stock notifications
            if (newQty <= prod.lowStockThreshold) {
              await tx.insert(notifications).values({
                type: newQty === 0 ? 'out_of_stock' : 'low_stock',
                title:
                  newQty === 0
                    ? `Out of Stock — ${prod.name}`
                    : `Low Stock Alert — ${prod.name}`,
                message: `Order ${existing.orderNumber} reduced stock to ${newQty} unit(s).`,
                severity: newQty === 0 ? 'critical' : 'warning',
                referenceType: 'product',
                referenceId: prod.sku,
              });
            }
          }
          stockReserved = true;
        }

        // Restore reserved stock when cancelling an eligible order (not already delivered)
        const shouldRestore =
          stockReserved &&
          nextStatus === 'Cancelled' &&
          existing.status !== 'Delivered' &&
          existing.status !== 'Cancelled';

        if (shouldRestore) {
          for (const item of items) {
            if (!item.productId) continue;
            const [prod] = await tx
              .select()
              .from(products)
              .where(eq(products.id, item.productId))
              .limit(1);
            if (!prod) continue;

            const restoredQty = prod.stockQuantity + item.quantity;
            await tx
              .update(products)
              .set({ stockQuantity: restoredQty, updatedAt: new Date() })
              .where(eq(products.id, prod.id));

            const invRows = await tx
              .select()
              .from(inventory)
              .where(eq(inventory.productId, prod.id));
            const matchingInv =
              invRows.find((r) => r.size === item.size && r.color === item.color) ?? invRows[0];

            if (matchingInv) {
              const prevInv = matchingInv.quantityAvailable;
              const nextInv = prevInv + item.quantity;
              await tx
                .update(inventory)
                .set({
                  quantityAvailable: nextInv,
                  quantityReserved: Math.max(0, matchingInv.quantityReserved - item.quantity),
                  updatedAt: new Date(),
                })
                .where(eq(inventory.id, matchingInv.id));

              if (matchingInv.variantId) {
                await tx
                  .update(productVariants)
                  .set({ stockQuantity: nextInv })
                  .where(eq(productVariants.id, matchingInv.variantId));
              }

              await tx.insert(inventoryTransactions).values({
                inventoryId: matchingInv.id,
                productId: prod.id,
                type: 'release',
                quantityChange: item.quantity,
                previousQuantity: prevInv,
                newQuantity: nextInv,
                referenceType: 'order',
                referenceId: existing.orderNumber,
                notes: 'Restored reserved stock after order cancellation',
                performedBy: actor,
              });
            }
          }
          stockReserved = false;
        }

        const nextPaymentStatus =
          nextStatus === 'Delivered' && existing.paymentMethod === 'Cash on Delivery'
            ? 'Paid'
            : existing.paymentStatus;

        const [saved] = await tx
          .update(orders)
          .set({
            status: nextStatus,
            paymentStatus: nextPaymentStatus,
            stockReserved,
            internalNotes: internalNotes !== undefined ? internalNotes : existing.internalNotes,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, orderId))
          .returning();

        // Sync COD payment record if delivered
        if (nextPaymentStatus === 'Paid' && existing.paymentStatus !== 'Paid') {
          await tx
            .update(payments)
            .set({ status: 'Paid', verifiedServerSide: true })
            .where(eq(payments.orderId, orderId));
        }

        await tx.insert(orderStatusHistory).values({
          orderId,
          previousStatus: existing.status,
          newStatus: nextStatus,
          note: note || `Status updated from ${existing.status} to ${nextStatus}`,
          changedBy: actor,
          customerNotified: notifyCustomer,
        });

        if (nextStatus === 'Cancelled') {
          await tx.insert(notifications).values({
            type: 'order_cancelled',
            title: `Order Cancelled — ${existing.orderNumber}`,
            message: `${existing.customerName}'s order was cancelled by ${actor}.${shouldRestore ? ' Reserved stock restored.' : ''}`,
            severity: 'warning',
            referenceType: 'order',
            referenceId: existing.orderNumber,
          });
        }

        return saved;
      });

      await logAudit({
        adminEmail: actor,
        adminRole: req.adminUser!.roleName,
        action: 'ORDER_STATUS_UPDATED',
        module: 'orders',
        targetId: updatedOrder.orderNumber,
        details: `Updated order ${updatedOrder.orderNumber} to ${nextStatus}`,
        req,
      });

      return res.json(updatedOrder);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg === 'ORDER_NOT_FOUND') {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (msg.startsWith('INSUFFICIENT_STOCK:')) {
        return res.status(409).json({
          error: `Cannot confirm order due to insufficient stock for ${msg.replace('INSUFFICIENT_STOCK:', '')}`,
        });
      }
      console.error('Order status update error:', error);
      return res.status(500).json({ error: 'Failed to update order status' });
    }
  }
);

// GET /api/payments
ordersRouter.get(
  '/payments',
  requireAuth,
  requirePermission('payments.view'),
  async (req: AuthRequest, res) => {
    try {
      const statusFilter = String(req.query.status ?? '').trim();
      const methodFilter = String(req.query.method ?? '').trim();

      const [allPayments, allRefunds] = await Promise.all([
        db.select().from(payments).orderBy(desc(payments.transactionDate)),
        db.select().from(refunds).orderBy(desc(refunds.createdAt)),
      ]);

      const refundsByPayment = new Map<number, typeof allRefunds>();
      for (const r of allRefunds) {
        const list = refundsByPayment.get(r.paymentId) ?? [];
        list.push(r);
        refundsByPayment.set(r.paymentId, list);
      }

      let rows = allPayments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        refunds: (refundsByPayment.get(p.id) ?? []).map((r) => ({
          ...r,
          amount: Number(r.amount),
        })),
      }));

      if (statusFilter && statusFilter !== 'all') {
        rows = rows.filter((p) => p.status === statusFilter);
      }
      if (methodFilter && methodFilter !== 'all') {
        rows = rows.filter((p) => p.method === methodFilter);
      }

      const sslConfigured = Boolean(
        process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWD
      );

      return res.json({
        items: rows,
        gatewayConfig: {
          provider: 'SSLCOMMERZ',
          configured: sslConfigured,
          mode: process.env.SSLCOMMERZ_IS_LIVE === 'true' ? 'Live' : 'Sandbox',
        },
      });
    } catch (error) {
      console.error('Fetch payments error:', error);
      return res.status(500).json({ error: 'Failed to load payments' });
    }
  }
);

// POST /api/payments/:id/verify — Server-side verification (never trust frontend blindly)
ordersRouter.post(
  '/payments/:id/verify',
  requireAuth,
  requirePermission('payments.view'),
  async (req: AuthRequest, res) => {
    const paymentId = Number(req.params.id);
    if (!Number.isInteger(paymentId) || paymentId <= 0) {
      return res.status(400).json({ error: 'Invalid payment ID' });
    }

    try {
      const [payment] = await db
        .select()
        .from(payments)
        .where(eq(payments.id, paymentId))
        .limit(1);
      if (!payment) return res.status(404).json({ error: 'Payment not found' });

      if (payment.status === 'Paid' && payment.verifiedServerSide) {
        return res.status(409).json({ error: 'Payment is already verified and settled' });
      }

      const storeId = process.env.SSLCOMMERZ_STORE_ID;
      const storePasswd = process.env.SSLCOMMERZ_STORE_PASSWD;
      const valId = String(req.body.val_id ?? payment.gatewayValId ?? '').trim();

      let verifiedMethod = 'COD_SETTLEMENT';
      let gatewayMeta: Record<string, unknown> = { verifiedBy: req.adminUser!.email };

      if (payment.method !== 'Cash on Delivery') {
        if (storeId && storePasswd && valId) {
          // Real server-to-server SSLCOMMERZ Validation API call
          const baseUrl =
            process.env.SSLCOMMERZ_IS_LIVE === 'true'
              ? 'https://securepay.sslcommerz.com'
              : 'https://sandbox.sslcommerz.com';
          const verifyUrl = `${baseUrl}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(storePasswd)}&format=json`;
          const gwRes = await fetch(verifyUrl);
          const gwData = (await gwRes.json()) as { status?: string; amount?: string };
          if (gwData.status !== 'VALID' && gwData.status !== 'VALIDATED') {
            return res.status(400).json({ error: 'SSLCOMMERZ server validation failed' });
          }
          verifiedMethod = 'SSLCOMMERZ_API';
          gatewayMeta = { ...gwData, verifiedMethod };
        } else {
          // Accountant manual bank/MFS settlement verification when live gateway credentials aren't configured
          verifiedMethod = 'ACCOUNTANT_RECONCILED';
          gatewayMeta = {
            verifiedMethod,
            reconciledBy: req.adminUser!.email,
            note: 'Verified against MFS/Bank statement (configure SSLCOMMERZ_STORE_ID & SSLCOMMERZ_STORE_PASSWD for automated IPN validation)',
          };
        }
      }

      const updated = await db.transaction(async (tx) => {
        const [savedPayment] = await tx
          .update(payments)
          .set({
            status: 'Paid',
            verifiedServerSide: true,
            gatewayValId: valId || `VER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            gatewayMetadata: gatewayMeta,
          })
          .where(eq(payments.id, paymentId))
          .returning();

        await tx
          .update(orders)
          .set({ paymentStatus: 'Paid', updatedAt: new Date() })
          .where(eq(orders.id, payment.orderId));

        await tx.insert(notifications).values({
          type: 'payment_received',
          title: `Payment Verified — ${payment.transactionId}`,
          message: `${payment.method} payment of BDT ${Number(payment.amount).toLocaleString()} confirmed for ${payment.orderNumber}.`,
          severity: 'success',
          referenceType: 'payment',
          referenceId: payment.transactionId,
        });

        return savedPayment;
      });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'PAYMENT_VERIFIED',
        module: 'payments',
        targetId: payment.transactionId,
        details: `Verified payment ${payment.transactionId} (${verifiedMethod})`,
        req,
      });

      return res.json(updated);
    } catch (error) {
      console.error('Payment verification error:', error);
      return res.status(500).json({ error: 'Failed to verify payment' });
    }
  }
);

// POST /api/payments/:id/refund — Transactional Refund Processing
ordersRouter.post(
  '/payments/:id/refund',
  requireAuth,
  requirePermission('payments.refund'),
  async (req: AuthRequest, res) => {
    const paymentId = Number(req.params.id);
    if (!Number.isInteger(paymentId) || paymentId <= 0) {
      return res.status(400).json({ error: 'Invalid payment ID' });
    }

    const parsed = refundSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid refund request', issues: parsed.error.issues });
    }

    const { amount, reason } = parsed.data;
    const actor = req.adminUser!.email;

    try {
      const result = await db.transaction(async (tx) => {
        const [payment] = await tx
          .select()
          .from(payments)
          .where(eq(payments.id, paymentId))
          .limit(1);

        if (!payment) throw new Error('PAYMENT_NOT_FOUND');
        if (payment.status !== 'Paid' && payment.status !== 'Partially Refunded') {
          throw new Error('PAYMENT_NOT_REFUNDABLE');
        }

        const existingRefunds = await tx
          .select()
          .from(refunds)
          .where(eq(refunds.paymentId, paymentId));
        const alreadyRefunded = existingRefunds.reduce((s, r) => s + Number(r.amount), 0);
        const totalPaid = Number(payment.amount);

        if (alreadyRefunded + amount > totalPaid) {
          throw new Error(`EXCEEDS_PAID_AMOUNT:${totalPaid - alreadyRefunded}`);
        }

        const [refundRow] = await tx
          .insert(refunds)
          .values({
            paymentId,
            orderId: payment.orderId,
            amount: String(amount),
            reason,
            status: 'Processed',
            processedBy: actor,
          })
          .returning();

        const isFull = alreadyRefunded + amount >= totalPaid;
        await tx
          .update(payments)
          .set({
            status: isFull ? 'Refunded' : 'Partially Refunded',
            refundStatus: isFull ? 'Full' : 'Partial',
          })
          .where(eq(payments.id, paymentId));

        await tx
          .update(orders)
          .set({
            status: isFull ? 'Refunded' : sql`${orders.status}`,
            paymentStatus: isFull ? 'Refunded' : 'Partially Refunded',
            updatedAt: new Date(),
          })
          .where(eq(orders.id, payment.orderId));

        await tx.insert(orderStatusHistory).values({
          orderId: payment.orderId,
          previousStatus: payment.status,
          newStatus: isFull ? 'Refunded' : 'Partially Refunded',
          note: `Refund of BDT ${amount.toLocaleString()} processed. Reason: ${reason}`,
          changedBy: actor,
          customerNotified: true,
        });

        await tx.insert(notifications).values({
          type: 'refund_request',
          title: `Refund Processed — ${payment.orderNumber}`,
          message: `BDT ${amount.toLocaleString()} refunded for ${payment.customerName} (${reason}).`,
          severity: 'warning',
          referenceType: 'order',
          referenceId: payment.orderNumber,
        });

        return refundRow;
      });

      await logAudit({
        adminEmail: actor,
        adminRole: req.adminUser!.roleName,
        action: 'REFUND_PROCESSED',
        module: 'payments',
        targetId: paymentId,
        details: `Processed refund of BDT ${amount} for payment #${paymentId}: ${reason}`,
        req,
      });

      return res.status(201).json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg === 'PAYMENT_NOT_FOUND') return res.status(404).json({ error: 'Payment not found' });
      if (msg === 'PAYMENT_NOT_REFUNDABLE') {
        return res.status(400).json({ error: 'Only Paid or Partially Refunded transactions can be refunded' });
      }
      if (msg.startsWith('EXCEEDS_PAID_AMOUNT:')) {
        return res.status(400).json({
          error: `Refund amount exceeds remaining refundable balance (BDT ${msg.split(':')[1]})`,
        });
      }
      console.error('Refund error:', error);
      return res.status(500).json({ error: 'Failed to process refund' });
    }
  }
);
