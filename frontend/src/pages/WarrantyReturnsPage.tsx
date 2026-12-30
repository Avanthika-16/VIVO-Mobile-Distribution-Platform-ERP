import React, { useEffect, useMemo, useState } from 'react';
import { ShieldAlert, PlusCircle, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { Layout } from '../components/Layout';
import { EmptyState, Pagination } from '../components/UI';
import { api, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const OUTCOME_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  REFUND: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  CREDIT_NOTE: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  EXCHANGE: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  WARRANTY_REPAIR: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

export function WarrantyReturnsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [form, setForm] = useState({
    invoice_number: '',
    imei: '',
    fault: '',
    condition: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const [selectedClaim, setSelectedClaim] = useState<any | null>(null);
  const [inspectForm, setInspectForm] = useState({
    outcome: 'WARRANTY_REPAIR',
    inspection_notes: '',
    release_to_stock: false,
    refund_amount: '',
  });
  const [inspecting, setInspecting] = useState(false);

  const canInspect =
    user?.role === 'MANAGEMENT' || user?.role === 'WAREHOUSE' || user?.role === 'WHOLESALE';

  const loadClaims = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/returns');
      setClaims(data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/returns', form);
      showToast('Return / warranty claim registered and device placed ON_HOLD', 'success');
      setForm({ invoice_number: '', imei: '', fault: '', condition: '' });
      await loadClaims();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClaim) return;
    setInspecting(true);
    try {
      const payload: any = {
        outcome: inspectForm.outcome,
        inspection_notes: inspectForm.inspection_notes,
        release_to_stock: inspectForm.release_to_stock,
      };
      if (inspectForm.refund_amount) {
        payload.refund_amount = Number(inspectForm.refund_amount);
      }
      await api.post(`/returns/${selectedClaim.return_id}/inspect`, payload);
      showToast('Claim inspection saved', 'success');
      setSelectedClaim(null);
      setInspectForm({
        outcome: 'WARRANTY_REPAIR',
        inspection_notes: '',
        release_to_stock: false,
        refund_amount: '',
      });
      await loadClaims();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setInspecting(false);
    }
  };

  const filtered = useMemo(() => {
    return claims.filter((c) => {
      if (outcomeFilter !== 'ALL' && c.outcome !== outcomeFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.fault?.toLowerCase().includes(q) ||
        c.invoice_line?.invoice?.invoice_number?.toLowerCase().includes(q) ||
        c.invoice_line?.invoice?.party?.name?.toLowerCase().includes(q) ||
        c.device?.sku?.model?.toLowerCase().includes(q) ||
        c.device?.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [claims, outcomeFilter, search]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <Layout title="Warranty & Returns" breadcrumb={['Operations', 'Warranty & Returns']}>
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Register Claim Form */}
          <form onSubmit={handleCreate} className="erp-card p-5 space-y-3">
            <h2 className="font-bold flex items-center gap-2 text-sm">
              <PlusCircle className="w-4 h-4 text-cyan-400" />
              Log Return / Warranty Claim
            </h2>
            <input
              required
              placeholder="Original Invoice Number (e.g. RET-...)"
              value={form.invoice_number}
              onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
              className="erp-input w-full text-xs"
            />
            <input
              required
              placeholder="Device IMEI"
              value={form.imei}
              onChange={(e) => setForm({ ...form, imei: e.target.value })}
              className="erp-input w-full text-xs font-mono"
            />
            <input
              required
              placeholder="Fault / Return Reason"
              value={form.fault}
              onChange={(e) => setForm({ ...form, fault: e.target.value })}
              className="erp-input w-full text-xs"
            />
            <input
              required
              placeholder="Physical Condition (e.g. Intact, Screen scratched)"
              value={form.condition}
              onChange={(e) => setForm({ ...form, condition: e.target.value })}
              className="erp-input w-full text-xs"
            />
            <button type="submit" disabled={submitting} className="erp-btn-primary w-full text-xs">
              {submitting ? 'Submitting...' : 'Create Return Claim'}
            </button>
          </form>

          {/* Inspection Panel */}
          <div className="erp-card p-5 lg:col-span-2">
            {selectedClaim ? (
              <form onSubmit={handleInspect} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold flex items-center gap-2 text-sm">
                    <ClipboardCheck className="w-4 h-4 text-indigo-400" />
                    Inspect Claim — {selectedClaim.device?.sku?.model} (
                    {selectedClaim.device?.imeis?.[0]?.imei})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSelectedClaim(null)}
                    className="erp-btn-ghost py-1 px-2 text-xs"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Outcome</label>
                    <select
                      value={inspectForm.outcome}
                      onChange={(e) => setInspectForm({ ...inspectForm, outcome: e.target.value })}
                      className="erp-input w-full text-xs"
                    >
                      <option value="WARRANTY_REPAIR">WARRANTY_REPAIR</option>
                      <option value="EXCHANGE">EXCHANGE</option>
                      <option value="REFUND">REFUND</option>
                      <option value="CREDIT_NOTE">CREDIT_NOTE</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </div>
                  {(inspectForm.outcome === 'REFUND' || inspectForm.outcome === 'CREDIT_NOTE') && (
                    <div>
                      <label className="text-[11px] text-[var(--text-muted)] block mb-1">
                        Refund / Credit Amount (optional override)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Defaults to invoice line net price"
                        value={inspectForm.refund_amount}
                        onChange={(e) => setInspectForm({ ...inspectForm, refund_amount: e.target.value })}
                        className="erp-input w-full text-xs"
                      />
                    </div>
                  )}
                </div>
                <input
                  required
                  placeholder="Inspection Notes"
                  value={inspectForm.inspection_notes}
                  onChange={(e) => setInspectForm({ ...inspectForm, inspection_notes: e.target.value })}
                  className="erp-input w-full text-xs"
                />
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={inspectForm.release_to_stock}
                    onChange={(e) => setInspectForm({ ...inspectForm, release_to_stock: e.target.checked })}
                  />
                  Release inspected handset back to AVAILABLE stock
                </label>
                <button type="submit" disabled={inspecting} className="erp-btn-primary text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {inspecting ? 'Saving...' : 'Complete Inspection'}
                </button>
              </form>
            ) : (
              <div className="h-full flex flex-col justify-center items-center text-center py-6 text-xs text-[var(--text-muted)] gap-2">
                <ShieldAlert className="w-8 h-8 text-amber-400/70" />
                <div className="font-semibold text-[var(--text-primary)]">Warranty & Return Inspection Queue</div>
                <p className="max-w-md">
                  {canInspect
                    ? 'Select any PENDING claim from the table below to inspect and resolve it (repair, exchange, refund, credit note, or reject).'
                    : 'View active and resolved return claims below or log a new return claim using the form on the left.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Claims Table */}
        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h3 className="font-bold text-sm">Return & Warranty Claims ({filtered.length})</h3>
            <div className="flex flex-wrap gap-2">
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search invoice, IMEI, customer, fault..."
                className="erp-input text-xs w-60"
              />
              <select
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value);
                  setPage(1);
                }}
                className="erp-input text-xs"
              >
                <option value="ALL">All Outcomes</option>
                <option value="PENDING">PENDING</option>
                <option value="WARRANTY_REPAIR">WARRANTY_REPAIR</option>
                <option value="EXCHANGE">EXCHANGE</option>
                <option value="REFUND">REFUND</option>
                <option value="CREDIT_NOTE">CREDIT_NOTE</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading claims...</div>
          ) : paged.length === 0 ? (
            <EmptyState title="No return claims found" subtitle="No claims match your current filter." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-2.5 pr-3">Invoice / Party</th>
                      <th className="py-2.5 pr-3">Device & IMEI</th>
                      <th className="py-2.5 pr-3">Fault & Condition</th>
                      <th className="py-2.5 pr-3">Outcome</th>
                      <th className="py-2.5 pr-3">Refund</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {paged.map((c) => (
                      <tr key={c.return_id} className="hover:bg-white/5">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono font-semibold">
                            {c.invoice_line?.invoice?.invoice_number}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {c.invoice_line?.invoice?.party?.name} • {c.invoice_line?.invoice?.branch?.code}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium">{c.device?.sku?.model}</div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">
                            {c.device?.imeis?.map((i: any) => i.imei).join(' / ')}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>{c.fault}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{c.condition}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              OUTCOME_BADGE[c.outcome] || ''
                            }`}
                          >
                            {c.outcome}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          {c.refund_amount ? formatINR(c.refund_amount) : '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          {canInspect && c.outcome === 'PENDING' && (
                            <button
                              onClick={() => setSelectedClaim(c)}
                              className="erp-btn-primary py-1 px-2.5 text-xs"
                            >
                              Inspect
                            </button>
                          )}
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
      </div>
    </Layout>
  );
}
