import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  categories,
  coupons,
  inventory,
  notifications,
  productImages,
  products,
  productVariants,
} from '../../db/schema.ts';
import {
  AuthRequest,
  logAudit,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';

export const catalogRouter = Router();

// Secure file upload configuration with strict MIME allowlist and path confinement
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME[file.mimetype] ?? '.jpg';
      const safeName = `nikita_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, safeName);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP product images are allowed.'));
    }
  },
});

const productSchema = z.object({
  productCode: z.string().trim().min(2).max(40).optional(),
  sku: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(160),
  brand: z.string().trim().min(1).max(80).default('NIKITA'),
  categoryId: z.number().int().positive().nullable().optional(),
  collection: z.string().trim().min(1).max(80).default('Royal Couture'),
  description: z.string().trim().min(4).max(3000),
  regularPrice: z.coerce.number().positive(),
  salePrice: z.coerce.number().positive().nullable().optional(),
  material: z.string().trim().min(1).max(120).default('Pure Silk'),
  availableSizes: z.array(z.string().trim().min(1)).default(['S', 'M', 'L', 'XL']),
  availableColors: z.array(z.string().trim().min(1)).default(['Royal Magenta']),
  tags: z.array(z.string().trim()).default([]),
  stockQuantity: z.coerce.number().int().min(0).default(0),
  lowStockThreshold: z.coerce.number().int().min(1).default(10),
  isFeatured: z.boolean().default(false),
  status: z.enum(['published', 'draft', 'archived']).default('published'),
  imageUrls: z.array(z.string().trim().min(1)).optional(),
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  collection: z.string().trim().min(1).max(100).default('Signature'),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().optional().nullable(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

const couponSchema = z.object({
  code: z.string().trim().min(3).max(32).transform((v) => v.toUpperCase()),
  campaignName: z.string().trim().min(2).max(120),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.coerce.number().positive(),
  minPurchaseAmount: z.coerce.number().min(0).default(0),
  maxDiscountAmount: z.coerce.number().positive().nullable().optional(),
  usageLimit: z.coerce.number().int().min(1).default(100),
  perCustomerLimit: z.coerce.number().int().min(1).default(1),
  startDate: z.string(),
  expiryDate: z.string(),
  isActive: z.boolean().default(true),
});

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') +
    '-' +
    crypto.randomBytes(2).toString('hex')
  );
}

// POST /api/uploads — Multi-image upload for products & brand assets
catalogRouter.post(
  '/uploads',
  requireAuth,
  requirePermission('products.manage'),
  upload.array('images', 6),
  async (req: AuthRequest, res) => {
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (!files.length) {
      return res.status(400).json({ error: 'No valid image files uploaded' });
    }
    const urls = files.map((file) => `/uploads/${path.basename(file.filename)}`);
    await logAudit({
      adminEmail: req.adminUser!.email,
      adminRole: req.adminUser!.roleName,
      action: 'IMAGES_UPLOADED',
      module: 'products',
      details: `Uploaded ${urls.length} product image(s)`,
      req,
    });
    return res.status(201).json({ urls });
  }
);

// GET /api/products
catalogRouter.get('/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const categoryFilter = req.query.categoryId ? Number(req.query.categoryId) : null;
    const statusFilter = String(req.query.status ?? '').trim();
    const sort = String(req.query.sort ?? 'newest');
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20)));

    const [allProducts, allImages, allCategories, allVariants] = await Promise.all([
      db.select().from(products).orderBy(desc(products.createdAt)),
      db.select().from(productImages).orderBy(asc(productImages.sortOrder)),
      db.select().from(categories),
      db.select().from(productVariants),
    ]);

    const categoryMap = new Map(allCategories.map((c) => [c.id, c.name]));
    const imagesMap = new Map<number, typeof allImages>();
    for (const img of allImages) {
      const list = imagesMap.get(img.productId) ?? [];
      list.push(img);
      imagesMap.set(img.productId, list);
    }
    const variantsMap = new Map<number, typeof allVariants>();
    for (const v of allVariants) {
      const list = variantsMap.get(v.productId) ?? [];
      list.push(v);
      variantsMap.set(v.productId, list);
    }

    let enriched = allProducts.map((p) => ({
      ...p,
      regularPrice: Number(p.regularPrice),
      salePrice: p.salePrice !== null ? Number(p.salePrice) : null,
      categoryName: p.categoryId ? categoryMap.get(p.categoryId) ?? 'Uncategorized' : 'Uncategorized',
      images: imagesMap.get(p.id) ?? [],
      variants: variantsMap.get(p.id) ?? [],
    }));

    if (search) {
      enriched = enriched.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          p.productCode.toLowerCase().includes(search) ||
          p.collection.toLowerCase().includes(search) ||
          p.material.toLowerCase().includes(search)
      );
    }
    if (categoryFilter) {
      enriched = enriched.filter((p) => p.categoryId === categoryFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      enriched = enriched.filter((p) => p.status === statusFilter);
    }

    if (sort === 'price_asc') {
      enriched.sort((a, b) => (a.salePrice ?? a.regularPrice) - (b.salePrice ?? b.regularPrice));
    } else if (sort === 'price_desc') {
      enriched.sort((a, b) => (b.salePrice ?? b.regularPrice) - (a.salePrice ?? a.regularPrice));
    } else if (sort === 'stock_asc') {
      enriched.sort((a, b) => a.stockQuantity - b.stockQuantity);
    } else if (sort === 'name_asc') {
      enriched.sort((a, b) => a.name.localeCompare(b.name));
    }

    const total = enriched.length;
    const offset = (page - 1) * pageSize;
    const items = enriched.slice(offset, offset + pageSize);

    return res.json({
      items,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (error) {
    console.error('Fetch products error:', error);
    return res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// POST /api/products
catalogRouter.post(
  '/products',
  requireAuth,
  requirePermission('products.manage'),
  async (req: AuthRequest, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product payload', issues: parsed.error.issues });
    }
    const data = parsed.data;
    if (data.salePrice !== null && data.salePrice !== undefined && data.salePrice > data.regularPrice) {
      return res.status(400).json({ error: 'Discount price cannot exceed regular price' });
    }

    try {
      const created = await db.transaction(async (tx) => {
        const productCode =
          data.productCode || `NIK-PRD-${Math.floor(100 + Math.random() * 900)}`;

        const [prod] = await tx
          .insert(products)
          .values({
            productCode,
            sku: data.sku.toUpperCase(),
            name: data.name,
            slug: slugify(data.name),
            brand: data.brand,
            categoryId: data.categoryId ?? null,
            collection: data.collection,
            description: data.description,
            regularPrice: String(data.regularPrice),
            salePrice: data.salePrice !== null && data.salePrice !== undefined ? String(data.salePrice) : null,
            material: data.material,
            availableSizes: data.availableSizes,
            availableColors: data.availableColors,
            tags: data.tags,
            stockQuantity: data.stockQuantity,
            lowStockThreshold: data.lowStockThreshold,
            isFeatured: data.isFeatured,
            status: data.status,
          })
          .returning();

        const imgs = (data.imageUrls ?? []).filter(
          (u) => u.startsWith('/') || u.startsWith('https://') || u.startsWith('http://')
        );
        if (imgs.length > 0) {
          await tx.insert(productImages).values(
            imgs.map((url, idx) => ({
              productId: prod.id,
              url,
              altText: prod.name,
              isPrimary: idx === 0,
              sortOrder: idx,
            }))
          );
        }

        // Create default variants + inventory rows across primary color and sizes
        const sizes = data.availableSizes.length > 0 ? data.availableSizes : ['M'];
        const primaryColor = data.availableColors[0] ?? 'Signature';
        const perVariantStock = Math.floor(data.stockQuantity / sizes.length);
        let remainder = data.stockQuantity - perVariantStock * sizes.length;

        for (const sz of sizes) {
          const qty = perVariantStock + (remainder > 0 ? 1 : 0);
          if (remainder > 0) remainder -= 1;
          const variantSku = `${prod.sku}-${sz}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          const [variant] = await tx
            .insert(productVariants)
            .values({
              productId: prod.id,
              sku: variantSku,
              size: sz,
              color: primaryColor,
              stockQuantity: qty,
            })
            .returning();

          await tx.insert(inventory).values({
            productId: prod.id,
            variantId: variant.id,
            size: sz,
            color: primaryColor,
            quantityAvailable: qty,
            quantityReserved: 0,
            lowStockThreshold: data.lowStockThreshold,
          });
        }

        if (prod.stockQuantity <= prod.lowStockThreshold) {
          await tx.insert(notifications).values({
            type: prod.stockQuantity === 0 ? 'out_of_stock' : 'low_stock',
            title:
              prod.stockQuantity === 0
                ? `Out of Stock — ${prod.name}`
                : `Low Stock Alert — ${prod.name}`,
            message: `SKU ${prod.sku} currently has ${prod.stockQuantity} unit(s) available.`,
            severity: prod.stockQuantity === 0 ? 'critical' : 'warning',
            referenceType: 'product',
            referenceId: prod.sku,
          });
        }

        return prod;
      });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'PRODUCT_CREATED',
        module: 'products',
        targetId: created.id,
        details: `Created product ${created.name} (SKU: ${created.sku})`,
        req,
      });

      return res.status(201).json(created);
    } catch (error: unknown) {
      const pgErr = error as { code?: string };
      if (pgErr?.code === '23505') {
        return res.status(409).json({ error: 'A product with that SKU or Product Code already exists.' });
      }
      console.error('Create product error:', error);
      return res.status(500).json({ error: 'Failed to create product' });
    }
  }
);

