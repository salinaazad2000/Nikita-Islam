import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  adminActivityLogs,
  adminUsers,
  customers,
  inventory,
  inventoryTransactions,
  notifications,
  orders,
  permissions,
  products,
  productVariants,
  rolePermissions,
  roles,
  websiteSettings,
} from '../../db/schema.ts';
import {
  AuthRequest,
  logAudit,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';

export const operationsRouter = Router();

// ==================== ADMIN SESSION & PROFILE ====================
operationsRouter.get('/admin/me', requireAuth, async (req: AuthRequest, res) => {
  await logAudit({
    adminEmail: req.adminUser!.email,
    adminRole: req.adminUser!.roleName,
    action: 'LOGIN_SUCCESS',
    module: 'security',
    details: 'Admin session verified via Firebase Auth',
    req,
  });
  return res.json({ admin: req.adminUser });
});

operationsRouter.patch('/admin/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30).optional().nullable(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile details' });
  }
  try {
    const [updated] = await db
      .update(adminUsers)
      .set({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone ?? null,
        updatedAt: new Date(),
      })
      .where(eq(adminUsers.id, req.adminUser!.id))
      .returning();

    await logAudit({
      adminEmail: req.adminUser!.email,
      adminRole: req.adminUser!.roleName,
      action: 'PROFILE_UPDATED',
      module: 'security',
      targetId: req.adminUser!.id,
      details: `Updated own admin profile (${parsed.data.fullName})`,
      req,
    });

    return res.json(updated);
  } catch (error) {
    console.error('Profile update error:', error);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

operationsRouter.post('/admin/logout', requireAuth, async (req: AuthRequest, res) => {
  await logAudit({
    adminEmail: req.adminUser!.email,
    adminRole: req.adminUser!.roleName,
    action: 'LOGOUT',
    module: 'security',
    details: 'Admin signed out cleanly',
    req,
  });
  return res.json({ ok: true });
});

// ==================== CUSTOMERS ====================
operationsRouter.get(
  '/customers',
  requireAuth,
  requirePermission('customers.manage'),
  async (req: AuthRequest, res) => {
    try {
      const search = String(req.query.search ?? '').trim().toLowerCase();
      const statusFilter = String(req.query.status ?? '').trim();

      const [allCustomers, allOrders] = await Promise.all([
        db.select().from(customers).orderBy(desc(customers.createdAt)),
        db.select().from(orders).orderBy(desc(orders.createdAt)),
      ]);

      const ordersByCustomer = new Map<number, typeof allOrders>();
      for (const o of allOrders) {
        if (!o.customerId) continue;
        const list = ordersByCustomer.get(o.customerId) ?? [];
        list.push(o);
        ordersByCustomer.set(o.customerId, list);
      }

      let rows = allCustomers.map((c) => {
        const custOrders = ordersByCustomer.get(c.id) ?? [];
        const calculatedSpend = custOrders
          .filter((o) => o.status !== 'Cancelled' && o.status !== 'Refunded')
          .reduce((s, o) => s + Number(o.totalAmount || 0), 0);

        return {
          ...c,
          totalOrders: custOrders.length > 0 ? custOrders.length : c.totalOrders,
          totalSpending: custOrders.length > 0 ? calculatedSpend : Number(c.totalSpending),
          orderHistory: custOrders.map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            status: o.status,
            paymentStatus: o.paymentStatus,
            totalAmount: Number(o.totalAmount),
            createdAt: o.createdAt,
          })),
        };
      });

      if (search) {
        rows = rows.filter(
          (c) =>
            c.fullName.toLowerCase().includes(search) ||
            c.email.toLowerCase().includes(search) ||
            c.phone.toLowerCase().includes(search) ||
            c.city.toLowerCase().includes(search)
        );
      }
      if (statusFilter && statusFilter !== 'all') {
        rows = rows.filter((c) => c.status === statusFilter);
      }

      return res.json(rows);
    } catch (error) {
      console.error('Fetch customers error:', error);
      return res.status(500).json({ error: 'Failed to fetch customers' });
    }
  }
);

