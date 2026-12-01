import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. profiles (Firebase Auth synced user profiles)
export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    accountType: text('account_type').notNull().default('admin'), // admin | customer
    status: text('status').notNull().default('active'), // active | suspended
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('profiles_email_idx').on(table.email)]
);

// 2. roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // Super Admin, Product Manager, Order Manager, Inventory Manager, Customer Support Manager, Accountant
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  isSystem: boolean('is_system').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. permissions
export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // e.g., products.manage, orders.manage
  module: text('module').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
});

// 4. role_permissions
export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    permissionId: integer('permission_id')
      .references(() => permissions.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [
    uniqueIndex('role_permissions_unique_idx').on(table.roleId, table.permissionId),
  ]
);

// 5. admin_users
export const adminUsers = pgTable(
  'admin_users',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    uid: text('uid').unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'restrict' })
      .notNull(),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at'),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lastFailedLoginAt: timestamp('last_failed_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('admin_users_role_idx').on(table.roleId),
    index('admin_users_email_idx').on(table.email),
  ]
);

// 6. categories
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    collection: text('collection').notNull().default('Signature'),
    description: text('description'),
    imageUrl: text('image_url'),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('categories_slug_idx').on(table.slug)]
);

// 7. products
export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    productCode: text('product_code').notNull().unique(),
    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    brand: text('brand').notNull().default('NIKITA'),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'set null' }),
    collection: text('collection').notNull().default('Royal Couture'),
    description: text('description').notNull(),
    regularPrice: numeric('regular_price', { precision: 12, scale: 2 }).notNull(),
    salePrice: numeric('sale_price', { precision: 12, scale: 2 }),
    material: text('material').notNull().default('Pure Silk'),
    availableSizes: jsonb('available_sizes').$type<string[]>().notNull().default(['S', 'M', 'L', 'XL']),
    availableColors: jsonb('available_colors').$type<string[]>().notNull().default(['Royal Magenta', 'Champagne Gold']),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(10),
    isFeatured: boolean('is_featured').notNull().default(false),
    status: text('status').notNull().default('published'), // published | draft | archived
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    index('products_status_idx').on(table.status),
    index('products_sku_idx').on(table.sku),
  ]
);

// 8. product_images
export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    url: text('url').notNull(),
    altText: text('alt_text'),
    isPrimary: boolean('is_primary').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('product_images_product_idx').on(table.productId)]
);

// 9. product_variants
export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull().unique(),
    size: text('size').notNull(), // XS, S, M, L, XL, XXL
    color: text('color').notNull(),
    priceDelta: numeric('price_delta', { precision: 10, scale: 2 }).notNull().default('0'),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('product_variants_product_idx').on(table.productId),
    uniqueIndex('product_variants_combo_idx').on(table.productId, table.size, table.color),
  ]
);

// 10. inventory
export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id').references(() => productVariants.id, {
      onDelete: 'cascade',
    }),
    size: text('size').notNull().default('Standard'),
    color: text('color').notNull().default('Default'),
    quantityAvailable: integer('quantity_available').notNull().default(0),
    quantityReserved: integer('quantity_reserved').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(10),
    warehouseLocation: text('warehouse_location').notNull().default('Dhaka Flagship Vault'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('inventory_product_idx').on(table.productId),
    index('inventory_variant_idx').on(table.variantId),
  ]
);

// 11. inventory_transactions
export const inventoryTransactions = pgTable(
  'inventory_transactions',
  {
    id: serial('id').primaryKey(),
    inventoryId: integer('inventory_id')
      .references(() => inventory.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // stock_in | stock_out | adjustment | reservation | release
    quantityChange: integer('quantity_change').notNull(),
    previousQuantity: integer('previous_quantity').notNull(),
    newQuantity: integer('new_quantity').notNull(),
    referenceType: text('reference_type'), // order | manual | return
    referenceId: text('reference_id'),
    notes: text('notes'),
    performedBy: text('performed_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('inv_tx_product_idx').on(table.productId),
    index('inv_tx_created_idx').on(table.createdAt),
  ]
);

// 12. customers
export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    defaultAddress: text('default_address'),
    city: text('city').notNull().default('Dhaka'),
    status: text('status').notNull().default('active'), // active | inactive | blocked
    totalOrders: integer('total_orders').notNull().default(0),
    totalSpending: numeric('total_spending', { precision: 12, scale: 2 }).notNull().default('0'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('customers_email_idx').on(table.email),
    index('customers_phone_idx').on(table.phone),
  ]
);

// 13. addresses
export const addresses = pgTable(
  'addresses',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull().default('Home'),
    recipientName: text('recipient_name').notNull(),
    phone: text('phone').notNull(),
    streetAddress: text('street_address').notNull(),
    city: text('city').notNull(),
    postalCode: text('postal_code'),
    country: text('country').notNull().default('Bangladesh'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('addresses_customer_idx').on(table.customerId)]
);

// 14. carts
export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'cascade' }),
  sessionToken: text('session_token').unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. cart_items
