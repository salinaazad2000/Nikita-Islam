import crypto from 'crypto';
import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  categories,
  coupons,
  couponUsage,
  customers,
  notifications,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  productImages,
  products,
  productVariants,
  websiteSettings,
} from '../../db/schema.ts';

export const storefrontRouter = Router();

// GET /api/store/bootstrap — Live storefront products, categories & website settings from PostgreSQL
storefrontRouter.get('/bootstrap', async (_req, res) => {
  try {
    const [settingsRows, catRows, prodRows, imgRows, variantRows] = await Promise.all([
      db.select().from(websiteSettings).limit(1),
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder)),
      db.select().from(products).where(eq(products.status, 'published')).orderBy(desc(products.isFeatured), desc(products.createdAt)),
      db.select().from(productImages).orderBy(asc(productImages.sortOrder)),
      db.select().from(productVariants),
    ]);

    const imgMap = new Map<number, typeof imgRows>();
    for (const img of imgRows) {
      const list = imgMap.get(img.productId) ?? [];
      list.push(img);
      imgMap.set(img.productId, list);
    }
    const varMap = new Map<number, typeof variantRows>();
    for (const v of variantRows) {
      const list = varMap.get(v.productId) ?? [];
      list.push(v);
      varMap.set(v.productId, list);
    }

    const s = settingsRows[0];
    return res.json({
      settings: s
        ? {
            ...s,
            shippingChargeDhaka: Number(s.shippingChargeDhaka),
            shippingChargeOutside: Number(s.shippingChargeOutside),
            freeShippingThreshold: Number(s.freeShippingThreshold),
          }
        : null,
      categories: catRows,
      products: prodRows.map((p) => ({
        ...p,
        regularPrice: Number(p.regularPrice),
        salePrice: p.salePrice !== null ? Number(p.salePrice) : null,
        images: imgMap.get(p.id) ?? [],
        variants: varMap.get(p.id) ?? [],
      })),
    });
  } catch (error) {
    console.error('Storefront bootstrap error:', error);
    return res.status(500).json({ error: 'Failed to load storefront catalog' });
  }
});

// POST /api/store/coupons/validate
storefrontRouter.post('/coupons/validate', async (req, res) => {
  const parsed = z
    .object({
      code: z.string().trim().min(2).transform((v) => v.toUpperCase()),
      subtotal: z.coerce.number().positive(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid coupon request' });

  try {
    const [coupon] = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, parsed.data.code))
      .limit(1);

    if (!coupon || !coupon.isActive) {
      return res.status(404).json({ error: 'Invalid or inactive coupon code' });
    }
    const now = new Date();
    if (now < new Date(coupon.startDate) || now > new Date(coupon.expiryDate)) {
      return res.status(400).json({ error: 'This coupon has expired or is not yet active' });
    }
    if (coupon.usedCount >= coupon.usageLimit) {
      return res.status(400).json({ error: 'Coupon usage limit reached' });
    }
    const minPurchase = Number(coupon.minPurchaseAmount);
    if (parsed.data.subtotal < minPurchase) {
      return res.status(400).json({
        error: `Minimum purchase of BDT ${minPurchase.toLocaleString()} required`,
      });
    }

    let discount =
      coupon.discountType === 'percentage'
        ? Math.round((parsed.data.subtotal * Number(coupon.discountValue)) / 100)
        : Number(coupon.discountValue);

    if (coupon.maxDiscountAmount !== null) {
      discount = Math.min(discount, Number(coupon.maxDiscountAmount));
    }

    return res.json({
      valid: true,
      code: coupon.code,
      campaignName: coupon.campaignName,
      discountAmount: discount,
    });
  } catch (error) {
    console.error('Coupon validation error:', error);
    return res.status(500).json({ error: 'Failed to validate coupon' });
  }
});

// GET /api/store/orders/track/:orderNumber — Public order status & expected delivery lookup
storefrontRouter.get('/orders/track/:orderNumber', async (req, res) => {
  const orderNumber = String(req.params.orderNumber ?? '').trim().toUpperCase();
  if (!orderNumber || orderNumber.length < 4 || orderNumber.length > 40) {
    return res.status(400).json({ error: 'Please enter a valid Order ID (e.g., NIK-2026-0001)' });
  }
  try {
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber))
      .limit(1);

    if (!order) {
      return res.status(404).json({ error: `Order ${orderNumber} was not found.` });
    }

    const [history, items] = await Promise.all([
      db
        .select({
          newStatus: orderStatusHistory.newStatus,
          note: orderStatusHistory.note,
          createdAt: orderStatusHistory.createdAt,
        })
        .from(orderStatusHistory)
        .where(eq(orderStatusHistory.orderId, order.id))
        .orderBy(desc(orderStatusHistory.createdAt)),
      db
        .select({
          productName: orderItems.productName,
          size: orderItems.size,
          color: orderItems.color,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, order.id)),
    ]);

    return res.json({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      totalAmount: Number(order.totalAmount),
      shippingCity: order.shippingCity,
      expectedDeliveryDate: order.expectedDeliveryDate,
      createdAt: order.createdAt,
      items,
      history,
    });
  } catch (error) {
    console.error('Order tracking error:', error);
    return res.status(500).json({ error: 'Unable to track order right now' });
  }
});