operationsRouter.patch(
  '/customers/:id',
  requireAuth,
  requirePermission('customers.manage'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });

    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(120).optional(),
        phone: z.string().trim().min(6).max(30).optional(),
        defaultAddress: z.string().trim().max(400).optional(),
        city: z.string().trim().max(80).optional(),
        status: z.enum(['active', 'inactive', 'blocked']).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid customer update payload' });
    }

    try {
      const [updated] = await db
        .update(customers)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(customers.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Customer not found' });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'CUSTOMER_UPDATED',
        module: 'customers',
        targetId: id,
        details: `Updated customer profile ${updated.fullName} (status: ${updated.status})`,
        req,
      });

      return res.json(updated);
    } catch (error) {
      console.error('Update customer error:', error);
      return res.status(500).json({ error: 'Failed to update customer' });
    }
  }
);

// ==================== INVENTORY ====================
operationsRouter.get(
  '/inventory',
  requireAuth,
  requirePermission('inventory.manage'),
  async (_req, res) => {
    try {
      const [invRows, allProducts, recentTx] = await Promise.all([
        db.select().from(inventory).orderBy(desc(inventory.updatedAt)),
        db.select().from(products),
        db
          .select()
          .from(inventoryTransactions)
          .orderBy(desc(inventoryTransactions.createdAt))
          .limit(50),
      ]);

      const prodMap = new Map(allProducts.map((p) => [p.id, p]));
      const items = invRows.map((row) => {
        const prod = prodMap.get(row.productId);
        return {
          ...row,
          productName: prod?.name ?? 'Unknown Product',
          productSku: prod?.sku ?? '—',
          productTotalStock: prod?.stockQuantity ?? row.quantityAvailable,
          status:
            row.quantityAvailable <= 0
              ? 'Out of Stock'
              : row.quantityAvailable <= row.lowStockThreshold
                ? 'Low Stock'
                : 'Healthy',
        };
      });

      const summary = {
        totalAvailableStock: items.reduce((s, r) => s + r.quantityAvailable, 0),
        totalReservedStock: items.reduce((s, r) => s + r.quantityReserved, 0),
        lowStockCount: items.filter((r) => r.status === 'Low Stock').length,
        outOfStockCount: items.filter((r) => r.status === 'Out of Stock').length,
      };

      const transactions = recentTx.map((t) => ({
        ...t,
        productName: prodMap.get(t.productId)?.name ?? 'Product',
        productSku: prodMap.get(t.productId)?.sku ?? '—',
      }));

      return res.json({ summary, items, transactions });
    } catch (error) {
      console.error('Fetch inventory error:', error);
      return res.status(500).json({ error: 'Failed to load inventory' });
    }
  }
);