// PUT /api/products/:id
catalogRouter.put(
  '/products/:id',
  requireAuth,
  requirePermission('products.manage'),
  async (req: AuthRequest, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product data', issues: parsed.error.issues });
    }
    const data = parsed.data;

    try {
      const updated = await db.transaction(async (tx) => {
        const [prod] = await tx
          .update(products)
          .set({
            sku: data.sku.toUpperCase(),
            name: data.name,
            brand: data.brand,
            categoryId: data.categoryId ?? null,
            collection: data.collection,
            description: data.description,
            regularPrice: String(data.regularPrice),
            salePrice: data.salePrice !== null && data.salePrice !== undefined ? String(data.salePrice) : null,
            material: data.material,
            availableSizes: data.availableSizes,
            availableColors: data.availableColors,
            tags: data.tags,
            stockQuantity: data.stockQuantity,
            lowStockThreshold: data.lowStockThreshold,
            isFeatured: data.isFeatured,
            status: data.status,
            updatedAt: new Date(),
          })
          .where(eq(products.id, productId))
          .returning();

        if (!prod) return null;

        if (data.imageUrls) {
          const safeUrls = data.imageUrls.filter(
            (u) => u.startsWith('/') || u.startsWith('https://') || u.startsWith('http://')
          );
          await tx.delete(productImages).where(eq(productImages.productId, productId));
          if (safeUrls.length > 0) {
            await tx.insert(productImages).values(
              safeUrls.map((url, idx) => ({
                productId,
                url,
                altText: prod.name,
                isPrimary: idx === 0,
                sortOrder: idx,
              }))
            );
          }
        }
        return prod;
      });

      if (!updated) {
        return res.status(404).json({ error: 'Product not found' });
      }

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'PRODUCT_UPDATED',
        module: 'products',
        targetId: productId,
        details: `Updated product ${updated.name} (SKU: ${updated.sku})`,
        req,
      });

      return res.json(updated);
    } catch (error) {
      console.error('Update product error:', error);
      return res.status(500).json({ error: 'Failed to update product' });
    }
  }
);

