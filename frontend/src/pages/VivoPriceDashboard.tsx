import React, { useEffect, useMemo, useState } from 'react';
import {
  Smartphone,
  IndianRupee,
  TrendingUp,
  Search,
  Plus,
  Edit3,
  Trash2,
  ArrowUpDown,
  LogOut,
  X,
  BarChart2,
  Table as TableIcon,
} from 'lucide-react';
import { api, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface VivoPhone {
  id: string;
  model: string;
  variant: string;
  colour: string;
  store_price: number;
  discount_pct: number;
}

type SortKey = 'model' | 'variant' | 'colour' | 'store_price' | 'discount_pct';

export function VivoPriceDashboard() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [phones, setPhones] = useState<VivoPhone[]>([]);
  const [loading, setLoading] = useState(true);

  // Search, filter & sort
  const [search, setSearch] = useState('');
  const [variantFilter, setVariantFilter] = useState('ALL');
  const [colourFilter, setColourFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('store_price');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPhone, setEditingPhone] = useState<VivoPhone | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    model: '',
    variant: '',
    colour: '',
    store_price: '',
    discount_pct: '0',
  });

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<VivoPhone | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPhones = async () => {
    setLoading(true);
    try {
      const res = await api.get('/vivo-phones');
      setPhones(res.data.phones || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPhones();
  }, []);

  const uniqueVariants = useMemo(
    () => Array.from(new Set(phones.map((p) => p.variant))).sort(),
    [phones]
  );

  const uniqueColours = useMemo(
    () => Array.from(new Set(phones.map((p) => p.colour))).sort(),
    [phones]
  );

  const filteredPhones = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = phones.filter((p) => {
      if (variantFilter !== 'ALL' && p.variant !== variantFilter) return false;
      if (colourFilter !== 'ALL' && p.colour !== colourFilter) return false;
      if (!q) return true;
      return (
        p.model.toLowerCase().includes(q) ||
        p.variant.toLowerCase().includes(q) ||
        p.colour.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [phones, search, variantFilter, colourFilter, sortKey, sortDir]);

  // Summary metrics calculated dynamically from filtered dataset so cards, chart & table stay 100% consistent
  const summary = useMemo(() => {
    const total = filteredPhones.length;
    const sum = filteredPhones.reduce((acc, p) => acc + p.store_price, 0);
    const avg = total > 0 ? Math.round(sum / total) : 0;
    const max = total > 0 ? Math.max(...filteredPhones.map((p) => p.store_price)) : 0;
    return { total, avg, max };
  }, [filteredPhones]);

  // Horizontal bar chart always ordered highest to lowest store price
  const chartPhones = useMemo(
    () => [...filteredPhones].sort((a, b) => b.store_price - a.store_price),
    [filteredPhones]
  );

  const maxChartPrice = useMemo(
    () => (chartPhones.length > 0 ? Math.max(...chartPhones.map((p) => p.store_price)) : 1),
    [chartPhones]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'store_price' || key === 'discount_pct' ? 'desc' : 'asc');
    }
  };

  const openAddModal = () => {
    setEditingPhone(null);
    setForm({ model: '', variant: '', colour: '', store_price: '', discount_pct: '0' });
    setModalOpen(true);
  };

  const openEditModal = (p: VivoPhone) => {
    setEditingPhone(p);
    setForm({
      model: p.model,
      variant: p.variant,
      colour: p.colour,
      store_price: String(p.store_price),
      discount_pct: String(p.discount_pct),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      model: form.model.trim(),
      variant: form.variant.trim(),
      colour: form.colour.trim(),
      store_price: Number(form.store_price),
      discount_pct: Number(form.discount_pct || 0),
    };
    if (!payload.model || !payload.variant || !payload.colour) {
      showToast('Model, Variant, and Colour are required.', 'error');
      return;
    }
    if (!Number.isFinite(payload.store_price) || payload.store_price <= 0) {
      showToast('Store Price must be greater than 0.', 'error');
      return;
    }
    if (!Number.isFinite(payload.discount_pct) || payload.discount_pct < 0 || payload.discount_pct > 95) {
      showToast('Discount (%) must be between 0 and 95.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingPhone) {
        await api.patch(`/vivo-phones/${editingPhone.id}`, payload);
        showToast(`${payload.model} updated.`, 'success');
      } else {
        await api.post('/vivo-phones', payload);
        showToast(`${payload.model} added.`, 'success');
      }
      setModalOpen(false);
      await loadPhones();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/vivo-phones/${deleteTarget.id}`);
      showToast(`${deleteTarget.model} removed.`, 'success');
      setDeleteTarget(null);
      await loadPhones();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-slate-900">
      {/* Top Vivo Blue-and-White Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-blue-100 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 text-white flex items-center justify-center shadow-md shadow-blue-600/20">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-tight">
                Vivo India Store
              </h1>
              <p className="text-xs text-blue-600 font-medium">
                Smartphone Price Management Dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm shadow-blue-600/20 transition"
            >
              <Plus className="w-4 h-4" />
              Add Vivo Phone
            </button>
            {user && (
              <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-slate-200">
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-800">{user.name}</div>
                  <div className="text-[10px] text-slate-500">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* A. Overall Summary Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-blue-100 p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Phones Listed
              </p>
              <p className="text-3xl font-extrabold text-slate-900 mt-1">
                {loading ? '—' : summary.total}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Smartphone className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-blue-100 p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Average Store Price
              </p>
              <p className="text-3xl font-extrabold text-blue-700 mt-1">
                {loading ? '—' : formatINR(summary.avg)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <IndianRupee className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-blue-100 p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Highest Store Price
              </p>
              <p className="text-3xl font-extrabold text-blue-600 mt-1">
                {loading ? '—' : formatINR(summary.max)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>
        </section>

        {/* B & C. Two-Column Layout: Horizontal Chart (Left) & Price Details Table (Right) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* B. Store Price by Model (Horizontal Bar Chart) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-blue-100 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Store Price by Model</h2>
              </div>
              <span className="text-[11px] font-medium text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full">
                Highest to Lowest
              </span>
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading chart...</div>
            ) : chartPhones.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No Vivo phone models to display.
              </div>
            ) : (
              <div className="space-y-3">
                {chartPhones.map((phone) => {
                  const pct = Math.max(4, Math.round((phone.store_price / maxChartPrice) * 100));
                  return (
                    <div key={phone.id} className="space-y-1 group">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 truncate" title={`${phone.model} (${phone.variant})`}>
                          {phone.model}
                        </span>
                        <span className="font-bold text-blue-700 shrink-0 tabular-nums">
                          {formatINR(phone.store_price)}
                        </span>
                      </div>
                      <div className="w-full h-3 bg-blue-50 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-700 group-hover:from-blue-600 group-hover:to-blue-800 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* C. Price Details Table */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-blue-100 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <TableIcon className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Price Details ({filteredPhones.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search model, variant, colour..."
                    className="h-8 pl-8 pr-7 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:outline-none w-52"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={variantFilter}
                  onChange={(e) => setVariantFilter(e.target.value)}
                  className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:border-blue-500 focus:outline-none"
                >
                  <option value="ALL">All Variants</option>
                  {uniqueVariants.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>

                <select
                  value={colourFilter}
                  onChange={(e) => setColourFilter(e.target.value)}
                  className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:border-blue-500 focus:outline-none"
                >
                  <option value="ALL">All Colours</option>
                  {uniqueColours.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-blue-600 text-white">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">
                      <button type="button" onClick={() => toggleSort('model')} className="inline-flex items-center gap-1 hover:opacity-90">
                        Model <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <button type="button" onClick={() => toggleSort('variant')} className="inline-flex items-center gap-1 hover:opacity-90">
                        Variant <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <button type="button" onClick={() => toggleSort('colour')} className="inline-flex items-center gap-1 hover:opacity-90">
                        Colour <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      <button type="button" onClick={() => toggleSort('store_price')} className="inline-flex items-center gap-1 hover:opacity-90 ml-auto">
                        Store Price <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      <button type="button" onClick={() => toggleSort('discount_pct')} className="inline-flex items-center gap-1 hover:opacity-90 ml-auto">
                        Discount <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Loading Vivo smartphone prices...
                      </td>
                    </tr>
                  ) : filteredPhones.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No Vivo smartphones match your search or filters.
                      </td>
                    </tr>
                  ) : (
                    filteredPhones.map((phone) => (
                      <tr key={phone.id} className="hover:bg-blue-50/50 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {phone.model}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{phone.variant}</td>
                        <td className="py-2.5 px-3 text-slate-600">{phone.colour}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-blue-700 tabular-nums">
                          {formatINR(phone.store_price)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                            {phone.discount_pct}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(phone)}
                            title="Edit"
                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(phone)}
                            title="Delete"
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition ml-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Add / Edit Phone Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {editingPhone ? `Edit ${editingPhone.model}` : 'Add Vivo Smartphone'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Model *</label>
                <input
                  required
                  placeholder="e.g. X500 Pro"
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  className="mt-1 w-full h-9 px-3 text-xs rounded-lg border border-slate-200 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Variant (RAM + Storage) *</label>
                  <input
                    required
                    placeholder="e.g. 12GB + 256GB"
                    value={form.variant}
                    onChange={(e) => setForm({ ...form, variant: e.target.value })}
                    className="mt-1 w-full h-9 px-3 text-xs rounded-lg border border-slate-200 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Colour *</label>
                  <input
                    required
                    placeholder="e.g. Eternal Black"
                    value={form.colour}
                    onChange={(e) => setForm({ ...form, colour: e.target.value })}
                    className="mt-1 w-full h-9 px-3 text-xs rounded-lg border border-slate-200 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Store Price (₹) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="49999"
                    value={form.store_price}
                    onChange={(e) => setForm({ ...form, store_price: e.target.value })}
                    className="mt-1 w-full h-9 px-3 text-xs rounded-lg border border-slate-200 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="95"
                    step="0.01"
                    placeholder="25"
                    value={form.discount_pct}
                    onChange={(e) => setForm({ ...form, discount_pct: e.target.value })}
                    className="mt-1 w-full h-9 px-3 text-xs rounded-lg border border-slate-200 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingPhone ? 'Update Price' : 'Save Phone'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-100 shadow-xl w-full max-w-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Remove Smartphone Listing</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to remove <strong>{deleteTarget.model}</strong> ({deleteTarget.variant}, {deleteTarget.colour})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-4 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleting ? 'Removing...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
