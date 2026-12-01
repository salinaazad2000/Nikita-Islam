import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  Upload,
  Star,
  X,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
} from 'lucide-react';
import { apiRequest, formatBDT, uploadProductImages } from '../../lib/api';
import { CategoryRecord, ProductRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

interface ProductFormState {
  productCode: string;
  sku: string;
  name: string;
  brand: string;
  categoryId: string;
  collection: string;
  description: string;
  regularPrice: string;
  salePrice: string;
  material: string;
  availableSizes: string[];
  availableColorsText: string;
  tagsText: string;
  stockQuantity: string;
  lowStockThreshold: string;
  isFeatured: boolean;
  status: 'published' | 'draft' | 'archived';
  imageUrls: string[];
}

const EMPTY_FORM: ProductFormState = {
  productCode: '',
  sku: '',
  name: '',
  brand: 'NIKITA',
  categoryId: '',
  collection: 'Royal Couture',
  description: '',
  regularPrice: '',
  salePrice: '',
  material: 'Pure Mulberry Silk',
  availableSizes: ['S', 'M', 'L', 'XL'],
  availableColorsText: 'Royal Magenta, Champagne Gold',
  tagsText: 'couture, luxury, signature',
  stockQuantity: '15',
  lowStockThreshold: '5',
  isFeatured: false,
  status: 'published',
  imageUrls: ['/src/assets/images/nikita_magenta_silk_1796098092857.jpg'],
};

interface ProductsViewProps {
  globalSearch: string;
}

export const ProductsView: React.FC<ProductsViewProps> = ({ globalSearch }) => {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [detailProduct, setDetailProduct] = useState<ProductRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const effectiveSearch = search || globalSearch;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '12',
        sort,
      });
      if (effectiveSearch.trim()) qs.set('search', effectiveSearch.trim());
      if (categoryId) qs.set('categoryId', categoryId);
      if (status !== 'all') qs.set('status', status);

      const [prodRes, catRes] = await Promise.all([
        apiRequest<{
          items: ProductRecord[];
          pagination: { total: number; totalPages: number };
        }>(`/api/products?${qs.toString()}`),
        apiRequest<CategoryRecord[]>('/api/categories'),
      ]);
      setProducts(prodRes.items);
      setTotalItems(prodRes.pagination.total);
      setTotalPages(prodRes.pagination.totalPages);
      setCategories(catRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [page, sort, effectiveSearch, categoryId, status]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0] ? String(categories[0].id) : '',
      productCode: `NIK-PRD-${Math.floor(100 + Math.random() * 899)}`,
      sku: `NIK-${Math.floor(1000 + Math.random() * 8999)}`,
    });
    setModalOpen(true);
  };

  const openEditModal = (p: ProductRecord) => {
    setEditingId(p.id);
    setForm({
      productCode: p.productCode,
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      categoryId: p.categoryId ? String(p.categoryId) : '',
      collection: p.collection,
      description: p.description,
      regularPrice: String(p.regularPrice),
      salePrice: p.salePrice !== null ? String(p.salePrice) : '',
      material: p.material,
      availableSizes: p.availableSizes ?? ['S', 'M', 'L'],
      availableColorsText: (p.availableColors ?? []).join(', '),
      tagsText: (p.tags ?? []).join(', '),
      stockQuantity: String(p.stockQuantity),
      lowStockThreshold: String(p.lowStockThreshold),
      isFeatured: p.isFeatured,
      status: p.status,
      imageUrls: (p.images ?? []).map((img) => img.url),
    });
    setModalOpen(true);
  };

  const toggleSize = (sz: string) => {
    setForm((prev) => ({
      ...prev,
      availableSizes: prev.availableSizes.includes(sz)
        ? prev.availableSizes.filter((s) => s !== sz)
        : [...prev.availableSizes, sz],
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const urls = await uploadProductImages(e.target.files);
      setForm((prev) => ({ ...prev, imageUrls: [...prev.imageUrls, ...urls] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        productCode: form.productCode.trim() || undefined,
        sku: form.sku.trim(),
        name: form.name.trim(),
        brand: form.brand.trim() || 'NIKITA',
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        collection: form.collection.trim() || 'Royal Couture',
        description: form.description.trim(),
        regularPrice: Number(form.regularPrice),
        salePrice: form.salePrice.trim() ? Number(form.salePrice) : null,
        material: form.material.trim() || 'Pure Silk',
        availableSizes: form.availableSizes.length > 0 ? form.availableSizes : ['M'],
        availableColors: form.availableColorsText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        tags: form.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        stockQuantity: Number(form.stockQuantity),
        lowStockThreshold: Number(form.lowStockThreshold),
        isFeatured: form.isFeatured,
        status: form.status,
        imageUrls: form.imageUrls,
      };

      if (editingId) {
        await apiRequest(`/api/products/${editingId}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/products', { method: 'POST', body: payload });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-[#8C6D9B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, fabric..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8DCF2] rounded-lg text-[#3B0D44]"
          >
            <option value="newest">Newest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock_asc">Lowest Stock</option>
            <option value="name_asc">Name A–Z</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg nikita-royal-gradient text-white text-xs font-semibold hover:opacity-95 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#E6C775]" />
          Add New Product
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Products Data Table */}
      <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                <th className="px-5 py-3.5 font-semibold">Product</th>
                <th className="px-4 py-3.5 font-semibold">SKU & Category</th>
                <th className="px-4 py-3.5 font-semibold">Sizes & Material</th>
                <th className="px-4 py-3.5 font-semibold text-right">Pricing</th>
                <th className="px-4 py-3.5 font-semibold text-right">Stock</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECF8] text-xs">
              {products.map((p) => {
                const primaryImg = p.images?.[0]?.url;
                const stockState =
                  p.stockQuantity <= 0
                    ? 'Out of Stock'
                    : p.stockQuantity <= p.lowStockThreshold
                      ? 'Low Stock'
                      : 'In Stock';
                return (
                  <tr key={p.id} className="hover:bg-[#FAF7FC]/75 transition">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        {primaryImg ? (
                          <img
                            src={primaryImg}
                            alt={p.name}
                            className="w-11 h-14 rounded-lg object-cover border border-[#E8DCF2] shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-14 rounded-lg bg-[#F6F0FA] border border-[#E8DCF2] flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-[#A78BB5]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-[#26112C] truncate">{p.name}</p>
                            {p.isFeatured && (
                              <Star className="w-3.5 h-3.5 text-[#C9A24D] fill-[#C9A24D] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-[#7A5E87] mt-0.5">
                            {p.collection} · {p.productCode}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-mono font-medium text-[#3B0D44]">{p.sku}</p>
                      <p className="text-[11px] text-[#7A5E87] mt-0.5">{p.categoryName}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-[#3B0D44] font-medium">
                        {(p.availableSizes ?? []).join(' · ')}
                      </p>
                      <p className="text-[11px] text-[#7A5E87] mt-0.5 truncate max-w-[180px]">
                        {p.material}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                      {p.salePrice ? (
                        <>
                          <p className="font-mono font-semibold text-[#9D174D]">
                            {formatBDT(p.salePrice)}
                          </p>
                          <p className="font-mono text-[11px] text-[#9A82A6] line-through">
                            {formatBDT(p.regularPrice)}
                          </p>
                        </>
                      ) : (
                        <p className="font-mono font-semibold text-[#26112C]">
                          {formatBDT(p.regularPrice)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className="font-mono font-semibold text-[#26112C] tabular-nums">
                        {p.stockQuantity} units
                      </p>
                      <div className="mt-1">
                        <StatusBadge value={stockState} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={p.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailProduct(p)}
                          className="p-1.5 rounded-lg text-[#594364] hover:bg-[#F6F0FA] hover:text-[#3B0D44] cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="p-1.5 rounded-lg text-[#594364] hover:bg-[#F6F0FA] hover:text-[#9D174D] cursor-pointer"
                          title="Edit Product"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === p.id ? (
                          <div className="inline-flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(p.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded border border-[#E8DCF2] text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="p-1.5 rounded-lg text-[#594364] hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && products.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[#8C6D9B]">
                    No products matched your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3.5 border-t border-[#EFE6F7] bg-[#FAF7FC] flex items-center justify-between text-xs text-[#6B5475]">
          <span>
            Showing <strong className="text-[#26112C]">{products.length}</strong> of{' '}
            <strong className="text-[#26112C]">{totalItems}</strong> products
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded border border-[#E8DCF2] bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-xs">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded border border-[#E8DCF2] bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/55 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-[#EFE6F7] flex items-center justify-between nikita-soft-gradient">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                  {editingId ? 'Edit Couture Product' : 'Add New NIKITA Product'}
                </h3>
                <p className="text-xs text-[#6B5475]">
                  Changes sync directly to the live PostgreSQL catalog and NIKITA storefront.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#6B5475] hover:text-[#26112C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#3B0D44] mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., Royal Magenta Mulberry Silk Anarkali"
                    className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">SKU *</label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full px-3.5 py-2 font-mono border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Product Code</label>
                  <input
                    type="text"
                    value={form.productCode}
                    onChange={(e) => setForm({ ...form, productCode: e.target.value })}
                    className="w-full px-3.5 py-2 font-mono border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Category</label>
                  <select
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg bg-white"
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Collection</label>
                  <input
                    type="text"
                    value={form.collection}
                    onChange={(e) => setForm({ ...form, collection: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Regular Price (BDT) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.regularPrice}
                    onChange={(e) => setForm({ ...form, regularPrice: e.target.value })}
                    className="w-full px-3.5 py-2 font-mono border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Discount / Sale Price (BDT)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.salePrice}
                    onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-3.5 py-2 font-mono border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Material / Fabric *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.material}
                    onChange={(e) => setForm({ ...form, material: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">Stock Qty *</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={form.stockQuantity}
                      onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                      className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">
                      Low Threshold
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={form.lowStockThreshold}
                      onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                      className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Sizes Selector */}
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-2">Available Sizes</label>
                <div className="flex flex-wrap gap-2">
                  {ALL_SIZES.map((sz) => {
                    const active = form.availableSizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => toggleSize(sz)}
                        className={`px-3.5 py-1.5 rounded-lg font-mono font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-[#9D174D] text-white border-[#9D174D]'
                            : 'bg-white text-[#594364] border-[#E8DCF2] hover:border-[#9D174D]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Available Colors (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.availableColorsText}
                    onChange={(e) => setForm({ ...form, availableColorsText: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">
                    Product Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                    className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                />
              </div>

              {/* Multi-Image Upload */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-semibold text-[#3B0D44]">Product Images</label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8DCF2] bg-[#FAF7FC] hover:border-[#9D174D] text-[#3B0D44] font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#9D174D]" />
                    {uploading ? 'Uploading...' : 'Upload Images'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-3">
                  {form.imageUrls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative w-20 h-24 rounded-lg overflow-hidden border border-[#E8DCF2]"
                    >
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#26112C]/80 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Status & Featured */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#EFE6F7]">
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-semibold text-[#3B0D44] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                      className="accent-[#9D174D] w-4 h-4"
                    />
                    Featured on Storefront
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as 'published' | 'draft' | 'archived',
                      })
                    }
                    className="px-3 py-1.5 border border-[#E8DCF2] rounded-lg bg-white font-semibold text-[#3B0D44]"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-[#E8DCF2] text-[#594364] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-lg nikita-royal-gradient text-white font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'Saving...' : editingId ? 'Update Product' : 'Publish Product'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Detail Drawer */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#26112C]/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-[#EFE6F7] pb-4">
              <div>
                <p className="font-mono text-[11px] text-[#9D174D] font-semibold">
                  {detailProduct.productCode} · {detailProduct.sku}
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#26112C] mt-0.5">
                  {detailProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="p-1.5 text-[#6B5475] hover:text-[#26112C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailProduct.images && detailProduct.images.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5">
                {detailProduct.images.map((img) => (
                  <img
                    key={img.id}
                    src={img.url}
                    alt={detailProduct.name}
                    className="w-full aspect-[3/4] object-cover rounded-lg border border-[#E8DCF2]"
                  />
                ))}
              </div>
            )}

            <p className="text-xs text-[#4B3456] leading-relaxed">{detailProduct.description}</p>

            <div className="grid grid-cols-2 gap-3 text-xs bg-[#FAF7FC] p-4 rounded-xl border border-[#E8DCF2]">
              <div>
                <span className="text-[#7A5E87]">Category</span>
                <p className="font-semibold text-[#26112C]">{detailProduct.categoryName}</p>
              </div>
              <div>
                <span className="text-[#7A5E87]">Collection</span>
                <p className="font-semibold text-[#26112C]">{detailProduct.collection}</p>
              </div>
              <div>
                <span className="text-[#7A5E87]">Material</span>
                <p className="font-semibold text-[#26112C]">{detailProduct.material}</p>
              </div>
              <div>
                <span className="text-[#7A5E87]">Stock Available</span>
                <p className="font-mono font-semibold text-[#26112C]">
                  {detailProduct.stockQuantity} units
                </p>
              </div>
              <div>
                <span className="text-[#7A5E87]">Regular Price</span>
                <p className="font-mono font-semibold text-[#26112C]">
                  {formatBDT(detailProduct.regularPrice)}
                </p>
              </div>
              <div>
                <span className="text-[#7A5E87]">Sale Price</span>
                <p className="font-mono font-semibold text-[#9D174D]">
                  {detailProduct.salePrice ? formatBDT(detailProduct.salePrice) : '—'}
                </p>
              </div>
            </div>

            <div className="text-xs space-y-2">
              <p className="font-semibold text-[#3B0D44]">
                Sizes: <span className="font-mono">{detailProduct.availableSizes.join(', ')}</span>
              </p>
              <p className="font-semibold text-[#3B0D44]">
                Colors: <span className="font-normal">{detailProduct.availableColors.join(', ')}</span>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