operationsRouter.post(
  '/inventory/adjust',
  requireAuth,
  requirePermission('inventory.manage'),
  async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        inventoryId: z.coerce.number().int().positive(),
        type: z.enum(['stock_in', 'stock_out', 'adjustment']),
        quantity: z.coerce.number().int().min(0),
        lowStockThreshold: z.coerce.number().int().min(1).optional(),
        notes: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid stock adjustment payload' });
    }

    const { inventoryId, type, quantity, lowStockThreshold, notes } = parsed.data;
    const actor = req.adminUser!.email;

    try {
      const updated = await db.transaction(async (tx) => {
        const [invRow] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.id, inventoryId))
          .limit(1);

        if (!invRow) throw new Error('INVENTORY_NOT_FOUND');

        const prevQty = invRow.quantityAvailable;
        let nextQty = prevQty;
        if (type === 'stock_in') nextQty = prevQty + quantity;
        else if (type === 'stock_out') nextQty = prevQty - quantity;
        else nextQty = quantity;

        if (nextQty < 0) {
          throw new Error('NEGATIVE_INVENTORY');
        }

        const nextThreshold = lowStockThreshold ?? invRow.lowStockThreshold;
        const [savedInv] = await tx
          .update(inventory)
          .set({
            quantityAvailable: nextQty,
            lowStockThreshold: nextThreshold,
            updatedAt: new Date(),
          })
          .where(eq(inventory.id, inventoryId))
          .returning();

        if (invRow.variantId) {
          await tx
            .update(productVariants)
            .set({ stockQuantity: nextQty })
            .where(eq(productVariants.id, invRow.variantId));
        }

        // Recalculate parent product total stock from all inventory variants
        const siblingRows = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.productId, invRow.productId));
        const totalProductStock = siblingRows.reduce((sum, r) => sum + r.quantityAvailable, 0);

        const [prod] = await tx
          .update(products)
          .set({
            stockQuantity: totalProductStock,
            lowStockThreshold: nextThreshold,
            updatedAt: new Date(),
          })
          .where(eq(products.id, invRow.productId))
          .returning();

        await tx.insert(inventoryTransactions).values({
          inventoryId,
          productId: invRow.productId,
          type,
          quantityChange: nextQty - prevQty,
          previousQuantity: prevQty,
          newQuantity: nextQty,
          referenceType: 'manual',
          notes: notes || `Manual ${type.replace('_', ' ')} adjustment`,
          performedBy: actor,
        });

        if (prod && totalProductStock <= nextThreshold) {
          await tx.insert(notifications).values({
            type: totalProductStock === 0 ? 'out_of_stock' : 'low_stock',
            title:
              totalProductStock === 0
                ? `Out of Stock — ${prod.name}`
                : `Low Stock Alert — ${prod.name}`,
            message: `${prod.sku} (${invRow.size}/${invRow.color}) updated to ${nextQty} units (Total: ${totalProductStock}).`,
            severity: totalProductStock === 0 ? 'critical' : 'warning',
            referenceType: 'product',
            referenceId: prod.sku,
          });
        }

        return savedInv;
      });

      await logAudit({
        adminEmail: actor,
        adminRole: req.adminUser!.roleName,
        action: 'INVENTORY_ADJUSTED',
        module: 'inventory',
        targetId: inventoryId,
        details: `${type} adjustment on inventory #${inventoryId} -> qty ${updated.quantityAvailable}`,
        req,
      });

      return res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg === 'INVENTORY_NOT_FOUND') {
        return res.status(404).json({ error: 'Inventory record not found' });
      }
      if (msg === 'NEGATIVE_INVENTORY') {
        return res.status(400).json({ error: 'Stock out exceeds available quantity. Negative inventory is prevented.' });
      }
      console.error('Inventory adjust error:', error);
      return res.status(500).json({ error: 'Failed to update inventory' });
    }
  }
);

// ==================== NOTIFICATIONS ====================
operationsRouter.get(
  '/notifications',
  requireAuth,
  requirePermission('notifications.view'),
  async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(notifications)
        .orderBy(desc(notifications.createdAt))
        .limit(80);
      return res.json(rows);
    } catch (error) {
      console.error('Notifications fetch error:', error);
      return res.status(500).json({ error: 'Failed to fetch notifications' });
    }
  }
);

operationsRouter.patch(
  '/notifications/:id/read',
  requireAuth,
  requirePermission('notifications.view'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
    try {
      const [updated] = await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.id, id))
        .returning();
      return res.json(updated ?? { ok: true });
    } catch (error) {
      console.error('Mark notification read error:', error);
      return res.status(500).json({ error: 'Failed to update notification' });
    }
  }
);

operationsRouter.post(
  '/notifications/mark-all-read',
  requireAuth,
  requirePermission('notifications.view'),
  async (_req, res) => {
    try {
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.isRead, false));
      return res.json({ ok: true });
    } catch (error) {
      console.error('Mark all notifications read error:', error);
      return res.status(500).json({ error: 'Failed to mark notifications as read' });
    }
  }
);

// ==================== WEBSITE SETTINGS ====================
operationsRouter.get(
  '/settings',
  requireAuth,
  requirePermission('settings.manage'),
  async (_req, res) => {
    try {
      const [row] = await db.select().from(websiteSettings).limit(1);
      if (!row) {
        const [created] = await db.insert(websiteSettings).values({}).returning();
        return res.json(created);
      }
      return res.json({
        ...row,
        shippingChargeDhaka: Number(row.shippingChargeDhaka),
        shippingChargeOutside: Number(row.shippingChargeOutside),
        freeShippingThreshold: Number(row.freeShippingThreshold),
      });
    } catch (error) {
      console.error('Fetch settings error:', error);
      return res.status(500).json({ error: 'Failed to load website settings' });
    }
  }
);

