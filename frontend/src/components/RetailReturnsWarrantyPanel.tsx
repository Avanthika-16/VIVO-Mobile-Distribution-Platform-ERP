import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Eye,
  Check,
  X,
  History,
  FileCheck2,
} from 'lucide-react';
import { api, formatINR, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';

const STATUS_BADGE: Record<string, string> = {
  Pending: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'Under Inspection': 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  Approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Rejected: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  Completed: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
};

export function RetailReturnsWarrantyPanel({ onDataChange }: { onDataChange?: () => void }) {
  const { showToast } = useToast();
  const [summary, setSummary] = useState({
    total_claims: 0,
    pending_claims: 0,
    approved_claims: 0,
    rejected_claims: 0,
    devices_under_warranty: 0,
    completed_returns: 0,
  });
  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Registration Form State
  const [form, setForm] = useState({
    invoice_number: '',
    customer_name: '',
    customer_phone: '',
    purchase_date: '',
    device_model: '',
    imei: '',
    claim_type: 'Warranty' as 'Warranty' | 'Return',
    fault: '',
    condition: 'Intact',
    description: '',
  });
  const [invoiceDevices, setInvoiceDevices] = useState<any[]>([]);
  const [warrantyInfo, setWarrantyInfo] = useState<{
    eligible: boolean;
    start?: string;
    end?: string;
    hasActiveClaim?: boolean;
  } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // IMEI Warranty Quick Lookup
  const [warrantyLookupImei, setWarrantyLookupImei] = useState('');
  const [warrantyLookupResult, setWarrantyLookupResult] = useState<any | null>(null);

  // Table Search & Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Detail / Status Update Modal
  const [selectedClaim, setSelectedClaim] = useState<any | null>(null);
  const [updateForm, setUpdateForm] = useState({
    status: 'Under Inspection',
    outcome: 'PENDING',
    remarks: '',
    release_to_stock: false,
    refund_amount: '',
  });
  const [updating, setUpdating] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sumRes, listRes] = await Promise.all([
        api.get('/retail/returns/summary'),
        api.get('/retail/returns'),
      ]);
      setSummary(sumRes.data);
      setClaims(listRes.data);
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const lookupByInvoice = async (invNo?: string) => {
    const q = (invNo ?? form.invoice_number).trim();
    if (!q) return;
    setLookingUp(true);
    try {
      const { data } = await api.get(`/retail/returns/lookup?invoice_number=${encodeURIComponent(q)}`);
      setInvoiceDevices(data.devices || []);
      const firstDev = data.devices?.[0];
      setForm((prev) => ({
        ...prev,
        invoice_number: data.invoice_number,
        customer_name: data.customer_name || '',
        customer_phone: data.customer_phone || '',
        purchase_date: data.purchase_date ? new Date(data.purchase_date).toISOString().slice(0, 10) : '',
        imei: firstDev?.imei || prev.imei,
        device_model: firstDev?.model || '',
      }));
      if (firstDev) {
        setWarrantyInfo({
          eligible: firstDev.warranty_eligible,
          start: firstDev.warranty_start,
          end: firstDev.warranty_end,
          hasActiveClaim: firstDev.has_active_claim,
        });
      }
      showToast(`Loaded invoice ${data.invoice_number}`, 'success');
    } catch (e) {
      setInvoiceDevices([]);
      setWarrantyInfo(null);
      showToast(getApiError(e), 'error');
    } finally {
      setLookingUp(false);
    }
  };

  const lookupByImei = async (imeiVal?: string) => {
    const q = (imeiVal ?? form.imei).trim();
    if (!q) return;
    setLookingUp(true);
    try {
      const { data } = await api.get(`/retail/returns/lookup?imei=${encodeURIComponent(q)}`);
      setForm((prev) => ({
        ...prev,
        invoice_number: data.invoice_number,
        customer_name: data.customer_name || '',
        customer_phone: data.customer_phone || '',
        purchase_date: data.purchase_date ? new Date(data.purchase_date).toISOString().slice(0, 10) : '',
        imei: data.device.imei,
        device_model: data.device.model,
      }));
      setInvoiceDevices([data.device]);
      setWarrantyInfo({
        eligible: data.device.warranty_eligible,
        start: data.device.warranty_start,
        end: data.device.warranty_end,
        hasActiveClaim: data.device.has_active_claim,
      });
      showToast(`Verified retail device ${data.device.model}`, 'success');
    } catch (e) {
      setWarrantyInfo(null);
      showToast(getApiError(e), 'error');
    } finally {
      setLookingUp(false);
    }
  };

  const handleWarrantyQuickCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warrantyLookupImei.trim()) return;
    try {
      const { data } = await api.get(`/retail/returns/lookup?imei=${encodeURIComponent(warrantyLookupImei.trim())}`);
      setWarrantyLookupResult(data);
    } catch (e) {
      setWarrantyLookupResult(null);
      showToast(getApiError(e), 'error');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/retail/returns', {
        invoice_number: form.invoice_number,
        imei: form.imei,
        claim_type: form.claim_type,
        fault: form.fault,
        condition: form.condition,
        description: form.description || undefined,
      });
      showToast(`Claim ${data.claim_number} registered (Device placed ON_HOLD)`, 'success');
      setForm({
        invoice_number: '',
        customer_name: '',
        customer_phone: '',
        purchase_date: '',
        device_model: '',
        imei: '',
        claim_type: 'Warranty',
        fault: '',
        condition: 'Intact',
        description: '',
      });
      setInvoiceDevices([]);
      setWarrantyInfo(null);
      await loadAll();
      onDataChange?.();
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAction = async (claim: any, nextStatus: 'Approved' | 'Rejected') => {
    try {
      await api.patch(`/retail/returns/${claim.return_id}/status`, {
        status: nextStatus,
        outcome: nextStatus === 'Rejected' ? 'REJECTED' : claim.outcome,
        remarks: nextStatus === 'Approved' ? 'Approved for return/warranty processing' : 'Claim rejected after review',
      });
      showToast(`Claim ${claim.claim_number} marked ${nextStatus}`, 'success');
      await loadAll();
      onDataChange?.();
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleUpdateModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClaim) return;
    setUpdating(true);
    try {
      const payload: any = {
        status: updateForm.status,
        outcome: updateForm.outcome,
        remarks: updateForm.remarks,
        release_to_stock: updateForm.release_to_stock,
      };
      if (updateForm.refund_amount) payload.refund_amount = Number(updateForm.refund_amount);
      await api.patch(`/retail/returns/${selectedClaim.return_id}/status`, payload);
      showToast('Claim status & inspection updated', 'success');
      setSelectedClaim(null);
      await loadAll();
      onDataChange?.();
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const filteredClaims = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter !== 'ALL' && c.current_status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && c.claim_type !== typeFilter) return false;
      if (fromDate && new Date(c.created_at) < new Date(fromDate)) return false;
      if (toDate && new Date(c.created_at) > new Date(`${toDate}T23:59:59`)) return false;
      if (!q) return true;
      return (
        c.claim_number?.toLowerCase().includes(q) ||
        c.invoice_line?.invoice?.invoice_number?.toLowerCase().includes(q) ||
        c.invoice_line?.invoice?.party?.name?.toLowerCase().includes(q) ||
        c.device?.sku?.model?.toLowerCase().includes(q) ||
        c.device?.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [claims, search, statusFilter, typeFilter, fromDate, toDate]);

  return (
    <div className="space-y-5">
      {/* 1. Dashboard Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Claims', value: summary.total_claims, icon: RotateCcw, color: 'text-sky-400' },
          { label: 'Pending Claims', value: summary.pending_claims, icon: Clock, color: 'text-amber-400' },
          { label: 'Approved Claims', value: summary.approved_claims, icon: CheckCircle2, color: 'text-emerald-400' },
          { label: 'Rejected Claims', value: summary.rejected_claims, icon: XCircle, color: 'text-rose-400' },
          { label: 'Devices Under Warranty', value: summary.devices_under_warranty, icon: ShieldCheck, color: 'text-cyan-400' },
          { label: 'Completed Returns', value: summary.completed_returns, icon: FileCheck2, color: 'text-indigo-400' },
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

      {/* 2. Register Return / Warranty Claim + IMEI Warranty Lookup */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <form onSubmit={handleRegister} className="xl:col-span-2 erp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-cyan-400" />
              Register Return / Warranty Claim
            </h3>
            {warrantyInfo && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                  warrantyInfo.hasActiveClaim
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : warrantyInfo.eligible
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                }`}
              >
                {warrantyInfo.hasActiveClaim
                  ? 'Active Claim Exists'
                  : warrantyInfo.eligible
                  ? `Warranty Active (until ${new Date(warrantyInfo.end!).toLocaleDateString()})`
                  : `Warranty Expired (${new Date(warrantyInfo.end!).toLocaleDateString()})`}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Original Invoice Number *</label>
              <div className="flex gap-1.5">
                <input
                  required
                  placeholder="RET-..."
                  value={form.invoice_number}
                  onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
                  className="erp-input w-full text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={() => lookupByInvoice()}
                  className="erp-btn-ghost px-2.5 text-xs shrink-0"
                >
                  Lookup
                </button>
              </div>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Customer Name</label>
              <input
                placeholder="Auto-filled from invoice"
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                className="erp-input w-full text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Customer Phone Number</label>
              <input
                placeholder="Auto-filled from invoice"
                value={form.customer_phone}
                onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                className="erp-input w-full text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Device IMEI *</label>
              <div className="flex gap-1.5">
                {invoiceDevices.length > 1 ? (
                  <select
                    required
                    value={form.imei}
                    onChange={(e) => {
                      const d = invoiceDevices.find((x) => x.imei === e.target.value);
                      setForm({ ...form, imei: e.target.value, device_model: d?.model || '' });
                      if (d) {
                        setWarrantyInfo({
                          eligible: d.warranty_eligible,
                          start: d.warranty_start,
                          end: d.warranty_end,
                          hasActiveClaim: d.has_active_claim,
                        });
                      }
                    }}
                    className="erp-input w-full text-xs font-mono"
                  >
                    {invoiceDevices.map((d) => (
                      <option key={d.device_id} value={d.imei}>
                        {d.imei} — {d.model}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    placeholder="15-digit IMEI"
                    value={form.imei}
                    onChange={(e) => setForm({ ...form, imei: e.target.value })}
                    className="erp-input w-full text-xs font-mono"
                  />
                )}
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={() => lookupByImei()}
                  className="erp-btn-ghost px-2.5 text-xs shrink-0"
                >
                  Verify
                </button>
              </div>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Device Model</label>
              <input
                readOnly
                placeholder="Auto-filled"
                value={form.device_model}
                className="erp-input w-full text-xs opacity-80"
              />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Purchase Date</label>
              <input
                readOnly
                type="date"
                value={form.purchase_date}
                className="erp-input w-full text-xs opacity-80"
              />
            </div>

            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Claim Type *</label>
              <select
                value={form.claim_type}
                onChange={(e) => setForm({ ...form, claim_type: e.target.value as any })}
                className="erp-input w-full text-xs"
              >
                <option value="Warranty">Warranty</option>
                <option value="Return">Return</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Fault / Reason *</label>
              <input
                required
                placeholder="e.g. Display flicker, Battery drain, Wrong variant"
                value={form.fault}
                onChange={(e) => setForm({ ...form, fault: e.target.value })}
                className="erp-input w-full text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Device Condition *</label>
              <input
                required
                placeholder="e.g. Intact, Minor scratch"
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value })}
                className="erp-input w-full text-xs"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Additional Description</label>
              <input
                placeholder="Optional inspection notes or customer remarks..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="erp-input w-full text-xs"
              />
            </div>
            <button type="submit" disabled={submitting} className="erp-btn-primary text-xs shrink-0 px-5">
              {submitting ? 'Submitting...' : 'Submit Claim (Places Device ON_HOLD)'}
            </button>
          </div>
        </form>

        {/* IMEI Warranty Lookup Card */}
        <div className="erp-card p-5 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-purple-400" />
            IMEI Warranty Eligibility Check
          </h3>
          <form onSubmit={handleWarrantyQuickCheck} className="flex gap-2">
            <input
              value={warrantyLookupImei}
              onChange={(e) => setWarrantyLookupImei(e.target.value)}
              placeholder="Enter IMEI to check warranty..."
              className="erp-input w-full text-xs font-mono"
            />
            <button type="submit" className="erp-btn-primary text-xs px-3 shrink-0">
              Check
            </button>
          </form>
          {warrantyLookupResult ? (
            <div className="space-y-2 text-xs bg-[var(--bg-surface-2)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{warrantyLookupResult.device.model}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    warrantyLookupResult.device.warranty_eligible
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  }`}
                >
                  {warrantyLookupResult.device.warranty_eligible ? 'ELIGIBLE' : 'EXPIRED'}
                </span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Invoice: <span className="font-mono text-[var(--text-primary)]">{warrantyLookupResult.invoice_number}</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Warranty: {new Date(warrantyLookupResult.device.warranty_start).toLocaleDateString()} →{' '}
                {new Date(warrantyLookupResult.device.warranty_end).toLocaleDateString()}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Past Claims: <span className="font-semibold text-cyan-400">{warrantyLookupResult.claim_history?.length || 0}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[var(--text-muted)] py-6 text-center">
              Verify any retail-sold IMEI to view warranty start/expiry dates and past claim history.
            </div>
          )}
        </div>
      </div>

      {/* 3. Claim Management Table */}
      <div className="erp-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h3 className="font-bold text-sm">Retail Return & Warranty Claims ({filteredClaims.length})</h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Claim ID, Invoice, Customer, IMEI..."
                className="erp-input pl-8 text-xs w-64"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="erp-input text-xs">
              <option value="ALL">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Under Inspection">Under Inspection</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Completed">Completed</option>
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="erp-input text-xs">
              <option value="ALL">All Types</option>
              <option value="Warranty">Warranty</option>
              <option value="Return">Return</option>
            </select>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="erp-input text-xs" title="From Date" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="erp-input text-xs" title="To Date" />
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading claims...</div>
        ) : filteredClaims.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">No claims match your current filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                <tr>
                  <th className="py-2 pr-3">Claim ID</th>
                  <th className="py-2 pr-3">Invoice No.</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Device Model</th>
                  <th className="py-2 pr-3">IMEI</th>
                  <th className="py-2 pr-3">Claim Type</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredClaims.map((c) => (
                  <tr key={c.return_id} className="hover:bg-white/5">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-cyan-400">{c.claim_number}</td>
                    <td className="py-2.5 pr-3 font-mono">{c.invoice_line?.invoice?.invoice_number}</td>
                    <td className="py-2.5 pr-3">
                      <div>{c.invoice_line?.invoice?.party?.name}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">{c.invoice_line?.invoice?.party?.phone}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{c.device?.sku?.model}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">{c.device?.imeis?.[0]?.imei}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          c.claim_type === 'Warranty'
                            ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                            : 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                        }`}
                      >
                        {c.claim_type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--text-muted)]">{new Date(c.created_at).toLocaleDateString()}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          STATUS_BADGE[c.current_status] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
                        }`}
                      >
                        {c.current_status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {c.current_status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleQuickAction(c, 'Approved')}
                              className="p-1 rounded bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                              title="Approve"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAction(c, 'Rejected')}
                              className="p-1 rounded bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                              title="Reject"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClaim(c);
                            setUpdateForm({
                              status: c.current_status,
                              outcome: c.outcome,
                              remarks: c.inspection_notes || '',
                              release_to_stock: false,
                              refund_amount: c.refund_amount ? String(c.refund_amount) : '',
                            });
                          }}
                          className="erp-btn-ghost py-1 px-2 text-xs text-cyan-400 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> View / Update
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Details & Update Status Modal */}
      {selectedClaim && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="erp-card w-full max-w-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-400" />
                {selectedClaim.claim_number} — {selectedClaim.device?.sku?.model}
              </h3>
              <button type="button" onClick={() => setSelectedClaim(null)} className="text-[var(--text-muted)] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs bg-[var(--bg-surface-2)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
              <div><span className="text-[var(--text-muted)]">Invoice:</span> <span className="font-mono">{selectedClaim.invoice_line?.invoice?.invoice_number}</span></div>
              <div><span className="text-[var(--text-muted)]">Customer:</span> {selectedClaim.invoice_line?.invoice?.party?.name}</div>
              <div><span className="text-[var(--text-muted)]">IMEI:</span> <span className="font-mono">{selectedClaim.device?.imeis?.[0]?.imei}</span></div>
              <div><span className="text-[var(--text-muted)]">Device State:</span> <span className="font-semibold text-amber-400">{selectedClaim.device?.state}</span></div>
              <div><span className="text-[var(--text-muted)]">Fault:</span> {selectedClaim.fault}</div>
              <div><span className="text-[var(--text-muted)]">Condition:</span> {selectedClaim.condition}</div>
              {selectedClaim.refund_amount && (
                <div className="col-span-2 text-emerald-400 font-semibold">
                  Refund / Credit Note Issued: {formatINR(selectedClaim.refund_amount)}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Claim Status History</div>
              <div className="space-y-2 border-l-2 border-indigo-500/40 pl-3">
                {(selectedClaim.history || []).map((h: any, idx: number) => (
                  <div key={idx} className="text-xs">
                    <div className="font-semibold">{h.status}</div>
                    <div className="text-[var(--text-secondary)]">{h.remarks}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {h.updated_by} • {new Date(h.timestamp).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleUpdateModalSubmit} className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
              <div className="text-xs font-semibold text-cyan-400">Update Status & Inspection</div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={updateForm.status}
                  onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}
                  className="erp-input text-xs"
                >
                  <option value="Pending">Pending</option>
                  <option value="Under Inspection">Under Inspection</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Completed">Completed</option>
                </select>
                <select
                  value={updateForm.outcome}
                  onChange={(e) => setUpdateForm({ ...updateForm, outcome: e.target.value })}
                  className="erp-input text-xs"
                >
                  <option value="PENDING">Outcome: Pending</option>
                  <option value="WARRANTY_REPAIR">Warranty Repair</option>
                  <option value="EXCHANGE">Replacement / Exchange</option>
                  <option value="REFUND">Refund</option>
                  <option value="CREDIT_NOTE">Credit Note</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
              {(updateForm.outcome === 'REFUND' || updateForm.outcome === 'CREDIT_NOTE') && (
                <input
                  type="number"
                  step="0.01"
                  placeholder="Refund Amount (optional; defaults to invoice price)"
                  value={updateForm.refund_amount}
                  onChange={(e) => setUpdateForm({ ...updateForm, refund_amount: e.target.value })}
                  className="erp-input w-full text-xs"
                />
              )}
              <textarea
                required
                rows={2}
                placeholder="Inspection remarks..."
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
                Release inspected device back to AVAILABLE retail stock
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSelectedClaim(null)} className="erp-btn-ghost text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={updating} className="erp-btn-primary text-xs">
                  {updating ? 'Saving...' : 'Save Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