// DELETE /api/products/:id
catalogRouter.delete(
  '/products/:id',
  requireAuth,
  requirePermission('products.manage'),
  async (req: AuthRequest, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }
    try {
      const [deleted] = await db
        .delete(products)
        .where(eq(products.id, productId))
        .returning();

      if (!deleted) {
        return res.status(404).json({ error: 'Product not found' });
      }

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'PRODUCT_DELETED',
        module: 'products',
        targetId: productId,
        details: `Deleted product ${deleted.name} (SKU: ${deleted.sku})`,
        req,
      });

      return res.json({ deleted: true, id: productId });
    } catch (error) {
      console.error('Delete product error:', error);
      return res.status(500).json({ error: 'Failed to delete product' });
    }
  }
);

// CATEGORIES CRUD
catalogRouter.get('/categories', requireAuth, async (_req, res) => {
  try {
    const [cats, allProducts] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
      db.select({ id: products.id, categoryId: products.categoryId }).from(products),
    ]);
    const counts = new Map<number, number>();
    for (const p of allProducts) {
      if (p.categoryId) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    }
    return res.json(cats.map((c) => ({ ...c, productCount: counts.get(c.id) ?? 0 })));
  } catch (error) {
    console.error('Fetch categories error:', error);
    return res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

catalogRouter.post(
  '/categories',
  requireAuth,
  requirePermission('categories.manage'),
  async (req: AuthRequest, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid category payload', issues: parsed.error.issues });
    }
    try {
      const [created] = await db
        .insert(categories)
        .values({
          ...parsed.data,
          slug: slugify(parsed.data.name),
        })
        .returning();

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'CATEGORY_CREATED',
        module: 'categories',
        targetId: created.id,
        details: `Created category ${created.name} (${created.collection})`,
        req,
      });

      return res.status(201).json(created);
    } catch (error) {
      console.error('Create category error:', error);
      return res.status(500).json({ error: 'Failed to create category' });
    }
  }
);

catalogRouter.put(
  '/categories/:id',
  requireAuth,
  requirePermission('categories.manage'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid category payload', issues: parsed.error.issues });
    }
    try {
      const [updated] = await db
        .update(categories)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(categories.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Category not found' });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'CATEGORY_UPDATED',
        module: 'categories',
        targetId: id,
        details: `Updated category ${updated.name}`,
        req,
      });
      return res.json(updated);
    } catch (error) {
      console.error('Update category error:', error);
      return res.status(500).json({ error: 'Failed to update category' });
    }
  }
);