operationsRouter.put(
  '/settings',
  requireAuth,
  requirePermission('settings.manage'),
  async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        websiteName: z.string().trim().min(1).max(120),
        tagline: z.string().trim().max(240),
        brandLogoUrl: z.string().trim().nullable().optional(),
        homepageBannerTitle: z.string().trim().max(240),
        homepageBannerSubtitle: z.string().trim().max(400),
        homepageBannerImageUrl: z.string().trim().nullable().optional(),
        businessEmail: z.string().email(),
        phoneNumber: z.string().trim().min(5).max(40),
        contactAddress: z.string().trim().max(300),
        facebookUrl: z.string().trim().max(250),
        instagramUrl: z.string().trim().max(250),
        whatsappNumber: z.string().trim().max(40),
        shippingChargeDhaka: z.coerce.number().min(0),
        shippingChargeOutside: z.coerce.number().min(0),
        freeShippingThreshold: z.coerce.number().min(0),
        lowStockDefaultThreshold: z.coerce.number().int().min(1),
        returnPolicy: z.string().trim().max(2000),
        refundPolicy: z.string().trim().max(2000),
        privacyPolicy: z.string().trim().max(2000),
        termsAndConditions: z.string().trim().max(2000),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid settings data', issues: parsed.error.issues });
    }

    const d = parsed.data;
    try {
      const [existing] = await db.select().from(websiteSettings).limit(1);
      const payload = {
        ...d,
        shippingChargeDhaka: String(d.shippingChargeDhaka),
        shippingChargeOutside: String(d.shippingChargeOutside),
        freeShippingThreshold: String(d.freeShippingThreshold),
        updatedBy: req.adminUser!.email,
        updatedAt: new Date(),
      };

      const [saved] = existing
        ? await db
            .update(websiteSettings)
            .set(payload)
            .where(eq(websiteSettings.id, existing.id))
            .returning()
        : await db.insert(websiteSettings).values(payload).returning();

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'SETTINGS_UPDATED',
        module: 'settings',
        targetId: saved.id,
        details: `Updated NIKITA storefront settings (${saved.websiteName})`,
        req,
      });

      return res.json(saved);
    } catch (error) {
      console.error('Update settings error:', error);
      return res.status(500).json({ error: 'Failed to save website settings' });
    }
  }
);

// ==================== ADMIN USERS, ROLES, PERMISSIONS & AUDIT LOGS ====================
operationsRouter.get(
  '/admin/users',
  requireAuth,
  requirePermission('security.manage'),
  async (_req, res) => {
    try {
      const [usersRows, roleRows] = await Promise.all([
        db.select().from(adminUsers).orderBy(desc(adminUsers.createdAt)),
        db.select().from(roles),
      ]);
      const roleMap = new Map(roleRows.map((r) => [r.id, r]));
      return res.json(
        usersRows.map((u) => ({
          ...u,
          roleName: roleMap.get(u.roleId)?.name ?? 'Admin',
          roleSlug: roleMap.get(u.roleId)?.slug ?? 'admin',
        }))
      );
    } catch (error) {
      console.error('Fetch admin users error:', error);
      return res.status(500).json({ error: 'Failed to load admin users' });
    }
  }
);

operationsRouter.post(
  '/admin/users',
  requireAuth,
  requirePermission('security.manage'),
  async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        email: z.string().email().transform((e) => e.toLowerCase()),
        fullName: z.string().trim().min(2).max(120),
        phone: z.string().trim().max(30).optional(),
        roleId: z.coerce.number().int().positive(),
        isActive: z.boolean().default(true),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid admin user payload' });
    }

    try {
      const [created] = await db.insert(adminUsers).values(parsed.data).returning();
      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'ADMIN_USER_CREATED',
        module: 'security',
        targetId: created.email,
        details: `Invited/created admin user ${created.email}`,
        req,
      });
      return res.status(201).json(created);
    } catch (error: unknown) {
      const pgErr = error as { code?: string };
      if (pgErr?.code === '23505') {
        return res.status(409).json({ error: 'An admin user with this email already exists' });
      }
      console.error('Create admin user error:', error);
      return res.status(500).json({ error: 'Failed to create admin user' });
    }
  }
);

