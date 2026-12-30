import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  PlusCircle,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { EmptyState, Pagination } from '../components/UI';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ISSUE_CATEGORIES = [
  'Display Issue',
  'Battery Issue',
  'Charging Issue',
  'Speaker Issue',
  'Camera Issue',
  'Software Issue',
  'Other',
];

const WARRANTY_STATUSES = [
  'Submitted',
  'Under Review',
  'Approved',
  'Rejected',
  'Repair in Progress',
  'Repaired',
  'Replacement Approved',
  'Completed',
];

const STATUS_BADGE: Record<string, string> = {
  Submitted: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  'Under Review': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  Approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Rejected: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  'Repair in Progress': 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  Repaired: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
  'Replacement Approved': 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  Completed: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
};

export function WholesaleWarrantyPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === 'MANAGEMENT' || user?.role === 'WAREHOUSE';

  const [activeTab, setActiveTab] = useState<'devices' | 'claims'>('devices');
  const [summary, setSummary] = useState({
    total_under_warranty: 0,
    active_warranties: 0,
    expired_warranties: 0,
    pending_claims: 0,
    approved_claims: 0,
    rejected_claims: 0,
  });
  const [devices, setDevices] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [deviceSearch, setDeviceSearch] = useState('');
  const [warrantyFilter, setWarrantyFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRED'>('ALL');
  const [claimSearch, setClaimSearch] = useState('');
  const [claimStatusFilter, setClaimStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  // Raise Claim Modal
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimForm, setClaimForm] = useState({
    selected_device_key: '',
    imei: '',
    invoice_number: '',
    issue_category: 'Display Issue',
    description: '',
    date_of_issue: new Date().toISOString().slice(0, 10),
    attachment_url: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // Claim Detail / Admin Update
  const [selectedClaim, setSelectedClaim] = useState<any | null>(null);
  const [updateForm, setUpdateForm] = useState({
    status: 'Under Review',
    remarks: '',
    release_to_stock: false,
  });
  const [updating, setUpdating] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sumRes, devRes, clmRes] = await Promise.all([
        api.get('/warranty/summary'),
        api.get('/warranty/devices'),
        api.get('/warranty/claims'),
      ]);
      setSummary(sumRes.data);
      setDevices(devRes.data);
      setClaims(clmRes.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openRaiseClaimForDevice = (dev?: any) => {
    if (dev) {
      setClaimForm({
        selected_device_key: `${dev.invoice_number}::${dev.imei}`,
        imei: dev.imei,
        invoice_number: dev.invoice_number,
        issue_category: 'Display Issue',
        description: '',
        date_of_issue: new Date().toISOString().slice(0, 10),
        attachment_url: '',
      });
    } else {
      setClaimForm({
        selected_device_key: '',
        imei: '',
        invoice_number: '',
        issue_category: 'Display Issue',
        description: '',
        date_of_issue: new Date().toISOString().slice(0, 10),
        attachment_url: '',
      });
    }
    setShowClaimModal(true);
  };

  const handleSelectDevice = (key: string) => {
    const dev = devices.find((d) => `${d.invoice_number}::${d.imei}` === key);
    if (dev) {
      setClaimForm((prev) => ({
        ...prev,
        selected_device_key: key,
        imei: dev.imei,
        invoice_number: dev.invoice_number,
      }));
    } else {
      setClaimForm((prev) => ({ ...prev, selected_device_key: '', imei: '', invoice_number: '' }));
    }
  };

  const handleRaiseClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/warranty/claims', {
        invoice_number: claimForm.invoice_number,
        imei: claimForm.imei,
        issue_category: claimForm.issue_category,
        description: claimForm.description,
        date_of_issue: claimForm.date_of_issue,
        attachment_url: claimForm.attachment_url || undefined,
      });
      showToast(`Warranty Claim ${data.claim_number} submitted successfully`, 'success');
      setShowClaimModal(false);
      setActiveTab('claims');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClaim) return;
    setUpdating(true);
    try {
      await api.patch(`/warranty/claims/${selectedClaim.return_id}/status`, updateForm);
      showToast('Warranty claim status updated', 'success');
      setSelectedClaim(null);
      setUpdateForm({ status: 'Under Review', remarks: '', release_to_stock: false });
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const filteredDevices = useMemo(() => {
    const q = deviceSearch.trim().toLowerCase();
    return devices.filter((d) => {
      if (warrantyFilter !== 'ALL' && d.warranty_status !== warrantyFilter) return false;
      if (!q) return true;
      return (
        d.imei?.toLowerCase().includes(q) ||
        d.imeis?.some((i: string) => i.toLowerCase().includes(q)) ||
        d.device_id?.toLowerCase().includes(q) ||
        d.product_model?.toLowerCase().includes(q) ||
        d.invoice_number?.toLowerCase().includes(q) ||
        d.party_name?.toLowerCase().includes(q)
      );
    });
  }, [devices, deviceSearch, warrantyFilter]);

  const filteredClaims = useMemo(() => {
    const q = claimSearch.trim().toLowerCase();
    return claims.filter((c) => {
      if (claimStatusFilter !== 'ALL' && c.current_status !== claimStatusFilter) return false;
      if (!q) return true;
      return (
        c.claim_number?.toLowerCase().includes(q) ||
        c.issue_category?.toLowerCase().includes(q) ||
        c.invoice_line?.invoice?.invoice_number?.toLowerCase().includes(q) ||
        c.device?.sku?.model?.toLowerCase().includes(q) ||
        c.device?.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [claims, claimSearch, claimStatusFilter]);

  const pageSize = 10;
  const activeList = activeTab === 'devices' ? filteredDevices : filteredClaims;
  const totalPages = Math.max(1, Math.ceil(activeList.length / pageSize));
  const pagedDevices = filteredDevices.slice((page - 1) * pageSize, page * pageSize);
  const pagedClaims = filteredClaims.slice((page - 1) * pageSize, page * pageSize);

  return (
    <Layout
      title="Warranty Management"
      breadcrumb={['Wholesale Portal', 'Warranty Management']}
      headerSlot={
        <button onClick={() => openRaiseClaimForDevice()} className="erp-btn-primary text-xs">
          <PlusCircle className="w-3.5 h-3.5" />
          Raise Warranty Claim
        </button>
      }
    >
      <div className="space-y-4">
        {/* KPI Dashboard Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Under Warranty', value: summary.total_under_warranty, icon: ShieldCheck, color: 'text-sky-400' },
            { label: 'Active Warranties', value: summary.active_warranties, icon: CheckCircle2, color: 'text-emerald-400' },
            { label: 'Expired Warranties', value: summary.expired_warranties, icon: AlertTriangle, color: 'text-amber-400' },
            { label: 'Pending Claims', value: summary.pending_claims, icon: Clock, color: 'text-cyan-400' },
            { label: 'Approved Claims', value: summary.approved_claims, icon: ShieldCheck, color: 'text-indigo-400' },
            { label: 'Rejected Claims', value: summary.rejected_claims, icon: XCircle, color: 'text-rose-400' },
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

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
          <button
            onClick={() => { setActiveTab('devices'); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'devices'
                ? 'bg-indigo-600 text-white'
                : 'text-[var(--text-secondary)] hover:bg-white/5'
              }`}
          >
            Device Warranty Search ({filteredDevices.length})
          </button>
          <button
            onClick={() => { setActiveTab('claims'); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'claims'
                ? 'bg-indigo-600 text-white'
                : 'text-[var(--text-secondary)] hover:bg-white/5'
              }`}
          >
            Warranty Claim Tracking ({filteredClaims.length})
          </button>
        </div>

        {/* Device Warranty Search Tab */}
        {activeTab === 'devices' && (
          <div className="erp-card p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={deviceSearch}
                  onChange={(e) => { setDeviceSearch(e.target.value); setPage(1); }}
                  placeholder="Search IMEI, Device ID, Model, or Invoice Number..."
                  className="erp-input w-full pl-8 text-xs"
                />
              </div>
              <select
                value={warrantyFilter}
                onChange={(e) => { setWarrantyFilter(e.target.value as any); setPage(1); }}
                className="erp-input text-xs"
              >
                <option value="ALL">All Warranty Statuses</option>
                <option value="ACTIVE">Active Warranties</option>
                <option value="EXPIRED">Expired Warranties</option>
              </select>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading warranty devices...</div>
            ) : pagedDevices.length === 0 ? (
              <EmptyState title="No devices found" subtitle="No wholesale devices match your search criteria." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                      <tr>
                        <th className="py-2 pr-3">Product Model</th>
                        <th className="py-2 pr-3">IMEI / Device ID</th>
                        <th className="py-2 pr-3">Invoice / Purchase Date</th>
                        <th className="py-2 pr-3">Warranty Period</th>
                        <th className="py-2 pr-3">Duration</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {pagedDevices.map((d) => (
                        <tr key={d.inv_line_id} className="hover:bg-white/5">
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{d.product_model}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{d.party_name}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-mono font-semibold">{d.imei}</div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">{d.device_id.slice(0, 8)}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-mono">{d.invoice_number}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {new Date(d.purchase_date).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-[11px]">
                            <div>Start: {new Date(d.warranty_start).toLocaleDateString()}</div>
                            <div>End: {new Date(d.warranty_end).toLocaleDateString()}</div>
                          </td>
                          <td className="py-2.5 pr-3">{d.warranty_duration}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${d.warranty_status === 'ACTIVE'
                                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                  : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                }`}
                            >
                              {d.warranty_status}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              onClick={() => openRaiseClaimForDevice(d)}
                              className="erp-btn-ghost py-1 px-2 text-xs text-cyan-400"
                            >
                              Raise Claim
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} totalPages={totalPages} onChange={setPage} />
              </>
            )}
          </div>
        )}

        {/* Warranty Claims Tracking Tab */}
        {activeTab === 'claims' && (
          <div className="erp-card p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={claimSearch}
                  onChange={(e) => { setClaimSearch(e.target.value); setPage(1); }}
                  placeholder="Search Claim ID, IMEI, Invoice, Issue..."
                  className="erp-input w-full pl-8 text-xs"
                />
              </div>
              <select
                value={claimStatusFilter}
                onChange={(e) => { setClaimStatusFilter(e.target.value); setPage(1); }}
                className="erp-input text-xs"
              >
                <option value="ALL">All Claim Statuses</option>
                {WARRANTY_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading warranty claims...</div>
            ) : pagedClaims.length === 0 ? (
              <EmptyState title="No warranty claims" subtitle="No claims have been raised yet." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                      <tr>
                        <th className="py-2 pr-3">Claim ID</th>
                        <th className="py-2 pr-3">Invoice / Dealer</th>
                        <th className="py-2 pr-3">Device & IMEI</th>
                        <th className="py-2 pr-3">Issue Category</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Latest Remarks</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {pagedClaims.map((c) => (
                        <tr key={c.return_id} className="hover:bg-white/5">
                          <td className="py-2.5 pr-3 font-mono font-semibold text-cyan-400">
                            {c.claim_number}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-mono">{c.invoice_line?.invoice?.invoice_number}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {c.invoice_line?.invoice?.party?.name}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{c.device?.sku?.model}</div>
                            <div className="font-mono text-[11px] text-[var(--text-muted)]">
                              {c.device?.imeis?.[0]?.imei}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div>{c.issue_category}</div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[180px]">{c.fault}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${STATUS_BADGE[c.current_status] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
                                }`}
                            >
                              {c.current_status}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-[var(--text-secondary)] max-w-[200px] truncate">
                            {c.inspection_notes || 'Pending review'}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              onClick={() => {
                                setSelectedClaim(c);
                                setUpdateForm({ status: c.current_status, remarks: '', release_to_stock: false });
                              }}
                              className="erp-btn-ghost py-1 px-2 text-xs text-indigo-400"
                            >
                              {canManage ? 'Track / Update' : 'View History'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} totalPages={totalPages} onChange={setPage} />
              </>
            )}
          </div>
        )}

        {/* Raise Warranty Claim Modal */}
        {showClaimModal && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="erp-card w-full max-w-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-cyan-400" />
                  Raise Warranty Claim
                </h2>
                <button onClick={() => setShowClaimModal(false)} className="text-[var(--text-muted)] hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleRaiseClaim} className="space-y-3">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">Select Purchased Device *</label>
                  <select
                    required
                    value={claimForm.selected_device_key}
                    onChange={(e) => handleSelectDevice(e.target.value)}
                    className="erp-input w-full text-xs"
                  >
                    <option value="">-- Choose Wholesale Purchased Device --</option>
                    {devices.map((d) => (
                      <option key={d.inv_line_id} value={`${d.invoice_number}::${d.imei}`}>
                        {d.product_model} — {d.imei} ({d.invoice_number}) [{d.warranty_status}]
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">IMEI Number *</label>
                    <input
                      required
                      readOnly
                      value={claimForm.imei}
                      className="erp-input w-full text-xs font-mono opacity-80"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Invoice Number *</label>
                    <input
                      required
                      readOnly
                      value={claimForm.invoice_number}
                      className="erp-input w-full text-xs font-mono opacity-80"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Issue Category *</label>
                    <select
                      value={claimForm.issue_category}
                      onChange={(e) => setClaimForm({ ...claimForm, issue_category: e.target.value })}
                      className="erp-input w-full text-xs"
                    >
                      {ISSUE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Date of Issue *</label>
                    <input
                      required
                      type="date"
                      value={claimForm.date_of_issue}
                      onChange={(e) => setClaimForm({ ...claimForm, date_of_issue: e.target.value })}
                      className="erp-input w-full text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">Problem Description *</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Describe the defect or issue in detail..."
                    value={claimForm.description}
                    onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
                    className="erp-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">Supporting Image URL (optional)</label>
                  <input
                    placeholder="https://..."
                    value={claimForm.attachment_url}
                    onChange={(e) => setClaimForm({ ...claimForm, attachment_url: e.target.value })}
                    className="erp-input w-full text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowClaimModal(false)} className="erp-btn-ghost text-xs">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="erp-btn-primary text-xs">
                    {submitting ? 'Submitting...' : 'Submit Warranty Claim'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Claim History & Admin Update Modal */}
        {selectedClaim && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="erp-card w-full max-w-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-400" />
                  {selectedClaim.claim_number} — {selectedClaim.device?.sku?.model}
                </h2>
                <button onClick={() => setSelectedClaim(null)} className="text-[var(--text-muted)] hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs bg-white/5 p-3 rounded-lg">
                <div><span className="text-[var(--text-muted)]">IMEI:</span> <span className="font-mono">{selectedClaim.device?.imeis?.[0]?.imei}</span></div>
                <div><span className="text-[var(--text-muted)]">Invoice:</span> <span className="font-mono">{selectedClaim.invoice_line?.invoice?.invoice_number}</span></div>
                <div><span className="text-[var(--text-muted)]">Category:</span> {selectedClaim.issue_category}</div>
                <div><span className="text-[var(--text-muted)]">Status:</span> <span className="font-semibold text-cyan-400">{selectedClaim.current_status}</span></div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold">Status History</div>
                <div className="space-y-2 border-l-2 border-indigo-500/40 pl-3">
                  {(selectedClaim.history || []).map((h: any, i: number) => (
                    <div key={i} className="text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">{h.status}</div>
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
                  <div className="text-xs font-semibold text-indigo-400">Warehouse / Admin Status Update</div>
                  <select
                    value={updateForm.status}
                    onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}
                    className="erp-input w-full text-xs"
                  >
                    {WARRANTY_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <textarea
                    required
                    rows={2}
                    placeholder="Add administrative or inspection remarks..."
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
                    Release device back to AVAILABLE stock after repair/inspection
                  </label>
                  <div className="flex justify-end gap-2">
                    <button type="submit" disabled={updating} className="erp-btn-primary text-xs">
                      {updating ? 'Updating...' : 'Update Claim Status'}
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
