import React, { useEffect, useMemo, useState } from 'react';
import { Boxes, CheckCircle2, PackagePlus, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { api, formatINR, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';

interface DeviceRowInput {
  imei1: string;
  imei2: string;
  barcode: string;
  damaged: boolean;
  hold_reason: string;
}

interface ManageStockModalProps {
  sku: any;
  branches: any[];
  onClose: () => void;
  onStockUpdated: () => Promise<void>;
}

export function ManageStockModal({ sku, branches, onClose, onStockUpdated }: ManageStockModalProps) {
  const { showToast } = useToast();

  const defaultBranchId = useMemo(() => {
    const wh = branches.find((b) => b.type === 'WAREHOUSE' && b.is_active !== false);
    return wh?.branch_id || branches[0]?.branch_id || '';
  }, [branches]);

  const [branchId, setBranchId] = useState(defaultBranchId);
  const [devices, setDevices] = useState<any[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Add physical stock rows
  const [qtyInput, setQtyInput] = useState('1');
  const [bulkImeis, setBulkImeis] = useState('');
  const [rows, setRows] = useState<DeviceRowInput[]>([
    { imei1: '', imei2: '', barcode: '', damaged: false, hold_reason: '' },
  ]);

  // Existing stock filters & inline status edit
  const [deviceSearch, setDeviceSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [editingDevice, setEditingDevice] = useState<any | null>(null);
  const [statusValue, setStatusValue] = useState('AVAILABLE');
  const [statusReason, setStatusReason] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [bulkAssignImeis, setBulkAssignImeis] = useState('');
  const [assigningImeis, setAssigningImeis] = useState(false);

  useEffect(() => {
    if (!branchId && defaultBranchId) {
      setBranchId(defaultBranchId);
    }
  }, [defaultBranchId, branchId]);

  const loadSkuDevices = async () => {
    setLoadingDevices(true);
    try {
      const res = await api.get(`/devices?sku_id=${sku.sku_id}`);
      setDevices(res.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    loadSkuDevices();
  }, [sku.sku_id]);

  const counts = useMemo(() => {
    const available = devices.filter((d) => d.state === 'AVAILABLE').length;
    const reserved = devices.filter((d) => d.state === 'RESERVED').length;
    const sold = devices.filter((d) => d.state === 'SOLD').length;
    const onHold = devices.filter((d) => d.state === 'ON_HOLD').length;
    const inTransit = devices.filter((d) => d.state === 'IN_TRANSIT').length;
    return {
      total: devices.length,
      available,
      reserved,
      sold,
      onHold,
      inTransit,
    };
  }, [devices]);

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
      if (!deviceSearch.trim()) return true;
      const q = deviceSearch.toLowerCase();
      return (
        d.barcode?.toLowerCase().includes(q) ||
        d.serial_number?.toLowerCase().includes(q) ||
        d.branch?.code?.toLowerCase().includes(q) ||
        d.branch?.name?.toLowerCase().includes(q) ||
        d.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [devices, stateFilter, deviceSearch]);

  const retailRule = sku.price_rules?.find((r: any) => r.channel === 'RETAIL' && r.min_qty === 1);
  const dealerRule = sku.price_rules?.find((r: any) => r.channel === 'DEALER' && r.min_qty === 1);

  const applyRowCount = () => {
    const qty = Math.min(100, Math.max(1, Number(qtyInput || 1)));
    setRows((prev) =>
      Array.from({ length: qty }, (_, idx) => prev[idx] || {
        imei1: '',
        imei2: '',
        barcode: '',
        damaged: false,
        hold_reason: '',
      })
    );
  };

  const applyBulkImeis = () => {
    const parsed = bulkImeis
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length === 0) {
      showToast('Paste at least one IMEI to load.', 'error');
      return;
    }
    setRows(
      parsed.slice(0, 200).map((imei1) => ({
        imei1,
        imei2: '',
        barcode: '',
        damaged: false,
        hold_reason: '',
      }))
    );
    setQtyInput(String(Math.min(200, parsed.length)));
    setBulkImeis('');
  };

  const handleRegisterStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) {
      showToast('Please select a target branch/warehouse.', 'error');
      return;
    }

    const validRows = rows.filter((r) => r.imei1.trim().length > 0);
    if (validRows.length === 0) {
      showToast('Enter at least one valid IMEI.', 'error');
      return;
    }

    for (let i = 0; i < validRows.length; i++) {
      const imei1 = validRows[i].imei1.trim();
      if (!/^\d{8,20}$/.test(imei1)) {
        showToast(`Row #${i + 1}: IMEI "${imei1}" must contain 8-20 digits.`, 'error');
        return;
      }
      if (validRows[i].imei2.trim() && !/^\d{8,20}$/.test(validRows[i].imei2.trim())) {
        showToast(`Row #${i + 1}: IMEI 2 "${validRows[i].imei2}" must contain 8-20 digits.`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/skus/${sku.sku_id}/register-devices`, {
        branch_id: branchId,
        mode: 'MANUAL',
        qty: validRows.length,
        devices: validRows.map((r) => ({
          imei1: r.imei1.trim(),
          imei2: r.imei2.trim() || undefined,
          barcode: r.barcode.trim() || undefined,
          damaged: r.damaged,
          hold_reason: r.damaged ? r.hold_reason.trim() || 'Marked damaged during stock registration' : undefined,
        })),
      });
      showToast(
        `Added ${res.data.created_count} device(s) to ${sku.brand} ${sku.model} (${sku.variant_code}).`,
        'success'
      );
      setRows([{ imei1: '', imei2: '', barcode: '', damaged: false, hold_reason: '' }]);
      setQtyInput('1');
      await Promise.all([loadSkuDevices(), onStockUpdated()]);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDeviceStatus = async () => {
    if (!editingDevice || statusReason.trim().length < 3) return;
    setSavingStatus(true);
    try {
      await api.patch(`/devices/${editingDevice.device_id}/status`, {
        status: statusValue,
        reason: statusReason.trim(),
      });
      showToast(`Device status updated to ${statusValue}.`, 'success');
      setEditingDevice(null);
      setStatusReason('');
      await Promise.all([loadSkuDevices(), onStockUpdated()]);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="erp-card w-full max-w-5xl max-h-[90vh] flex flex-col border-cyan-500/30 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4 bg-[var(--bg-surface-2)]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Boxes className="w-5 h-5 text-cyan-400" />
              <h2 className="font-bold text-base">
                Manage Stock — {sku.brand} {sku.model}
              </h2>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {sku.variant_code}
              </span>
            </div>
            <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-x-4 gap-y-1">
              <span>Category: <strong className="text-[var(--text-primary)]">{sku.category || 'Smartphone'}</strong></span>
              <span>Specs: <strong className="text-[var(--text-primary)]">{sku.ram} / {sku.storage} • {sku.colour}</strong></span>
              <span>Cost: <strong className="text-[var(--text-primary)]">{formatINR(sku.cost_price)}</strong></span>
              {retailRule && <span>Retail: <strong className="text-emerald-400">{formatINR(retailRule.price)}</strong></span>}
              {dealerRule && <span>Dealer: <strong className="text-cyan-400">{formatINR(dealerRule.price)}</strong></span>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--text-muted)] hover:text-white"
            aria-label="Close Manage Stock"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Stock Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-muted)]">Available</div>
              <div className="text-xl font-bold text-emerald-400">{counts.available}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-muted)]">Reserved</div>
              <div className="text-xl font-bold text-amber-400">{counts.reserved}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-muted)]">Sold</div>
              <div className="text-xl font-bold text-indigo-400">{counts.sold}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-muted)]">On Hold / Damaged</div>
              <div className="text-xl font-bold text-rose-400">{counts.onHold}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-muted)]">In Transit</div>
              <div className="text-xl font-bold text-cyan-400">{counts.inTransit}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-muted)]">Total Devices</div>
              <div className="text-xl font-bold">{counts.total}</div>
            </div>
          </div>

          {/* Add Physical Stock Form */}
          <form onSubmit={handleRegisterStock} className="p-4 rounded-xl bg-[var(--bg-surface-2)] border border-cyan-500/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2 text-cyan-300">
                  <PackagePlus className="w-4 h-4" />
                  Add Physical Stock (Unique IMEI Required)
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Every smartphone unit is tracked individually by its real 8–20 digit IMEI and linked directly to {sku.variant_code}.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)]">Warehouse / Branch:</span>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="erp-input text-xs"
                >
                  {branches.map((b) => (
                    <option key={b.branch_id} value={b.branch_id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Batch Helpers */}
            <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center justify-between p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-muted)]">Units:</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="erp-input w-20 text-xs"
                />
                <button type="button" onClick={applyRowCount} className="erp-btn-ghost text-xs py-1 px-2.5">
                  Set {qtyInput || 1} Row(s)
                </button>
              </div>
              <div className="flex-1 flex gap-2">
                <input
                  value={bulkImeis}
                  onChange={(e) => setBulkImeis(e.target.value)}
                  placeholder="Or paste multiple IMEIs separated by space, comma, or newline..."
                  className="erp-input flex-1 text-xs font-mono"
                />
                <button type="button" onClick={applyBulkImeis} className="erp-btn-ghost text-xs py-1 px-2.5 shrink-0">
                  <Plus className="w-3.5 h-3.5" /> Load IMEIs
                </button>
              </div>
            </div>

            {/* Per-Device Rows */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {rows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <span className="md:col-span-1 font-mono text-[var(--text-muted)]">#{idx + 1}</span>
                  <input
                    required
                    placeholder="IMEI 1 (Required, 8-20 digits)"
                    value={row.imei1}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx].imei1 = e.target.value;
                      setRows(next);
                    }}
                    className="md:col-span-4 erp-input text-xs font-mono"
                  />
                  <input
                    placeholder="IMEI 2 (Optional)"
                    value={row.imei2}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx].imei2 = e.target.value;
                      setRows(next);
                    }}
                    className="md:col-span-3 erp-input text-xs font-mono"
                  />
                  <input
                    placeholder="Barcode (Optional)"
                    value={row.barcode}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx].barcode = e.target.value;
                      setRows(next);
                    }}
                    className="md:col-span-2 erp-input text-xs font-mono"
                  />
                  <label className="md:col-span-1 flex items-center gap-1 text-rose-400 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.damaged}
                      onChange={(e) => {
                        const next = [...rows];
                        next[idx].damaged = e.target.checked;
                        setRows(next);
                      }}
                    />
                    Damaged
                  </label>
                  <div className="md:col-span-1 flex justify-end">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows(rows.filter((_, rIdx) => rIdx !== idx))}
                        className="p-1 rounded hover:bg-rose-500/15 text-rose-400"
                        title="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button type="submit" disabled={submitting} className="erp-btn-primary text-xs px-5 py-2">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {submitting ? 'Registering Stock...' : `Add ${rows.length} Device(s) to Stock`}
              </button>
            </div>
          </form>

          {/* Bulk Assign Real IMEIs to Unassigned Units (for Smartphones) */}
          {!sku.is_accessory && devices.some((d) => !d.imeis || d.imeis.length === 0) && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-amber-500/25 space-y-2">
              <div className="text-xs font-bold text-amber-300">
                Assign Real IMEIs to Unassigned Units ({devices.filter((d) => !d.imeis || d.imeis.length === 0).length} pending)
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={bulkAssignImeis}
                  onChange={(e) => setBulkAssignImeis(e.target.value)}
                  placeholder="Paste or scan real IMEIs (comma, space, or newline separated)..."
                  className="erp-input flex-1 text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={assigningImeis || !bulkAssignImeis.trim()}
                  onClick={async () => {
                    const list = bulkAssignImeis.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
                    if (list.length === 0) return;
                    setAssigningImeis(true);
                    try {
                      const res = await api.post(`/skus/${sku.sku_id}/assign-imeis`, { imeis: list });
                      showToast(`Assigned ${res.data.assigned_count} IMEI(s) to internal units.`, 'success');
                      setBulkAssignImeis('');
                      await Promise.all([loadSkuDevices(), onStockUpdated()]);
                    } catch (err) {
                      showToast(getApiError(err), 'error');
                    } finally {
                      setAssigningImeis(false);
                    }
                  }}
                  className="erp-btn-primary text-xs px-4 shrink-0"
                >
                  {assigningImeis ? 'Assigning...' : 'Assign IMEIs'}
                </button>
              </div>
            </div>
          )}

          {/* Existing Devices & IMEI List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm">
                Existing Stock & Devices ({filteredDevices.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={deviceSearch}
                    onChange={(e) => setDeviceSearch(e.target.value)}
                    placeholder="Search IMEI, barcode, branch..."
                    className="erp-input text-xs pl-8 w-52"
                  />
                </div>
                <select
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                  className="erp-input text-xs"
                >
                  <option value="ALL">All States</option>
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="RESERVED">RESERVED</option>
                  <option value="SOLD">SOLD</option>
                  <option value="ON_HOLD">ON_HOLD / DAMAGED</option>
                  <option value="IN_TRANSIT">IN_TRANSIT</option>
                </select>
                <button
                  type="button"
                  onClick={loadSkuDevices}
                  className="erp-btn-ghost text-xs py-1 px-2.5"
                  title="Refresh devices"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {editingDevice && (
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex flex-col md:flex-row items-stretch md:items-end gap-2.5 text-xs">
                <div className="flex-1 space-y-1">
                  <div className="font-semibold text-cyan-300">
                    Update Status for IMEI: <span className="font-mono">{editingDevice.imeis?.[0]?.imei}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={statusValue}
                      onChange={(e) => setStatusValue(e.target.value)}
                      className="erp-input text-xs"
                    >
                      <option value="AVAILABLE">AVAILABLE</option>
                      <option value="ON_HOLD">ON_HOLD</option>
                      <option value="DAMAGED">DAMAGED</option>
                    </select>
                    <input
                      value={statusReason}
                      onChange={(e) => setStatusReason(e.target.value)}
                      placeholder="Reason for status update (min 3 chars)..."
                      className="erp-input text-xs"
                    />
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDevice(null);
                      setStatusReason('');
                    }}
                    className="erp-btn-ghost text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingStatus || statusReason.trim().length < 3}
                    onClick={handleUpdateDeviceStatus}
                    className="erp-btn-primary text-xs"
                  >
                    {savingStatus ? 'Saving...' : 'Save Status'}
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 px-3">Internal Unit ID</th>
                    <th className="py-2 px-3">IMEI(s)</th>
                    <th className="py-2 px-3">Barcode</th>
                    <th className="py-2 px-3">Branch</th>
                    <th className="py-2 px-3">Cost</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {loadingDevices ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[var(--text-muted)]">
                        Loading devices...
                      </td>
                    </tr>
                  ) : filteredDevices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[var(--text-muted)]">
                        No physical devices registered for this product yet. Add stock above using unique IMEI numbers.
                      </td>
                    </tr>
                  ) : (
                    filteredDevices.map((d) => (
                      <tr key={d.device_id} className="hover:bg-white/5">
                        <td className="py-2 px-3 font-mono text-cyan-300">{d.serial_number || '—'}</td>
                        <td className="py-2 px-3 font-mono">
                          {d.imeis?.length ? d.imeis.map((i: any) => i.imei).join(' / ') : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-cyan-400">{d.barcode || '—'}</td>
                        <td className="py-2 px-3">{d.branch?.code || '—'}</td>
                        <td className="py-2 px-3">{formatINR(d.cost_snapshot)}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              d.state === 'AVAILABLE'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : d.state === 'RESERVED'
                                ? 'bg-amber-500/15 text-amber-400'
                                : d.state === 'IN_TRANSIT'
                                ? 'bg-cyan-500/15 text-cyan-400'
                                : d.state === 'SOLD'
                                ? 'bg-indigo-500/15 text-indigo-400'
                                : 'bg-rose-500/15 text-rose-400'
                            }`}
                          >
                            {d.state === 'ON_HOLD' && d.hold_reason?.startsWith('DAMAGED:') ? 'DAMAGED' : d.state}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {d.state !== 'SOLD' && d.state !== 'RESERVED' && d.state !== 'IN_TRANSIT' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDevice(d);
                                setStatusValue(
                                  d.state === 'ON_HOLD' && d.hold_reason?.startsWith('DAMAGED:') ? 'DAMAGED' : d.state
                                );
                                setStatusReason('');
                              }}
                              className="erp-btn-ghost py-1 px-2 text-[11px] text-cyan-300 border-cyan-500/30"
                            >
                              Update Status
                            </button>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">Locked</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
