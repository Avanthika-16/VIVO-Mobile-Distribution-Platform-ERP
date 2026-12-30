import React, { useEffect, useState } from 'react';
import { RefreshCw, ArrowLeftRight, CheckCircle2, History, Plus, Trash2 } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';

interface AllocationRow {
  sku_id: string;
  variant_code: string;
  brand: string;
  model: string;
  ram: string;
  storage: string;
  colour: string;
  warehouse_available: number;
  wholesale_allocated: number;
  wholesale_available: number;
  wholesale_sold: number;
  retail_threshold: number;
  retail_available: number;
  retail_sold: number;
  in_transit: number;
  on_hold: number;
  total_available: number;
  total_stock: number;
}

interface AllocationLine {
  to_department: 'RETAIL' | 'WHOLESALE';
  branch_id: string;
  party_id: string;
  qty: string;
}

export function StockAllocationPanel({ onUpdated }: { onUpdated?: () => void }) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<AllocationRow[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedSkuId, setSelectedSkuId] = useState('');
  const [lines, setLines] = useState<AllocationLine[]>([
    { to_department: 'RETAIL', branch_id: '', party_id: '', qty: '' },
  ]);
  const [allocNotes, setAllocNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [realloc, setRealloc] = useState({
    sku_id: '',
    from_department: 'WHOLESALE',
    to_department: 'RETAIL',
    qty: '1',
    notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [allocRes, histRes, brRes, dlRes] = await Promise.all([
        api.get('/distribution/allocations'),
        api.get('/distribution/allocation-history'),
        api.get('/branches'),
        api.get('/parties?type=DEALER'),
      ]);
      const allocRows: AllocationRow[] = allocRes.data || [];
      const storeBranches = (brRes.data || []).filter((b: any) => b.type === 'STORE' && b.is_active);
      const activeDealers = dlRes.data || [];

      setRows(allocRows);
      setHistory(histRes.data || []);
      setBranches(storeBranches);
      setDealers(activeDealers);

      if (allocRows[0] && !selectedSkuId) {
        setSelectedSkuId(allocRows[0].sku_id);
      }
      if (allocRows[0] && !realloc.sku_id) {
        setRealloc((f) => ({ ...f, sku_id: allocRows[0].sku_id }));
      }
      setLines((prev) =>
        prev.map((l) => ({
          ...l,
          branch_id: l.branch_id || storeBranches[0]?.branch_id || '',
          party_id: l.party_id || activeDealers[0]?.party_id || '',
        }))
      );
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedProduct = rows.find((r) => r.sku_id === selectedSkuId);
  const availableWh = selectedProduct?.warehouse_available ?? 0;
  const totalRequested = lines.reduce((sum, l) => sum + (Number(l.qty) > 0 ? Number(l.qty) : 0), 0);
  const remainingWh = availableWh - totalRequested;

  const totals = rows.reduce(
    (acc, r) => ({
      total: acc.total + r.total_stock,
      warehouse: acc.warehouse + r.warehouse_available,
      wAlloc: acc.wAlloc + r.wholesale_available,
      rAlloc: acc.rAlloc + r.retail_available,
      wSold: acc.wSold + r.wholesale_sold,
      rSold: acc.rSold + r.retail_sold,
    }),
    { total: 0, warehouse: 0, wAlloc: 0, rAlloc: 0, wSold: 0, rSold: 0 }
  );

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        to_department: 'WHOLESALE',
        branch_id: branches[0]?.branch_id || '',
        party_id: dealers[0]?.party_id || '',
        qty: '',
      },
    ]);
  };

  const removeLine = (idx: number) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleConfirmAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSkuId) {
      showToast('Select a product to allocate.', 'error');
      return;
    }
    const validLines = lines
      .map((l) => ({
        to_department: l.to_department,
        ...(l.to_department === 'RETAIL' ? { branch_id: l.branch_id || undefined } : { party_id: l.party_id || undefined }),
        qty: Number(l.qty),
      }))
      .filter((l) => Number.isInteger(l.qty) && l.qty > 0);

    if (validLines.length === 0) {
      showToast('Enter at least 1 unit to allocate.', 'error');
      return;
    }
    if (totalRequested > availableWh) {
      showToast(`Total requested (${totalRequested}) exceeds available warehouse stock (${availableWh}).`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/distribution/allocations', {
        sku_id: selectedSkuId,
        allocations: validLines,
        notes: allocNotes.trim() || undefined,
      });
      showToast(
        `Allocated ${res.data.allocated_retail} to Retail & ${res.data.allocated_wholesale} to Wholesale (${selectedProduct?.model}).`,
        'success'
      );
      setLines([
        {
          to_department: 'RETAIL',
          branch_id: branches[0]?.branch_id || '',
          party_id: dealers[0]?.party_id || '',
          qty: '',
        },
      ]);
      setAllocNotes('');
      await load();
      onUpdated?.();
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReallocate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/distribution/reallocate', {
        ...realloc,
        qty: Number(realloc.qty),
      });
      showToast(
        `Moved ${res.data.qty_moved} unit(s) from ${res.data.from_department} to ${res.data.to_department}.`,
        'success'
      );
      setRealloc((f) => ({ ...f, qty: '1', notes: '' }));
      await load();
      onUpdated?.();
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <div className="erp-card p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Total Active Stock</div>
          <div className="text-xl font-bold">{totals.total}</div>
        </div>
        <div className="erp-card p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Warehouse Available</div>
          <div className="text-xl font-bold text-cyan-400">{totals.warehouse}</div>
        </div>
        <div className="erp-card p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Wholesale Available</div>
          <div className="text-xl font-bold text-purple-400">{totals.wAlloc}</div>
        </div>
        <div className="erp-card p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Retail Available</div>
          <div className="text-xl font-bold text-emerald-400">{totals.rAlloc}</div>
        </div>
        <div className="erp-card p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Wholesale Sold</div>
          <div className="text-xl font-bold text-amber-400">{totals.wSold}</div>
        </div>
        <div className="erp-card p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Retail Sold</div>
          <div className="text-xl font-bold text-indigo-400">{totals.rSold}</div>
        </div>
      </div>

      {/* Integrated Allocation & Transfer Form */}
      <form onSubmit={handleConfirmAllocation} className="erp-card p-5 space-y-4 border-cyan-500/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-cyan-300">Allocate Warehouse Stock to Retail Outlets & Wholesale Dealers</h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Select a product, add one or more Retail Outlets or Wholesale Dealers, review the summary, and confirm allocation.
            </p>
          </div>
          <button type="button" onClick={load} className="erp-btn-ghost text-xs py-1 px-2.5" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="text-[11px] text-[var(--text-muted)]">Select Product *</label>
            <select
              value={selectedSkuId}
              onChange={(e) => setSelectedSkuId(e.target.value)}
              className="erp-input w-full text-xs mt-0.5"
            >
              {rows.map((r) => (
                <option key={r.sku_id} value={r.sku_id}>
                  {r.brand} {r.model} ({r.variant_code}) — Available: {r.warehouse_available}
                </option>
              ))}
            </select>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">Available Warehouse Stock:</span>
            <span className="text-base font-bold text-cyan-300">{availableWh}</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Allocation Destinations</span>
            <button type="button" onClick={addLine} className="erp-btn-ghost text-xs py-1 px-2.5">
              <Plus className="w-3.5 h-3.5" /> Add Destination
            </button>
          </div>

          {lines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="sm:col-span-3">
                <select
                  value={line.to_department}
                  onChange={(e) => {
                    const dept = e.target.value as 'RETAIL' | 'WHOLESALE';
                    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, to_department: dept } : l)));
                  }}
                  className="erp-input w-full text-xs"
                >
                  <option value="RETAIL">Destination: Retail</option>
                  <option value="WHOLESALE">Destination: Wholesale</option>
                </select>
              </div>
              <div className="sm:col-span-5">
                {line.to_department === 'RETAIL' ? (
                  <select
                    value={line.branch_id}
                    onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, branch_id: e.target.value } : l)))}
                    className="erp-input w-full text-xs"
                  >
                    {branches.map((b) => (
                      <option key={b.branch_id} value={b.branch_id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={line.party_id}
                    onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, party_id: e.target.value } : l)))}
                    className="erp-input w-full text-xs"
                  >
                    {dealers.map((d) => (
                      <option key={d.party_id} value={d.party_id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="sm:col-span-3">
                <input
                  type="number"
                  min="1"
                  max={availableWh || 1000}
                  placeholder="Qty"
                  value={line.qty}
                  onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)))}
                  className="erp-input w-full text-xs"
                />
              </div>
              <div className="sm:col-span-1 text-right">
                <button
                  type="button"
                  onClick={() => removeLine(idx)}
                  disabled={lines.length === 1}
                  className="p-1.5 text-rose-400 hover:text-rose-300 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Allocation Summary & Confirm */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap gap-4 text-xs">
            <span>
              Total to Allocate: <strong className="text-cyan-300">{totalRequested}</strong>
            </span>
            <span>
              Remaining Warehouse Stock:{' '}
              <strong className={remainingWh < 0 ? 'text-rose-400' : 'text-emerald-400'}>{remainingWh}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              placeholder="Optional allocation note"
              value={allocNotes}
              onChange={(e) => setAllocNotes(e.target.value)}
              className="erp-input text-xs w-52"
            />
            <button
              type="submit"
              disabled={submitting || totalRequested <= 0 || remainingWh < 0}
              className="erp-btn-primary text-xs px-4 py-1.5 disabled:opacity-40"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submitting ? 'Allocating...' : 'Confirm Allocation'}
            </button>
          </div>
        </div>
      </form>

      {/* Channel Stock Overview Table */}
      <div className="erp-card p-4 space-y-3">
        <h3 className="font-bold text-sm">Product Allocation Overview</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Model Code</th>
                <th className="py-2 pr-3 text-right">Warehouse Avail</th>
                <th className="py-2 pr-3 text-right">Retail Avail / Total</th>
                <th className="py-2 pr-3 text-right">Wholesale Avail / Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((r) => (
                <tr key={r.sku_id} className="hover:bg-white/5">
                  <td className="py-2 pr-3 font-medium">
                    {r.brand} {r.model}
                    <div className="text-[10px] text-[var(--text-muted)]">{r.ram}/{r.storage} • {r.colour}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono text-cyan-400">{r.variant_code}</td>
                  <td className="py-2 pr-3 text-right font-bold text-cyan-300">{r.warehouse_available}</td>
                  <td className="py-2 pr-3 text-right">
                    <span className="font-semibold text-emerald-300">{r.retail_available}</span> / {r.retail_threshold}
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <span className="font-semibold text-purple-300">{r.wholesale_available}</span> / {r.wholesale_allocated}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reallocation Form */}
      <form onSubmit={handleReallocate} className="erp-card p-4 space-y-3">
        <h3 className="font-bold text-sm flex items-center gap-1.5">
          <ArrowLeftRight className="w-4 h-4 text-purple-400" /> Reallocate Unsold Stock Between Channels
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
          <div className="sm:col-span-2">
            <label className="text-[11px] text-[var(--text-muted)]">Product</label>
            <select
              value={realloc.sku_id}
              onChange={(e) => setRealloc((f) => ({ ...f, sku_id: e.target.value }))}
              className="erp-input w-full text-xs mt-0.5"
            >
              {rows.map((r) => (
                <option key={r.sku_id} value={r.sku_id}>
                  {r.brand} {r.model} ({r.variant_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)]">From</label>
            <select
              value={realloc.from_department}
              onChange={(e) => setRealloc((f) => ({ ...f, from_department: e.target.value }))}
              className="erp-input w-full text-xs mt-0.5"
            >
              <option value="WHOLESALE">WHOLESALE</option>
              <option value="RETAIL">RETAIL</option>
              <option value="WAREHOUSE">WAREHOUSE</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)]">To</label>
            <select
              value={realloc.to_department}
              onChange={(e) => setRealloc((f) => ({ ...f, to_department: e.target.value }))}
              className="erp-input w-full text-xs mt-0.5"
            >
              <option value="RETAIL">RETAIL</option>
              <option value="WHOLESALE">WHOLESALE</option>
              <option value="WAREHOUSE">WAREHOUSE</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)]">Qty</label>
            <input
              type="number"
              min="1"
              required
              value={realloc.qty}
              onChange={(e) => setRealloc((f) => ({ ...f, qty: e.target.value }))}
              className="erp-input w-full text-xs mt-0.5"
            />
          </div>
          <button type="submit" className="erp-btn-primary text-xs py-1.5">
            Move Stock
          </button>
        </div>
      </form>

      {/* Allocation History */}
      <div className="erp-card p-4 space-y-2">
        <h3 className="font-bold text-sm flex items-center gap-1.5">
          <History className="w-4 h-4 text-cyan-400" /> Allocation History ({history.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-1.5 pr-3">Date & Time</th>
                <th className="py-1.5 pr-3">Action</th>
                <th className="py-1.5 pr-3">Product</th>
                <th className="py-1.5 pr-3">Details</th>
                <th className="py-1.5">Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {history.slice(0, 25).map((h) => (
                <tr key={h.log_id}>
                  <td className="py-1.5 pr-3 text-[var(--text-muted)]">{new Date(h.created_at).toLocaleString()}</td>
                  <td className="py-1.5 pr-3 font-semibold text-cyan-300">{h.action}</td>
                  <td className="py-1.5 pr-3">{h.metadata?.product || h.entity_id.slice(0, 8)}</td>
                  <td className="py-1.5 pr-3">
                    {h.action === 'STOCK_ALLOCATION'
                      ? `W: ${h.metadata?.previous_wholesale ?? 0} → ${h.metadata?.new_wholesale ?? 0} | R: ${h.metadata?.previous_retail ?? 0} → ${h.metadata?.new_retail ?? 0}`
                      : `Moved ${h.metadata?.qty_moved ?? 0}: ${h.metadata?.from_department} → ${h.metadata?.to_department}`}
                  </td>
                  <td className="py-1.5">{h.user?.name || 'System'}</td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-[var(--text-muted)]">
                    No allocations recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
