import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, X, FolderKanban } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { CategoryRecord } from '../../types/admin';
import { StatusBadge } from './StatusBadge';

export const CategoriesView: React.FC = () => {
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState('');
  const [collection, setCollection] = useState('Royal Couture');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<CategoryRecord[]>('/api/categories');
      setCategories(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openModal = (cat?: CategoryRecord) => {
    if (cat) {
      setEditing(cat);
      setName(cat.name);
      setCollection(cat.collection);
      setDescription(cat.description ?? '');
      setSortOrder(String(cat.sortOrder));
      setIsActive(cat.isActive);
    } else {
      setEditing(null);
      setName('');
      setCollection('Signature Collection');
      setDescription('');
      setSortOrder(String(categories.length + 1));
      setIsActive(true);
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: name.trim(),
        collection: collection.trim(),
        description: description.trim(),
        sortOrder: Number(sortOrder),
        isActive,
      };
      if (editing) {
        await apiRequest(`/api/categories/${editing.id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/api/categories', { method: 'POST', body });
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/categories/${id}`, { method: 'DELETE' });
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete category');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#26112C]">
            Categories & Couture Collections
          </h2>
          <p className="text-xs text-[#6B5475]">
            Organize NIKITA garments by category and seasonal collection for storefront navigation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg nikita-royal-gradient text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#E6C775]" />
          New Category
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {categories.map((c) => (
          <div
            key={c.id}
            className="bg-white rounded-xl border border-[#E8DCF2] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#F6F0FA] border border-[#E8DCF2] flex items-center justify-center">
                    <FolderKanban className="w-4 h-4 text-[#9D174D]" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#26112C] leading-tight">
                      {c.name}
                    </h3>
                    <p className="text-[11px] font-medium text-[#9D174D]">{c.collection}</p>
                  </div>
                </div>
                <StatusBadge value={c.isActive ? 'active' : 'inactive'} />
              </div>
              <p className="text-xs text-[#6B5475] mt-3 leading-relaxed">
                {c.description || 'Curated NIKITA luxury fashion category.'}
              </p>
            </div>

            <div className="pt-3 border-t border-[#F3ECF8] flex items-center justify-between text-xs">
              <span className="font-mono text-[#594364]">
                {c.productCount ?? 0} product(s) · Order #{c.sortOrder}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openModal(c)}
                  className="p-1.5 rounded-lg text-[#594364] hover:bg-[#F6F0FA] hover:text-[#9D174D] cursor-pointer"
                  title="Edit"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  className="p-1.5 rounded-lg text-[#594364] hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {!loading && categories.length === 0 && (
          <div className="col-span-full bg-white rounded-xl border border-[#E8DCF2] p-10 text-center text-xs text-[#8C6D9B]">
            No categories created yet.
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/55 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6F7] flex items-center justify-between nikita-soft-gradient">
              <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                {editing ? 'Edit Category' : 'Create Category'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#6B5475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Collection *</label>
                <input
                  type="text"
                  required
                  value={collection}
                  onChange={(e) => setCollection(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#3B0D44] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#E8DCF2] rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <label className="block font-semibold text-[#3B0D44] mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="w-24 px-3 py-1.5 font-mono border border-[#E8DCF2] rounded-lg"
                  />
                </div>
                <label className="inline-flex items-center gap-2 font-semibold text-[#3B0D44] mt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-[#9D174D] w-4 h-4"
                  />
                  Active on Storefront
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E8DCF2] font-semibold text-[#594364] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