export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id').references(() => productVariants.id, {
      onDelete: 'set null',
    }),
    size: text('size').notNull().default('M'),
    color: text('color').notNull().default('Default'),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('cart_items_cart_idx').on(table.cartId)]
);

// 16. wishlists
export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('wishlists_customer_product_idx').on(table.customerId, table.productId),
  ]
);

// 17. orders
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(), // NIK-2026-0001
    idempotencyKey: text('idempotency_key').unique(),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone').notNull(),
    shippingAddress: text('shipping_address').notNull(),
    shippingCity: text('shipping_city').notNull().default('Dhaka'),
    status: text('status').notNull().default('Pending'), // Pending, Confirmed, Processing, Packed, Shipped, Delivered, Cancelled, Refunded
    paymentMethod: text('payment_method').notNull().default('Cash on Delivery'), // bKash, Nagad, Rocket, Visa, MasterCard, Cash on Delivery
    paymentStatus: text('payment_status').notNull().default('Pending'), // Pending, Paid, Failed, Cancelled, Refunded, Partially Refunded
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    shippingCharge: numeric('shipping_charge', { precision: 12, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    couponCode: text('coupon_code'),
    stockReserved: boolean('stock_reserved').notNull().default(false),
    internalNotes: text('internal_notes'),
    expectedDeliveryDate: text('expected_delivery_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('orders_customer_idx').on(table.customerId),
    index('orders_status_idx').on(table.status),
    index('orders_created_idx').on(table.createdAt),
  ]
);

// 18. order_items
export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    variantId: integer('variant_id').references(() => productVariants.id, {
      onDelete: 'set null',
    }),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    quantity: integer('quantity').notNull(),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index('order_items_order_idx').on(table.orderId),
    index('order_items_product_idx').on(table.productId),
  ]
);

// 19. order_status_history
export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    note: text('note'),
    changedBy: text('changed_by').notNull(),
    customerNotified: boolean('customer_notified').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('order_history_order_idx').on(table.orderId)]
);

// 20. payments
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    transactionId: text('transaction_id').notNull().unique(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    orderNumber: text('order_number').notNull(),
    customerName: text('customer_name').notNull(),
    method: text('method').notNull(), // bKash, Nagad, Rocket, Visa, MasterCard, Cash on Delivery
    gateway: text('gateway').notNull().default('SSLCOMMERZ'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('BDT'),
    status: text('status').notNull().default('Pending'), // Pending, Paid, Failed, Cancelled, Refunded, Partially Refunded
    refundStatus: text('refund_status').notNull().default('None'), // None, Requested, Partial, Full
    gatewayValId: text('gateway_val_id'),
    verifiedServerSide: boolean('verified_server_side').notNull().default(false),
    gatewayMetadata: jsonb('gateway_metadata').$type<Record<string, unknown>>(),
    transactionDate: timestamp('transaction_date').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('payments_order_idx').on(table.orderId),
    index('payments_status_idx').on(table.status),
  ]
);

// 21. refunds
export const refunds = pgTable(
  'refunds',
  {
    id: serial('id').primaryKey(),
    paymentId: integer('payment_id')
      .references(() => payments.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('Processed'), // Pending, Processed, Rejected
    processedBy: text('processed_by').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('refunds_order_idx').on(table.orderId)]
);

// 22. coupons
export const coupons = pgTable(
  'coupons',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    campaignName: text('campaign_name').notNull(),
    discountType: text('discount_type').notNull(), // percentage | fixed
    discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull(),
    minPurchaseAmount: numeric('min_purchase_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0'),
    maxDiscountAmount: numeric('max_discount_amount', { precision: 12, scale: 2 }),
    usageLimit: integer('usage_limit').notNull().default(100),
    perCustomerLimit: integer('per_customer_limit').notNull().default(1),
    usedCount: integer('used_count').notNull().default(0),
    startDate: timestamp('start_date').notNull(),
    expiryDate: timestamp('expiry_date').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('coupons_code_idx').on(table.code)]
);

// 23. coupon_usage
export const couponUsage = pgTable(
  'coupon_usage',
  {
    id: serial('id').primaryKey(),
    couponId: integer('coupon_id')
      .references(() => coupons.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    discountApplied: numeric('discount_applied', { precision: 12, scale: 2 }).notNull(),
    usedAt: timestamp('used_at').defaultNow().notNull(),
  },
  (table) => [index('coupon_usage_coupon_idx').on(table.couponId)]
);

// 24. reviews
export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
    isApproved: boolean('is_approved').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('reviews_product_idx').on(table.productId)]
);

