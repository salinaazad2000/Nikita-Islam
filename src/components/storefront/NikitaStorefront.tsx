import React, { useCallback, useEffect, useState } from 'react';
import {
  ShoppingBag,
  ShieldCheck,
  Search,
  X,
  Plus,
  Minus,
  CheckCircle2,
  Package,
  Truck,
  TicketPercent,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { apiRequest, formatBDT, formatDateTime } from '../../lib/api';
import { CategoryRecord, ProductRecord, WebsiteSettingsRecord } from '../../types/admin';
import { StatusBadge } from '../admin/StatusBadge';

interface StorefrontBootstrap {
  settings: WebsiteSettingsRecord | null;
  categories: CategoryRecord[];
  products: ProductRecord[];
}

interface CartEntry {
  product: ProductRecord;
  size: string;
  color: string;
  quantity: number;
}

interface TrackedOrder {
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  totalAmount: number;
  shippingCity: string;
  expectedDeliveryDate: string | null;
  createdAt: string;
  items: { productName: string; size: string; color: string; quantity: number }[];
  history: { newStatus: string; note: string | null; createdAt: string }[];
}

interface NikitaStorefrontProps {
  onOpenAdmin: () => void;
}

const PAYMENT_METHODS = [
  'bKash',
  'Nagad',
  'Rocket',
  'Visa',
  'MasterCard',
  'Cash on Delivery',
] as const;

export const NikitaStorefront: React.FC<NikitaStorefrontProps> = ({ onOpenAdmin }) => {
  const [data, setData] = useState<StorefrontBootstrap | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedProduct, setSelectedProduct] = useState<ProductRecord | null>(null);
  const [selectedSize, setSelectedSize] = useState('M');
  const [selectedColor, setSelectedColor] = useState('');

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('Dhaka');
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_METHODS)[number]>('bKash');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    campaignName: string;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState<string | null>(null);

  // Order Tracker modal
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [trackInput, setTrackInput] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);

  const loadStore = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<StorefrontBootstrap>('/api/store/bootstrap', {
        authenticated: false,
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const openProduct = (p: ProductRecord) => {
    setSelectedProduct(p);
    setSelectedSize(p.availableSizes[0] ?? 'M');
    setSelectedColor(p.availableColors[0] ?? 'Signature');
  };

  const addToBag = () => {
    if (!selectedProduct || selectedProduct.stockQuantity <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) =>
          c.product.id === selectedProduct.id &&
          c.size === selectedSize &&
          c.color === selectedColor
      );
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx
            ? {
                ...item,
                quantity: Math.min(selectedProduct.stockQuantity, item.quantity + 1),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product: selectedProduct,
          size: selectedSize,
          color: selectedColor,
          quantity: 1,
        },
      ];
    });
    setSelectedProduct(null);
    setCartOpen(true);
  };

  const updateCartQty = (idx: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item, i) =>
          i === idx
            ? {
                ...item,
                quantity: Math.min(item.product.stockQuantity, item.quantity + delta),
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const subtotal = cart.reduce(
    (sum, c) => sum + (c.product.salePrice ?? c.product.regularPrice) * c.quantity,
    0
  );
  const freeThreshold = data?.settings?.freeShippingThreshold ?? 5000;
  const shippingFee =
    cart.length === 0
      ? 0
      : subtotal >= freeThreshold
        ? 0
        : shippingCity.toLowerCase().includes('dhaka')
          ? (data?.settings?.shippingChargeDhaka ?? 80)
          : (data?.settings?.shippingChargeOutside ?? 150);
  const discount = appliedCoupon?.discountAmount ?? 0;
  const grandTotal = Math.max(0, subtotal - discount + shippingFee);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || subtotal <= 0) return;
    setCouponError(null);
    try {
      const res = await apiRequest<{
        code: string;
        campaignName: string;
        discountAmount: number;
      }>('/api/store/coupons/validate', {
        method: 'POST',
        authenticated: false,
        body: { code: couponCode.trim(), subtotal },
      });
      setAppliedCoupon(res);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setPlacingOrder(true);
    setOrderError(null);
    try {
      const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const created = await apiRequest<{ orderNumber: string }>('/api/store/orders', {
        method: 'POST',
        authenticated: false,
        body: {
          idempotencyKey,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          shippingAddress: shippingAddress.trim(),
          shippingCity: shippingCity.trim(),
          paymentMethod,
          couponCode: appliedCoupon?.code ?? null,
          items: cart.map((c) => ({
            productId: c.product.id,
            size: c.size,
            color: c.color,
            quantity: c.quantity,
          })),
        },
      });
      setConfirmedOrderNumber(created.orderNumber);
      setCart([]);
      setAppliedCoupon(null);
      setCouponCode('');
      await loadStore();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to place order');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackInput.trim()) return;
    setTrackingLoading(true);
    setTrackError(null);
    setTrackedOrder(null);
    try {
      const res = await apiRequest<TrackedOrder>(
        `/api/store/orders/track/${encodeURIComponent(trackInput.trim())}`,
        { authenticated: false }
      );
      setTrackedOrder(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setTrackingLoading(false);
    }
  };

  const settings = data?.settings;
  const visibleProducts = (data?.products ?? []).filter((p) =>
    activeCategoryId ? p.categoryId === activeCategoryId : true
  );

  return (
    <div className="min-h-screen bg-[#FAF7FC] text-[#26112C]">
      {/* Storefront Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E8DCF2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {settings?.brandLogoUrl ? (
              <img
                src={settings.brandLogoUrl}
                alt={settings.websiteName}
                className="w-9 h-9 rounded-lg object-cover border border-[#C9A24D]/40"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg nikita-royal-gradient flex items-center justify-center">
                <span className="font-display text-xl font-bold text-[#E6C775]">N</span>
              </div>
            )}
            <div>
              <p className="font-display text-2xl font-bold tracking-[0.22em] leading-none text-[#26112C]">
                {settings?.websiteName ?? 'NIKITA'}
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#9D174D] font-semibold mt-0.5 hidden sm:block">
                {settings?.tagline ?? 'Luxury Haute Couture'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setTrackerOpen(true);
                setTrackError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-[#9D174D] text-xs font-semibold text-[#3B0D44] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5 text-[#9D174D]" />
              Track Order
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg nikita-royal-gradient text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#E6C775]" />
              Bag ({cart.reduce((s, c) => s + c.quantity, 0)})
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF7FC] border border-[#C9A24D]/70 hover:bg-[#F3E9FA] text-xs font-semibold text-[#3B0D44] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C9A24D]" />
              Admin Portal
            </button>
          </div>
        </div>
      </header>

      {/* Hero Campaign Banner (Live from Website Settings) */}
      <section className="relative min-h-[420px] flex items-center overflow-hidden bg-[#26092D]">
        <img
          src={
            settings?.homepageBannerImageUrl ||
            '/src/assets/images/nikita_couture_banner_1796098091235.jpg'
          }
          alt="NIKITA Couture Campaign"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, rgba(38, 9, 45, 0.88) 0%, rgba(109, 20, 83, 0.62) 58%, rgba(201, 162, 77, 0.25) 100%)',
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-16 text-white w-full">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.28em] text-[#E6C775] font-semibold mb-3">
              {settings?.tagline ?? 'Timeless Luxury & Contemporary Haute Couture'}
            </p>
            <h1 className="font-display text-4xl sm:text-6xl font-semibold leading-[1.06] mb-4">
              {settings?.homepageBannerTitle ?? 'The Royal Silk & Velvet Atelier'}
            </h1>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed mb-7 max-w-xl">
              {settings?.homepageBannerSubtitle ??
                'Handcrafted couture silhouettes curated in Dhaka. Complimentary express delivery on orders above ৳5,000.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="px-3.5 py-2 rounded-lg bg-white/15 backdrop-blur-xs border border-white/25 font-medium">
                Use code <strong className="font-mono text-[#E6C775]">NIKITA15</strong> for 15% off
              </span>
              <span className="text-white/80">
                Free shipping over {formatBDT(freeThreshold)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Live Catalog Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#9D174D] font-semibold">
              Curated Wardrobe
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#26112C] mt-1">
              Signature NIKITA Collections
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveCategoryId(null)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                activeCategoryId === null
                  ? 'bg-[#9D174D] text-white border-[#9D174D]'
                  : 'bg-white text-[#4B3456] border-[#E8DCF2]'
              }`}
            >
              All Creations
            </button>
            {(data?.categories ?? []).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryId(cat.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  activeCategoryId === cat.id
                    ? 'bg-[#9D174D] text-white border-[#9D174D]'
                    : 'bg-white text-[#4B3456] border-[#E8DCF2]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs text-[#8C6D9B]">
            Loading live NIKITA collection...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleProducts.map((p) => {
              const outOfStock = p.stockQuantity <= 0;
              const imgUrl =
                p.images?.[0]?.url ||
                '/src/assets/images/nikita_magenta_silk_1796098092857.jpg';
              return (
                <article
                  key={p.id}
                  className="bg-white rounded-2xl border border-[#E8DCF2] overflow-hidden flex flex-col hover:border-[#C9A24D] transition"
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-[#F6F0FA]">
                    <img
                      src={imgUrl}
                      alt={p.name}
                      className="w-full h-full object-cover hover:scale-[1.03] transition duration-500"
                    />
                    {outOfStock && (
                      <div className="absolute top-3 right-3">
                        <StatusBadge value="Out of Stock" />
                      </div>
                    )}
                    {!outOfStock && p.isFeatured && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#26112C]/85 text-[#E6C775] text-[10px] uppercase tracking-wider font-semibold">
                        Atelier Featured
                      </span>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-[#9D174D] font-semibold">
                        {p.collection} · {p.material}
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#26112C] mt-1 leading-tight">
                        {p.name}
                      </h3>
                      <p className="text-xs text-[#6B5475] mt-2 line-clamp-2 leading-relaxed">
                        {p.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#F3ECF8] flex items-center justify-between gap-3">
                      <div className="tabular-nums">
                        {p.salePrice ? (
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-base font-bold text-[#9D174D]">
                              {formatBDT(p.salePrice)}
                            </span>
                            <span className="font-mono text-xs text-[#9A82A6] line-through">
                              {formatBDT(p.regularPrice)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-base font-bold text-[#26112C]">
                            {formatBDT(p.regularPrice)}
                          </span>
                        )}
                        <p className="text-[11px] text-[#8C6D9B]">
                          {outOfStock ? 'Currently Sold Out' : `${p.stockQuantity} in stock`}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => openProduct(p)}
                        className="px-4 py-2 rounded-lg nikita-royal-gradient text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        {outOfStock ? 'Sold Out' : 'Select Size'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Storefront Footer (Synced from Website Settings) */}
      <footer className="bg-[#26092D] text-white/80 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs">
          <div>
            <p className="font-display text-2xl font-bold tracking-[0.22em] text-white">
              {settings?.websiteName ?? 'NIKITA'}
            </p>
            <p className="mt-2 leading-relaxed text-white/70">
              {settings?.tagline ?? 'Luxury Haute Couture & Contemporary Fashion'}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-[#E6C775] uppercase tracking-wider text-[11px] mb-2">
              Atelier Concierge
            </p>
            <p className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-[#E6C775]" />
              {settings?.businessEmail ?? 'concierge@nikitafashion.com'}
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-[#E6C775]" />
              {settings?.phoneNumber ?? '+880 1711-000999'}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#E6C775]" />
              {settings?.contactAddress ?? 'House 42, Road 11, Banani, Dhaka'}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-[#E6C775] uppercase tracking-wider text-[11px] mb-2">
              Policies
            </p>
            <p className="text-white/70 leading-relaxed">
              {settings?.returnPolicy ?? 'Complimentary 7-day size exchange on unworn garments.'}
            </p>
          </div>
        </div>
      </footer>

      {/* Product Variant Picker Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                {selectedProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 text-xs">
              <p className="text-[#594364] leading-relaxed">{selectedProduct.description}</p>
              <div>
                <p className="font-semibold text-[#3B0D44] mb-2">Select Size</p>
                <div className="flex flex-wrap gap-2">
                  {selectedProduct.availableSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3.5 py-1.5 rounded-lg font-mono font-semibold border cursor-pointer ${
                        selectedSize === sz
                          ? 'bg-[#9D174D] text-white border-[#9D174D]'
                          : 'border-[#E8DCF2] text-[#3B0D44]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-semibold text-[#3B0D44] mb-2">Select Color</p>
                <div className="flex flex-wrap gap-2">
                  {selectedProduct.availableColors.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setSelectedColor(col)}
                      className={`px-3.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                        selectedColor === col
                          ? 'bg-[#3B0D44] text-white border-[#3B0D44]'
                          : 'border-[#E8DCF2] text-[#3B0D44]'
                      }`}
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#EFE6F7]">
                <span className="font-mono text-lg font-bold text-[#9D174D]">
                  {formatBDT(selectedProduct.salePrice ?? selectedProduct.regularPrice)}
                </span>
                <button
                  type="button"
                  onClick={addToBag}
                  className="px-5 py-2.5 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                >
                  Add to Bag
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shopping Bag & Live Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#26112C]/55 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                Shopping Bag & Checkout
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  setConfirmedOrderNumber(null);
                }}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 flex-1 space-y-5 text-xs">
              {confirmedOrderNumber ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="font-display text-2xl font-semibold text-[#26112C]">
                    Order Confirmed!
                  </h4>
                  <p className="text-[#4B3456]">
                    Your NIKITA order{' '}
                    <strong className="font-mono text-[#9D174D]">{confirmedOrderNumber}</strong> has
                    been recorded in PostgreSQL and is now visible in the Admin Dashboard.
                  </p>
                  <div className="flex justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTrackInput(confirmedOrderNumber);
                        setCartOpen(false);
                        setTrackerOpen(true);
                      }}
                      className="px-4 py-2 rounded-lg border border-[#E8DCF2] bg-white font-semibold text-[#3B0D44] cursor-pointer"
                    >
                      Track Order
                    </button>
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                    >
                      View in Admin
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-12 text-center text-[#8C6D9B] space-y-2">
                  <Package className="w-8 h-8 mx-auto text-[#C9A24D]" />
                  <p>Your shopping bag is currently empty.</p>
                </div>
              ) : (
                <>
                  {/* Bag Items */}
                  <div className="divide-y divide-[#F3ECF8] border border-[#E8DCF2] rounded-xl overflow-hidden">
                    {cart.map((item, idx) => (
                      <div
                        key={`${item.product.id}-${item.size}-${item.color}`}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#26112C] truncate">
                            {item.product.name}
                          </p>
                          <p className="text-[11px] text-[#7A5E87]">
                            Size {item.size} · {item.color}
                          </p>
                          <p className="font-mono font-semibold text-[#9D174D] mt-1">
                            {formatBDT(
                              (item.product.salePrice ?? item.product.regularPrice) * item.quantity
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, -1)}
                            className="p-1 rounded border border-[#E8DCF2] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono w-6 text-center font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, 1)}
                            className="p-1 rounded border border-[#E8DCF2] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Input */}
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <TicketPercent className="w-4 h-4 text-[#C9A24D] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                          placeholder="Promo code (e.g. NIKITA15)"
                          className="w-full pl-9 pr-3 py-2 font-mono uppercase border border-[#E8DCF2] rounded-lg"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-4 py-2 rounded-lg bg-[#3B0D44] text-white font-semibold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {appliedCoupon && (
                      <p className="text-emerald-700 font-semibold">
                        Applied {appliedCoupon.code} (-{formatBDT(appliedCoupon.discountAmount)})
                      </p>
                    )}
                    {couponError && <p className="text-rose-700">{couponError}</p>}
                  </div>

                  {/* Totals */}
                  <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] space-y-1.5">
                    <div className="flex justify-between text-[#594364]">
                      <span>Subtotal</span>
                      <span className="font-mono">{formatBDT(subtotal)}</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span className="font-mono">-{formatBDT(discount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#594364]">
                      <span>Shipping ({shippingCity})</span>
                      <span className="font-mono">
                        {shippingFee === 0 ? 'Complimentary' : formatBDT(shippingFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-[#26112C] pt-2 border-t border-[#E8DCF2]">
                      <span>Payable Total</span>
                      <span className="font-mono text-[#9D174D]">{formatBDT(grandTotal)}</span>
                    </div>
                  </div>

                  {/* Customer Checkout Form */}
                  <form onSubmit={handleCheckout} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full Name *"
                        className="px-3 py-2 border border-[#E8DCF2] rounded-lg"
                      />
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="Email Address *"
                        className="px-3 py-2 border border-[#E8DCF2] rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Phone (+8801...)*"
                        className="px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        value={shippingCity}
                        onChange={(e) => setShippingCity(e.target.value)}
                        placeholder="City (Dhaka / Chattogram...)"
                        className="px-3 py-2 border border-[#E8DCF2] rounded-lg"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Full Shipping Address *"
                      className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                    />
                    <div>
                      <p className="font-semibold text-[#3B0D44] mb-1.5">Payment Method</p>
                      <div className="grid grid-cols-3 gap-2">
                        {PAYMENT_METHODS.map((pm) => (
                          <button
                            key={pm}
                            type="button"
                            onClick={() => setPaymentMethod(pm)}
                            className={`py-2 px-2 rounded-lg border font-semibold cursor-pointer ${
                              paymentMethod === pm
                                ? 'bg-[#9D174D] text-white border-[#9D174D]'
                                : 'border-[#E8DCF2] text-[#3B0D44]'
                            }`}
                          >
                            {pm}
                          </button>
                        ))}
                      </div>
                    </div>

                    {orderError && <p className="text-rose-700 font-medium">{orderError}</p>}

                    <button
                      type="submit"
                      disabled={placingOrder}
                      className="w-full py-3 rounded-xl nikita-royal-gradient text-white font-semibold text-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {placingOrder ? 'Placing Order...' : `Place Order · ${formatBDT(grandTotal)}`}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Order Tracker Modal */}
      {trackerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                  Track Your NIKITA Order
                </h3>
                <p className="text-xs text-[#6B5475]">
                  Enter your Order ID (e.g., NIK-2026-0001) for live status and expected delivery.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackerOpen(false)}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 text-xs">
              <form onSubmit={handleTrackOrder} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8C6D9B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value.toUpperCase())}
                    placeholder="NIK-2026-0001"
                    className="w-full pl-9 pr-3 py-2 font-mono uppercase border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                >
                  {trackingLoading ? 'Checking...' : 'Track'}
                </button>
              </form>

              {trackError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                  {trackError}
                </div>
              )}

              {trackedOrder && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono font-bold text-sm text-[#3B0D44]">
                        {trackedOrder.orderNumber}
                      </p>
                      <p className="text-[#6B5475] mt-0.5">
                        Expected Delivery:{' '}
                        <strong className="text-[#26112C]">
                          {trackedOrder.expectedDeliveryDate || 'Within 2–4 business days'}
                        </strong>
                      </p>
                    </div>
                    <StatusBadge value={trackedOrder.status} />
                  </div>

                  <div className="space-y-2 border-l-2 border-[#E8DCF2] pl-4 ml-1.5">
                    {trackedOrder.history.map((h, i) => (
                      <div key={i}>
                        <div className="flex items-center gap-2">
                          <StatusBadge value={h.newStatus} />
                          <span className="text-[11px] text-[#8C6D9B]">
                            {formatDateTime(h.createdAt)}
                          </span>
                        </div>
                        {h.note && <p className="text-[#4B3456] mt-1">{h.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
