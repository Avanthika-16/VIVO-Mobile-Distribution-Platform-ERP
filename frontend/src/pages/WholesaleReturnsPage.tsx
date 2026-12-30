import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  PlusCircle,
  Search,
  History,
  X,
  CheckCircle2,
  Clock,
  Package,
  AlertTriangle,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { EmptyState, Pagination } from '../components/UI';
import { api, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const RETURN_REASONS = [
  'Damaged Product',
  'Defective Product',
  'Wrong Product Delivered',
  'Missing Accessories',
  'Incorrect Quantity',
  'Other',
];

const RETURN_STATUSES = [
  'Requested',
  'Pending Approval',
  'Approved',
  'Rejected',
  'Pickup Arranged',
  'In Transit',
  'Received at Warehouse',
  'Inspection in Progress',
  'Accepted',
  'Rejected After Inspection',
  'Refund Processed',
  'Replacement Dispatched',
  'Completed',
];

const STATUS_BADGE: Record<string, string> = {
  Requested: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  'Pending Approval': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  Approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Rejected: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  'Pickup Arranged': 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  'In Transit': 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  'Received at Warehouse': 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  'Inspection in Progress': 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  Accepted: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
  'Rejected After Inspection': 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  'Refund Processed': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  'Replacement Dispatched': 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  Completed: 'bg-emerald-500/25 text-emerald-300 border-emerald-500/40',
};

function getHistory(c: any): any[] {
  return Array.isArray(c.status_history) ? c.status_history : [];
}

function getLatestStatus(c: any): string {
  const h = getHistory(c);
  if (h.length > 0 && h[h.length - 1]?.status) return h[h.length - 1].status;
  return c.outcome === 'PENDING' ? 'Requested' : c.outcome;
}

function getRmaNumber(c: any): string {
  const h = getHistory(c);
  return h[0]?.meta?.rma_number || `RMA-${c.return_id.slice(0, 8).toUpperCase()}`;
}

export function WholesaleReturnsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === 'MANAGEMENT' || user?.role === 'WAREHOUSE';

  const [eligibleOrders, setEligibleOrders] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  // Request Modal
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    invoice_number: '',
    sku_id: '',
    imei: '',
    return_quantity: 1,
    return_reason: 'Damaged Product',
    description: '',
    attachment_url: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // Detail / Admin Update Modal
  const [selected, setSelected] = useState<any | null>(null);
  const [updateForm, setUpdateForm] = useState({
    status: 'Approved',
    remarks: '',
    release_to_stock: false,
    refund_amount: '',
  });
  const [updating, setUpdating] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ordRes, retRes] = await Promise.all([
        api.get('/returns/eligible-orders'),
        api.get('/returns'),
      ]);
      setEligibleOrders(ordRes.data);
      // Exclude warranty claims from ordinary returns list
      setReturns(retRes.data.filter((r: any) => !(r.category || '').startsWith('WARRANTY:')));
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedInvoice = useMemo(
    () => eligibleOrders.find((o) => o.invoice_number === form.invoice_number),
    [eligibleOrders, form.invoice_number]
  );

  const productOptions = useMemo(() => {
    if (!selectedInvoice) return [];
    const map = new Map<string, any>();
    for (const line of selectedInvoice.lines || []) {
      const sku = line.device?.sku;
      if (sku && !map.has(sku.sku_id)) map.set(sku.sku_id, sku);
    }
    return Array.from(map.values());
  }, [selectedInvoice]);

  const deviceOptions = useMemo(() => {
    if (!selectedInvoice) return [];
    return (selectedInvoice.lines || []).filter((l: any) =>
      !form.sku_id ? true : l.device?.sku?.sku_id === form.sku_id
    );
  }, [selectedInvoice, form.sku_id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/returns/requests', {
        invoice_number: form.invoice_number,
        imei: form.imei,
        return_quantity: Number(form.return_quantity) || 1,
        return_reason: form.return_reason,
        description: form.description,
        attachment_url: form.attachment_url || undefined,
      });
      showToast(`Return request ${data.rma_number} created (Device ON_HOLD pending inspection)`, 'success');
      setShowModal(false);
      setForm({
        invoice_number: '',
        sku_id: '',
        imei: '',
        return_quantity: 1,
        return_reason: 'Damaged Product',
        description: '',
        attachment_url: '',
      });
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setUpdating(true);
    try {
      const payload: any = {
        status: updateForm.status,
        remarks: updateForm.remarks,
        release_to_stock: updateForm.release_to_stock,
      };
      if (updateForm.refund_amount) payload.refund_amount = Number(updateForm.refund_amount);
      await api.patch(`/returns/${selected.return_id}/status`, payload);
      showToast('Return request status updated', 'success');
      setSelected(null);
      setUpdateForm({ status: 'Approved', remarks: '', release_to_stock: false, refund_amount: '' });
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const kpis = useMemo(() => {
    let pending = 0;
    let inWarehouse = 0;
    let completed = 0;
    for (const r of returns) {
      const st = getLatestStatus(r);
      if (['Requested', 'Pending Approval'].includes(st)) pending++;
      else if (['Pickup Arranged', 'In Transit', 'Received at Warehouse', 'Inspection in Progress'].includes(st)) inWarehouse++;
      else if (['Refund Processed', 'Replacement Dispatched', 'Completed', 'Accepted'].includes(st)) completed++;
    }
    return { total: returns.length, pending, inWarehouse, completed };
  }, [returns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returns.filter((r) => {
      const st = getLatestStatus(r);
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        getRmaNumber(r).toLowerCase().includes(q) ||
        r.invoice_line?.invoice?.invoice_number?.toLowerCase().includes(q) ||
        r.device?.sku?.model?.toLowerCase().includes(q) ||
        r.device?.imeis?.some((i: any) => i.imei.toLowerCase().includes(q)) ||
        (r.condition || '').toLowerCase().includes(q)
      );
    });
  }, [returns, search, statusFilter]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <Layout
      title="Returns Management"
      breadcrumb={['Wholesale Portal', 'Returns Management']}
      headerSlot={
        <button onClick={() => setShowModal(true)} className="erp-btn-primary text-xs">
          <PlusCircle className="w-3.5 h-3.5" />
          New Return Request (RMA)
        </button>
      }
    >
      <div className="space-y-4">
        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Total Returns', value: kpis.total, icon: ArrowLeftRight, color: 'text-sky-400' },
            { label: 'Pending Approval', value: kpis.pending, icon: Clock, color: 'text-amber-400' },
            { label: 'In Transit / Inspection', value: kpis.inWarehouse, icon: Package, color: 'text-indigo-400' },
            { label: 'Completed / Refunded', value: kpis.completed, icon: CheckCircle2, color: 'text-emerald-400' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="erp-card p-3.5">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] text-[var(--text-muted)]">{k.label}</span>
                  <Icon className={`w-4 h-4 ${k.color}`} />
                </div>
                <div className="text-xl font-bold">{k.value}</div>
              </div>
            );
          })}
        </div>

        {/* Return History Table */}
        <div className="erp-card p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search RMA, Invoice, Model, IMEI, Reason..."
                className="erp-input w-full pl-8 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="erp-input text-xs"
            >
              <option value="ALL">All Statuses</option>
              {RETURN_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading return requests...</div>
          ) : paged.length === 0 ? (
            <EmptyState title="No return requests found" subtitle="Create a new return request (RMA) to get started." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-2 pr-3">RMA Number</th>
                      <th className="py-2 pr-3">Order / Invoice</th>
                      <th className="py-2 pr-3">Product & IMEI</th>
                      <th className="py-2 pr-3">Return Reason</th>
                      <th className="py-2 pr-3">Request Date</th>
                      <th className="py-2 pr-3">Current Status</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {paged.map((r) => {
                      const st = getLatestStatus(r);
                      return (
                        <tr key={r.return_id} className="hover:bg-white/5">
                          <td className="py-2.5 pr-3 font-mono font-semibold text-cyan-400">
                            {getRmaNumber(r)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-mono">{r.invoice_line?.invoice?.invoice_number}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {r.invoice_line?.invoice?.party?.name}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{r.device?.sku?.model}</div>
                            <div className="font-mono text-[11px] text-[var(--text-muted)]">
                              {r.device?.imeis?.[0]?.imei}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div>{(r.category || '').replace(/^RETURN:/, '') || r.condition}</div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[160px]">{r.fault}</div>
                          </td>
                          <td className="py-2.5 pr-3">{new Date(r.created_at).toLocaleDateString()}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                STATUS_BADGE[st] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
                              }`}
                            >
                              {st}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              onClick={() => {
                                setSelected(r);
                                setUpdateForm({ status: st, remarks: '', release_to_stock: false, refund_amount: '' });
                              }}
                              className="erp-btn-ghost py-1 px-2 text-xs text-indigo-400"
                            >
                              {canManage ? 'Inspect / Update' : 'View History'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </>
          )}
        </div>

        {/* New Return Request Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="erp-card w-full max-w-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
                  Create Wholesale Return Request (RMA)
                </h2>
                <button onClick={() => setShowModal(false)} className="text-[var(--text-muted)] hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">Select Wholesale Order / Invoice *</label>
                  <select
                    required
                    value={form.invoice_number}
                    onChange={(e) => setForm({ ...form, invoice_number: e.target.value, sku_id: '', imei: '' })}
                    className="erp-input w-full text-xs"
                  >
                    <option value="">-- Choose Invoice --</option>
                    {eligibleOrders.map((inv) => (
                      <option key={inv.invoice_id} value={inv.invoice_number}>
                        {inv.invoice_number} — {inv.party?.name} ({new Date(inv.created_at).toLocaleDateString()})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Select Product</label>
                    <select
                      value={form.sku_id}
                      onChange={(e) => setForm({ ...form, sku_id: e.target.value, imei: '' })}
                      className="erp-input w-full text-xs"
                    >
                      <option value="">All Products</option>
                      {productOptions.map((sku: any) => (
                        <option key={sku.sku_id} value={sku.sku_id}>
                          {sku.brand} {sku.model}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Select Individual Device (IMEI) *</label>
                    <select
                      required
                      value={form.imei}
                      onChange={(e) => setForm({ ...form, imei: e.target.value })}
                      className="erp-input w-full text-xs font-mono"
                    >
                      <option value="">-- Choose Device --</option>
                      {deviceOptions.map((l: any) => {
                        const imei = l.device?.imeis?.[0]?.imei || '';
                        return (
                          <option key={l.inv_line_id} value={imei}>
                            {l.device?.sku?.model} — {imei}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Return Quantity *</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={form.return_quantity}
                      onChange={(e) => setForm({ ...form, return_quantity: Number(e.target.value) })}
                      className="erp-input w-full text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Return Reason *</label>
                    <select
                      value={form.return_reason}
                      onChange={(e) => setForm({ ...form, return_reason: e.target.value })}
                      className="erp-input w-full text-xs"
                    >
                      {RETURN_REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">Description *</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Provide details about the return..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="erp-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">Supporting Image URL (optional)</label>
                  <input
                    placeholder="https://..."
                    value={form.attachment_url}
                    onChange={(e) => setForm({ ...form, attachment_url: e.target.value })}
                    className="erp-input w-full text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Returned device will be placed ON_HOLD until warehouse inspection is completed.
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setShowModal(false)} className="erp-btn-ghost text-xs">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="erp-btn-primary text-xs">
                    {submitting ? 'Submitting...' : 'Generate RMA Request'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Return Detail & Admin Update Modal */}
        {selected && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="erp-card w-full max-w-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-400" />
                  {getRmaNumber(selected)} — {selected.device?.sku?.model}
                </h2>
                <button onClick={() => setSelected(null)} className="text-[var(--text-muted)] hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs bg-white/5 p-3 rounded-lg">
                <div><span className="text-[var(--text-muted)]">IMEI:</span> <span className="font-mono">{selected.device?.imeis?.[0]?.imei}</span></div>
                <div><span className="text-[var(--text-muted)]">Invoice:</span> <span className="font-mono">{selected.invoice_line?.invoice?.invoice_number}</span></div>
                <div><span className="text-[var(--text-muted)]">Reason:</span> {(selected.category || '').replace(/^RETURN:/, '') || selected.condition}</div>
                <div><span className="text-[var(--text-muted)]">Status:</span> <span className="font-semibold text-cyan-400">{getLatestStatus(selected)}</span></div>
                {selected.refund_amount && (
                  <div className="col-span-2"><span className="text-[var(--text-muted)]">Refund / Credit Note:</span> <span className="font-semibold text-emerald-400">{formatINR(selected.refund_amount)}</span></div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold">Status Timeline</div>
                <div className="space-y-2 border-l-2 border-indigo-500/40 pl-3">
                  {getHistory(selected).map((h: any, i: number) => (
                    <div key={i} className="text-xs">
                      <div className="font-semibold">{h.status}</div>
                      <div className="text-[var(--text-secondary)]">{h.remarks}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {h.updated_by} • {new Date(h.timestamp).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {canManage && (
                <form onSubmit={handleUpdateStatus} className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  <div className="text-xs font-semibold text-indigo-400">Warehouse / Admin Inspection & Status Update</div>
                  <select
                    value={updateForm.status}
                    onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}
                    className="erp-input w-full text-xs"
                  >
                    {RETURN_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  {updateForm.status === 'Refund Processed' && (
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Refund Amount (optional override; defaults to invoice price)"
                      value={updateForm.refund_amount}
                      onChange={(e) => setUpdateForm({ ...updateForm, refund_amount: e.target.value })}
                      className="erp-input w-full text-xs"
                    />
                  )}
                  <textarea
                    required
                    rows={2}
                    placeholder="Add inspection remarks..."
                    value={updateForm.remarks}
                    onChange={(e) => setUpdateForm({ ...updateForm, remarks: e.target.value })}
                    className="erp-input w-full text-xs"
                  />
                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={updateForm.release_to_stock}
                      onChange={(e) => setUpdateForm({ ...updateForm, release_to_stock: e.target.checked })}
                    />
                    Approve & release inspected device back to AVAILABLE stock
                  </label>
                  <div className="flex justify-end gap-2">
                    <button type="submit" disabled={updating} className="erp-btn-primary text-xs">
                      {updating ? 'Updating...' : 'Save Status Update'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
