export interface AdminSessionUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  roleId: number;
  roleName: string;
  roleSlug: string;
  permissions: string[];
  lastLoginAt: string | null;
}

export type AdminModuleKey =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'inventory'
  | 'payments'
  | 'coupons'
  | 'reports'
  | 'notifications'
  | 'settings'
  | 'admin_users'
  | 'roles'
  | 'security';

export interface DashboardSeriesPoint {
  label: string;
  revenue: number;
  orders: number;
}

export interface DashboardOverviewResponse {
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    totalCustomers: number;
    totalProducts: number;
    pendingOrders: number;
    processingOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    unreadNotifications: number;
  };
  orderStats: { status: string; count: number }[];
  charts: {
    daily: DashboardSeriesPoint[];
    weekly: DashboardSeriesPoint[];
    monthly: DashboardSeriesPoint[];
    yearly: DashboardSeriesPoint[];
  };
  bestSellers: {
    productId: number | null;
    name: string;
    sku: string;
    unitsSold: number;
    revenue: number;
  }[];
  recentOrders: OrderRecord[];
  recentCustomers: CustomerRecord[];
  stockAlerts: {
    lowStock: ProductRecord[];
    outOfStock: ProductRecord[];
  };
}

export interface ProductImageRecord {
  id: number;
  productId: number;
  url: string;
  altText: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface ProductVariantRecord {
  id: number;
  productId: number;
  sku: string;
  size: string;
  color: string;
  stockQuantity: number;
}

export interface ProductRecord {
  id: number;
  productCode: string;
  sku: string;
  name: string;
  slug: string;
  brand: string;
  categoryId: number | null;
  categoryName?: string;
  collection: string;
  description: string;
  regularPrice: number;
  salePrice: number | null;
  material: string;
  availableSizes: string[];
  availableColors: string[];
  tags: string[];
  stockQuantity: number;
  lowStockThreshold: number;
  isFeatured: boolean;
  status: 'published' | 'draft' | 'archived';
  createdAt: string;
  updatedAt: string;
  images?: ProductImageRecord[];
  variants?: ProductVariantRecord[];
}

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  collection: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  productCount?: number;
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  sku: string;
  size: string;
  color: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderStatusHistoryRecord {
  id: number;
  orderId: number;
  previousStatus: string | null;
  newStatus: string;
  note: string | null;
  changedBy: string;
  customerNotified: boolean;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  status:
    | 'Pending'
    | 'Confirmed'
    | 'Processing'
    | 'Packed'
    | 'Shipped'
    | 'Delivered'
    | 'Cancelled'
    | 'Refunded';
  paymentMethod: 'bKash' | 'Nagad' | 'Rocket' | 'Visa' | 'MasterCard' | 'Cash on Delivery';
  paymentStatus:
    | 'Pending'
    | 'Paid'
    | 'Failed'
    | 'Cancelled'
    | 'Refunded'
    | 'Partially Refunded';
  subtotal: number;
  discountAmount: number;
  shippingCharge: number;
  totalAmount: number;
  couponCode: string | null;
  internalNotes: string | null;
  stockReserved: boolean;
  expectedDeliveryDate: string | null;
  createdAt: string;
  updatedAt: string;
  items?: OrderItemRecord[];
  statusHistory?: OrderStatusHistoryRecord[];
  payment?: PaymentRecord | null;
}

export interface CustomerRecord {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  defaultAddress: string;
  city: string;
  status: 'active' | 'inactive' | 'blocked';
  totalOrders: number;
  totalSpending: number;
  notes: string | null;
  createdAt: string;
  orderHistory?: {
    id: number;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    totalAmount: number;
    createdAt: string;
  }[];
}

export interface InventoryItemRecord {
  id: number;
  productId: number;
  variantId: number | null;
  productName: string;
  productSku: string;
  productTotalStock: number;
  size: string;
  color: string;
  quantityAvailable: number;
  quantityReserved: number;
  lowStockThreshold: number;
  status: 'Healthy' | 'Low Stock' | 'Out of Stock';
  updatedAt: string;
}

export interface InventoryTransactionRecord {
  id: number;
  inventoryId: number;
  productId: number;
  productName: string;
  productSku: string;
  type: 'stock_in' | 'stock_out' | 'adjustment' | 'reservation' | 'release';
  quantityChange: number;
  previousQuantity: number;
  newQuantity: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  performedBy: string;
  createdAt: string;
}

export interface RefundRecord {
  id: number;
  paymentId: number;
  orderId: number;
  amount: number;
  reason: string;
  status: string;
  processedBy: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  transactionId: string;
  orderId: number;
  orderNumber: string;
  customerName: string;
  method: string;
  gateway: string;
  amount: number;
  status: 'Pending' | 'Paid' | 'Failed' | 'Cancelled' | 'Refunded' | 'Partially Refunded';
  refundStatus: string;
  verifiedServerSide: boolean;
  gatewayValId: string | null;
  transactionDate: string;
  refunds?: RefundRecord[];
}

export interface CouponRecord {
  id: number;
  code: string;
  campaignName: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minPurchaseAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number;
  usedCount: number;
  perCustomerLimit: number;
  startDate: string;
  expiryDate: string;
  isActive: boolean;
}

export interface NotificationRecord {
  id: number;
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  isRead: boolean;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
}

export interface WebsiteSettingsRecord {
  id: number;
  websiteName: string;
  tagline: string;
  brandLogoUrl: string | null;
  homepageBannerTitle: string;
  homepageBannerSubtitle: string;
  homepageBannerImageUrl: string | null;
  businessEmail: string;
  phoneNumber: string;
  contactAddress: string;
  facebookUrl: string;
  instagramUrl: string;
  whatsappNumber: string;
  shippingChargeDhaka: number;
  shippingChargeOutside: number;
  freeShippingThreshold: number;
  lowStockDefaultThreshold: number;
  returnPolicy: string;
  refundPolicy: string;
  privacyPolicy: string;
  termsAndConditions: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AdminUserRecord {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  roleId: number;
  roleName: string;
  roleSlug: string;
  isActive: boolean;
  lastLoginAt: string | null;
  failedLoginCount: number;
  lastFailedLoginAt: string | null;
  createdAt: string;
}

export interface RoleRecord {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  permissionIds: number[];
}

export interface PermissionRecord {
  id: number;
  code: string;
  label: string;
  module: string;
}

export interface ActivityLogRecord {
  id: number;
  adminEmail: string;
  adminRole: string | null;
  action: string;
  module: string;
  status: 'success' | 'failed';
  targetId: string | null;
  details: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface SalesReportResponse {
  dateRange: { start: string; end: string };
  summary: {
    grossRevenue: number;
    netRevenue: number;
    totalOrders: number;
    averageOrderValue: number;
    totalDiscount: number;
    totalRefunded: number;
    totalCustomers: number;
    totalSkus: number;
    totalStockUnits: number;
  };
  orders: OrderRecord[];
  payments: PaymentRecord[];
  paymentBreakdown: { method: string; count: number; amount: number }[];
  productPerformance: { sku: string; name: string; units: number; revenue: number }[];
  inventoryReport: {
    id: number;
    sku: string;
    name: string;
    stockQuantity: number;
    lowStockThreshold: number;
    regularPrice: number;
    inventoryValue: number;
    status: string;
  }[];
  customerReport: CustomerRecord[];
  refundReport: RefundRecord[];
}