catalogRouter.delete(
  '/categories/:id',
  requireAuth,
  requirePermission('categories.manage'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
    try {
      const [deleted] = await db.delete(categories).where(eq(categories.id, id)).returning();
      if (!deleted) return res.status(404).json({ error: 'Category not found' });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'CATEGORY_DELETED',
        module: 'categories',
        targetId: id,
        details: `Deleted category ${deleted.name}`,
        req,
      });
      return res.json({ deleted: true });
    } catch (error) {
      console.error('Delete category error:', error);
      return res.status(500).json({ error: 'Failed to delete category' });
    }
  }
);

// COUPONS CRUD
catalogRouter.get(
  '/coupons',
  requireAuth,
  requirePermission('coupons.manage'),
  async (_req, res) => {
    try {
      const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
      return res.json(
        rows.map((c) => ({
          ...c,
          discountValue: Number(c.discountValue),
          minPurchaseAmount: Number(c.minPurchaseAmount),
          maxDiscountAmount: c.maxDiscountAmount !== null ? Number(c.maxDiscountAmount) : null,
        }))
      );
    } catch (error) {
      console.error('Fetch coupons error:', error);
      return res.status(500).json({ error: 'Failed to fetch coupons' });
    }
  }
);

catalogRouter.post(
  '/coupons',
  requireAuth,
  requirePermission('coupons.manage'),
  async (req: AuthRequest, res) => {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid coupon data', issues: parsed.error.issues });
    }
    const d = parsed.data;
    if (d.discountType === 'percentage' && d.discountValue > 90) {
      return res.status(400).json({ error: 'Percentage discount cannot exceed 90%' });
    }
    try {
      const [created] = await db
        .insert(coupons)
        .values({
          code: d.code,
          campaignName: d.campaignName,
          discountType: d.discountType,
          discountValue: String(d.discountValue),
          minPurchaseAmount: String(d.minPurchaseAmount),
          maxDiscountAmount:
            d.maxDiscountAmount !== null && d.maxDiscountAmount !== undefined
              ? String(d.maxDiscountAmount)
              : null,
          usageLimit: d.usageLimit,
          perCustomerLimit: d.perCustomerLimit,
          startDate: new Date(d.startDate),
          expiryDate: new Date(d.expiryDate),
          isActive: d.isActive,
        })
        .returning();

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'COUPON_CREATED',
        module: 'coupons',
        targetId: created.code,
        details: `Created coupon ${created.code} (${created.campaignName})`,
        req,
      });

      return res.status(201).json(created);
    } catch (error: unknown) {
      const pgErr = error as { code?: string };
      if (pgErr?.code === '23505') {
        return res.status(409).json({ error: 'Coupon code already exists' });
      }
      console.error('Create coupon error:', error);
      return res.status(500).json({ error: 'Failed to create coupon' });
    }
  }
);

catalogRouter.put(
  '/coupons/:id',
  requireAuth,
  requirePermission('coupons.manage'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid coupon data', issues: parsed.error.issues });
    }
    const d = parsed.data;
    try {
      const [updated] = await db
        .update(coupons)
        .set({
          code: d.code,
          campaignName: d.campaignName,
          discountType: d.discountType,
          discountValue: String(d.discountValue),
          minPurchaseAmount: String(d.minPurchaseAmount),
          maxDiscountAmount:
            d.maxDiscountAmount !== null && d.maxDiscountAmount !== undefined
              ? String(d.maxDiscountAmount)
              : null,
          usageLimit: d.usageLimit,
          perCustomerLimit: d.perCustomerLimit,
          startDate: new Date(d.startDate),
          expiryDate: new Date(d.expiryDate),
          isActive: d.isActive,
          updatedAt: new Date(),
        })
        .where(eq(coupons.id, id))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Coupon not found' });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'COUPON_UPDATED',
        module: 'coupons',
        targetId: updated.code,
        details: `Updated coupon ${updated.code}`,
        req,
      });
      return res.json(updated);
    } catch (error) {
      console.error('Update coupon error:', error);
      return res.status(500).json({ error: 'Failed to update coupon' });
    }
  }
);

catalogRouter.delete(
  '/coupons/:id',
  requireAuth,
  requirePermission('coupons.manage'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID' });
    try {
      const [deleted] = await db.delete(coupons).where(eq(coupons.id, id)).returning();
      if (!deleted) return res.status(404).json({ error: 'Coupon not found' });

      await logAudit({
        adminEmail: req.adminUser!.email,
        adminRole: req.adminUser!.roleName,
        action: 'COUPON_DELETED',
        module: 'coupons',
        targetId: deleted.code,
        details: `Deleted coupon ${deleted.code}`,
        req,
      });
      return res.json({ deleted: true });
    } catch (error) {
      console.error('Delete coupon error:', error);
      return res.status(500).json({ error: 'Failed to delete coupon' });
    }
  }
);