operationsRouter.patch(
  '/admin/users/:id',
  requireAuth,
  requirePermission('security.manage'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });

    const parsed = z
      .object({
        roleId: z.coerce.number().int().positive().optional(),
        isActive: z.boolean().optional(),
        fullName: z.string().trim().min(2).max(120).optional(),
        phone: z.string().trim().max(30).optional().nullable(),
      })
      .safeParse(req.body);

    if (!parsed.success) return res.status(400).json({ error: 'Invalid payload' });
    if (id === req.adminUser!.id && parsed.data.isActive === false) {
      return res.status(400).json({ error: 'You cannot deactivate your own active Super Admin session' });
    }

    try {
      const [updated] = await db
        .update(adminUsers)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(adminUsers.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Admin user not found' });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'ADMIN_USER_UPDATED',
        module: 'security',
        targetId: updated.email,
        details: `Updated admin ${updated.email} (active: ${updated.isActive}, roleId: ${updated.roleId})`,
        req,
      });

      return res.json(updated);
    } catch (error) {
      console.error('Update admin user error:', error);
      return res.status(500).json({ error: 'Failed to update admin user' });
    }
  }
);

operationsRouter.get(
  '/admin/roles',
  requireAuth,
  requirePermission('security.manage'),
  async (_req, res) => {
    try {
      const [roleRows, permRows, mappingRows] = await Promise.all([
        db.select().from(roles),
        db.select().from(permissions),
        db.select().from(rolePermissions),
      ]);

      const permsByRole = new Map<number, number[]>();
      for (const m of mappingRows) {
        const list = permsByRole.get(m.roleId) ?? [];
        list.push(m.permissionId);
        permsByRole.set(m.roleId, list);
      }

      return res.json({
        roles: roleRows.map((r) => ({
          ...r,
          permissionIds: permsByRole.get(r.id) ?? [],
        })),
        permissions: permRows,
      });
    } catch (error) {
      console.error('Fetch roles error:', error);
      return res.status(500).json({ error: 'Failed to load roles and permissions' });
    }
  }
);

operationsRouter.put(
  '/admin/roles/:id/permissions',
  requireAuth,
  requirePermission('security.manage'),
  async (req: AuthRequest, res) => {
    const roleId = Number(req.params.id);
    if (!Number.isInteger(roleId) || roleId <= 0) return res.status(400).json({ error: 'Invalid role ID' });
    const parsed = z
      .object({ permissionIds: z.array(z.number().int().positive()) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid permissionIds array' });

    try {
      const [roleRow] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
      if (!roleRow) return res.status(404).json({ error: 'Role not found' });
      if (roleRow.slug === 'super_admin') {
        return res.status(400).json({ error: 'Super Admin role retains all system permissions.' });
      }

      await db.transaction(async (tx) => {
        await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
        if (parsed.data.permissionIds.length > 0) {
          await tx.insert(rolePermissions).values(
            parsed.data.permissionIds.map((permissionId) => ({ roleId, permissionId }))
          );
        }
      });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'ROLE_PERMISSIONS_UPDATED',
        module: 'security',
        targetId: roleRow.name,
        details: `Updated ${parsed.data.permissionIds.length} permission(s) for role ${roleRow.name}`,
        req,
      });

      return res.json({ ok: true, roleId, permissionIds: parsed.data.permissionIds });
    } catch (error) {
      console.error('Update role permissions error:', error);
      return res.status(500).json({ error: 'Failed to update role permissions' });
    }
  }
);

operationsRouter.get(
  '/admin/activity-logs',
  requireAuth,
  requirePermission('security.manage'),
  async (req: AuthRequest, res) => {
    try {
      const filter = String(req.query.filter ?? 'all');
      const rows = await db
        .select()
        .from(adminActivityLogs)
        .orderBy(desc(adminActivityLogs.createdAt))
        .limit(120);

      const filtered =
        filter === 'failed'
          ? rows.filter((r) => r.status === 'failed')
          : filter === 'logins'
            ? rows.filter((r) => ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT'].includes(r.action))
            : rows;

      return res.json(filtered);
    } catch (error) {
      console.error('Fetch activity logs error:', error);
      return res.status(500).json({ error: 'Failed to load activity logs' });
    }
  }
);