// 25. notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    type: text('type').notNull(), // new_order | new_customer | low_stock | out_of_stock | payment_received | payment_failed | refund_request | order_cancelled
    title: text('title').notNull(),
    message: text('message').notNull(),
    severity: text('severity').notNull().default('info'), // info | warning | critical | success
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_read_idx').on(table.isRead),
    index('notifications_created_idx').on(table.createdAt),
  ]
);

// 26. website_settings
export const websiteSettings = pgTable('website_settings', {
  id: serial('id').primaryKey(),
  websiteName: text('website_name').notNull().default('NIKITA'),
  tagline: text('tagline').notNull().default('Luxury Haute Couture & Contemporary Fashion'),
  brandLogoUrl: text('brand_logo_url'),
  homepageBannerTitle: text('homepage_banner_title')
    .notNull()
    .default('The Royal Autumn-Winter Atelier Collection'),
  homepageBannerSubtitle: text('homepage_banner_subtitle')
    .notNull()
    .default('Hand-finished silks, intricate zari work, and sculpted modern silhouettes crafted in Dhaka.'),
  homepageBannerImageUrl: text('homepage_banner_image_url'),
  businessEmail: text('business_email').notNull().default('concierge@nikitacouture.com'),
  phoneNumber: text('phone_number').notNull().default('+880 1700 889900'),
  contactAddress: text('contact_address').notNull().default('House 24, Road 11, Banani, Dhaka 1213'),
  facebookUrl: text('facebook_url').notNull().default('https://facebook.com/nikitacouture'),
  instagramUrl: text('instagram_url').notNull().default('https://instagram.com/nikitacouture'),
  whatsappNumber: text('whatsapp_number').notNull().default('+8801700889900'),
  shippingChargeDhaka: numeric('shipping_charge_dhaka', { precision: 10, scale: 2 })
    .notNull()
    .default('80'),
  shippingChargeOutside: numeric('shipping_charge_outside', { precision: 10, scale: 2 })
    .notNull()
    .default('150'),
  freeShippingThreshold: numeric('free_shipping_threshold', { precision: 10, scale: 2 })
    .notNull()
    .default('5000'),
  lowStockDefaultThreshold: integer('low_stock_default_threshold').notNull().default(10),
  returnPolicy: text('return_policy')
    .notNull()
    .default('Unused garments with original tags may be exchanged or returned within 7 days of delivery.'),
  refundPolicy: text('refund_policy')
    .notNull()
    .default('Approved refunds for online payments are processed to the original bKash, Nagad, or card account within 5-7 business days.'),
  privacyPolicy: text('privacy_policy')
    .notNull()
    .default('NIKITA protects all customer personal data under strict encryption and never shares contact details with third parties.'),
  termsAndConditions: text('terms_and_conditions')
    .notNull()
    .default('All prices are listed in BDT. Custom-tailored couture items are non-returnable unless defective.'),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 27. admin_activity_logs (Audit log + Login history + Failed login tracking)
export const adminActivityLogs = pgTable(
  'admin_activity_logs',
  {
    id: serial('id').primaryKey(),
    adminEmail: text('admin_email').notNull(),
    adminRole: text('admin_role'),
    action: text('action').notNull(), // LOGIN_SUCCESS, LOGIN_FAILED, LOGOUT, PRODUCT_CREATE, ORDER_STATUS_UPDATE, etc.
    module: text('module').notNull(),
    status: text('status').notNull().default('success'), // success | failed
    targetId: text('target_id'),
    details: text('details').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_admin_idx').on(table.adminEmail),
    index('audit_logs_action_idx').on(table.action),
    index('audit_logs_created_idx').on(table.createdAt),
  ]
);

// Relations
export const rolesRelations = relations(roles, ({ many }) => ({
  rolePermissions: many(rolePermissions),
  admins: many(adminUsers),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleId], references: [roles.id] }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const adminUsersRelations = relations(adminUsers, ({ one }) => ({
  role: one(roles, { fields: [adminUsers.roleId], references: [roles.id] }),
  profile: one(profiles, { fields: [adminUsers.profileId], references: [profiles.id] }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  images: many(productImages),
  variants: many(productVariants),
  inventoryRows: many(inventory),
  reviews: many(reviews),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  items: many(orderItems),
  statusHistory: many(orderStatusHistory),
  payments: many(payments),
  refunds: many(refunds),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));