// POST /api/store/orders — Customer checkout writing directly to the shared PostgreSQL DB
const checkoutSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(80).optional(),
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().email().transform((v) => v.toLowerCase()),
  customerPhone: z.string().trim().min(7).max(30),
  shippingAddress: z.string().trim().min(5).max(400),
  shippingCity: z.string().trim().min(2).max(80).default('Dhaka'),
  paymentMethod: z.enum([
    'bKash',
    'Nagad',
    'Rocket',
    'Visa',
    'MasterCard',
    'Cash on Delivery',
  ]),
  couponCode: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        size: z.string().trim().min(1),
        color: z.string().trim().min(1),
        quantity: z.coerce.number().int().min(1).max(20),
      })
    )
    .min(1),
});

storefrontRouter.post('/orders', async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid order submission', issues: parsed.error.issues });
  }
  const data = parsed.data;

  try {
    // Prevent duplicate submission with idempotency key
    if (data.idempotencyKey) {
      const [dup] = await db
        .select()
        .from(orders)
        .where(eq(orders.idempotencyKey, data.idempotencyKey))
        .limit(1);
      if (dup) return res.status(200).json(dup);
    }

    const createdOrder = await db.transaction(async (tx) => {
      // Server-side price & stock verification
      let subtotal = 0;
      const verifiedItems: {
        productId: number;
        productName: string;
        sku: string;
        size: string;
        color: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }[] = [];

      for (const reqItem of data.items) {
        const [prod] = await tx
          .select()
          .from(products)
          .where(eq(products.id, reqItem.productId))
          .limit(1);

        if (!prod || prod.status !== 'published') {
          throw new Error(`PRODUCT_UNAVAILABLE:${reqItem.productId}`);
        }
        if (prod.stockQuantity < reqItem.quantity) {
          throw new Error(`OUT_OF_STOCK:${prod.name}`);
        }

        const unitPrice = Number(prod.salePrice ?? prod.regularPrice);
        const lineTotal = unitPrice * reqItem.quantity;
        subtotal += lineTotal;

        verifiedItems.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          size: reqItem.size,
          color: reqItem.color,
          unitPrice,
          quantity: reqItem.quantity,
          lineTotal,
        });
      }

      // Shipping calculation from live website_settings
      const [settings] = await tx.select().from(websiteSettings).limit(1);
      const dhakaFee = Number(settings?.shippingChargeDhaka ?? 80);
      const outsideFee = Number(settings?.shippingChargeOutside ?? 150);
      const freeThreshold = Number(settings?.freeShippingThreshold ?? 5000);
      const shippingCharge =
        subtotal >= freeThreshold
          ? 0
          : data.shippingCity.toLowerCase().includes('dhaka')
            ? dhakaFee
            : outsideFee;

      // Server-side coupon validation
      let discountAmount = 0;
      let appliedCouponId: number | null = null;
      let appliedCouponCode: string | null = null;

      if (data.couponCode) {
        const upperCode = data.couponCode.trim().toUpperCase();
        const [c] = await tx.select().from(coupons).where(eq(coupons.code, upperCode)).limit(1);
        const now = new Date();
        if (
          c &&
          c.isActive &&
          now >= new Date(c.startDate) &&
          now <= new Date(c.expiryDate) &&
          c.usedCount < c.usageLimit &&
          subtotal >= Number(c.minPurchaseAmount)
        ) {
          discountAmount =
            c.discountType === 'percentage'
              ? Math.round((subtotal * Number(c.discountValue)) / 100)
              : Number(c.discountValue);
          if (c.maxDiscountAmount !== null) {
            discountAmount = Math.min(discountAmount, Number(c.maxDiscountAmount));
          }
          appliedCouponId = c.id;
          appliedCouponCode = c.code;
        }
      }

      const totalAmount = Math.max(0, subtotal - discountAmount + shippingCharge);

      // Upsert Customer
      const [existingCust] = await tx
        .select()
        .from(customers)
        .where(eq(customers.email, data.customerEmail))
        .limit(1);

      let customerId: number;
      if (existingCust) {
        customerId = existingCust.id;
        await tx
          .update(customers)
          .set({
            fullName: data.customerName,
            phone: data.customerPhone,
            defaultAddress: data.shippingAddress,
            city: data.shippingCity,
            totalOrders: existingCust.totalOrders + 1,
            totalSpending: String(Number(existingCust.totalSpending) + totalAmount),
            updatedAt: new Date(),
          })
          .where(eq(customers.id, existingCust.id));
      } else {
        const [newCust] = await tx
          .insert(customers)
          .values({
            fullName: data.customerName,
            email: data.customerEmail,
            phone: data.customerPhone,
            defaultAddress: data.shippingAddress,
            city: data.shippingCity,
            totalOrders: 1,
            totalSpending: String(totalAmount),
          })
          .returning();
        customerId = newCust.id;

        await tx.insert(notifications).values({
          type: 'new_customer',
          title: `New Customer Registered — ${newCust.fullName}`,
          message: `${newCust.email} (${newCust.city}) joined NIKITA.`,
          severity: 'info',
          referenceType: 'customer',
          referenceId: String(newCust.id),
        });
      }

      // Generate unique sequential NIK-2026-XXXX Order ID
      const existingOrderCount = (await tx.select({ id: orders.id }).from(orders)).length;
      const year = new Date().getFullYear();
      const orderNumber = `NIK-${year}-${String(existingOrderCount + 1).padStart(4, '0')}`;

      const expectedDate = new Date();
      expectedDate.setDate(
        expectedDate.getDate() + (data.shippingCity.toLowerCase().includes('dhaka') ? 2 : 4)
      );
      const expectedDeliveryDate = expectedDate.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      const [orderRow] = await tx
        .insert(orders)
        .values({
          orderNumber,
          idempotencyKey: data.idempotencyKey ?? null,
          customerId,
          customerName: data.customerName,
          customerEmail: data.customerEmail,
          customerPhone: data.customerPhone,
          shippingAddress: data.shippingAddress,
          shippingCity: data.shippingCity,
          status: 'Pending',
          paymentMethod: data.paymentMethod,
          paymentStatus: 'Pending',
          subtotal: String(subtotal),
          discountAmount: String(discountAmount),
          shippingCharge: String(shippingCharge),
          totalAmount: String(totalAmount),
          couponCode: appliedCouponCode,
          stockReserved: false,
          expectedDeliveryDate,
        })
        .returning();

      await tx.insert(orderItems).values(
        verifiedItems.map((it) => ({
          orderId: orderRow.id,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          size: it.size,
          color: it.color,
          unitPrice: String(it.unitPrice),
          quantity: it.quantity,
          lineTotal: String(it.lineTotal),
        }))
      );

      await tx.insert(orderStatusHistory).values({
        orderId: orderRow.id,
        previousStatus: null,
        newStatus: 'Pending',
        note: 'Order placed via NIKITA Luxury Storefront',
        changedBy: data.customerEmail,
        customerNotified: true,
      });

      // Record pending payment transaction (never marked Paid by frontend alone)
      const txnId = `TXN-NIK-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      await tx.insert(payments).values({
        transactionId: txnId,
        orderId: orderRow.id,
        orderNumber: orderRow.orderNumber,
        customerName: orderRow.customerName,
        method: data.paymentMethod,
        gateway: data.paymentMethod === 'Cash on Delivery' ? 'COD' : 'SSLCOMMERZ',
        amount: String(totalAmount),
        status: 'Pending',
        refundStatus: 'None',
        verifiedServerSide: false,
      });

      if (appliedCouponId) {
        await tx
          .update(coupons)
          .set({ usedCount: (await tx.select().from(coupons).where(eq(coupons.id, appliedCouponId)))[0].usedCount + 1 })
          .where(eq(coupons.id, appliedCouponId));

        await tx.insert(couponUsage).values({
          couponId: appliedCouponId,
          customerId,
          orderId: orderRow.id,
          discountApplied: String(discountAmount),
        });
      }

      await tx.insert(notifications).values({
        type: 'new_order',
        title: `New Order Received — ${orderRow.orderNumber}`,
        message: `${data.customerName} placed a ${data.paymentMethod} order for BDT ${totalAmount.toLocaleString()}.`,
        severity: 'info',
        referenceType: 'order',
        referenceId: orderRow.orderNumber,
      });

      return orderRow;
    });

    return res.status(201).json(createdOrder);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('OUT_OF_STOCK:')) {
      return res.status(409).json({
        error: `Selected item is out of stock: ${msg.replace('OUT_OF_STOCK:', '')}`,
      });
    }
    if (msg.startsWith('PRODUCT_UNAVAILABLE:')) {
      return res.status(400).json({ error: 'One or more products in your bag are unavailable' });
    }
    console.error('Storefront order creation error:', error);
    return res.status(500).json({ error: 'Failed to place order' });
  }
});
