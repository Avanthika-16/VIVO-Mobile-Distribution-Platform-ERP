import React, { useEffect, useMemo, useState } from 'react';
import {
  ScanSearch,
  Search,
  Smartphone,
  MapPin,
  Clock,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  PauseCircle,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { EmptyState, Pagination } from '../components/UI';
import { BarcodeLabelCard } from '../components/BarcodeCanvas';
import { BarcodeScannerPanel } from '../components/BarcodeScannerPanel';
import { api, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface LookupResult {
  matched_imei: string;
  matched_slot: number;
  retail_price: number;
  tax_rate: number;
  device: {
    device_id: string;
    state: string;
    barcode?: string | null;
    barcode_source?: string | null;
    hold_reason?: string | null;
    serial_number?: string | null;
    cost_snapshot: string | number;
    warranty_start?: string | null;
    warranty_end?: string | null;
    created_at: string;
    dealer?: { party_id: string; name: string; phone: string } | null;
    sku: {
      sku_id: string;
      brand: string;
      model: string;
      variant_code: string;
      ram?: string | null;
      storage?: string | null;
      colour: string;
    };
    branch: {
      branch_id: string;
      code: string;
      name: string;
      type: string;
    };
    imeis: Array<{ imei: string; slot_no: number }>;
    reservations?: Array<{
      order_line?: { order?: { order_number: string; party?: { name: string } } };
    }>;
    invoice_lines?: Array<{
      price: string | number;
      invoice: { invoice_number: string; channel: string; created_at: string; party?: { name: string } };
    }>;
  };
}

const STATE_BADGE: Record<string, string> = {
  AVAILABLE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  RESERVED: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  AT_DEALER: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  IN_TRANSIT: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  SOLD: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  ON_HOLD: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

export function IMEITrackerPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [scanning, setScanning] = useState(false);
  const [barcodeSummary, setBarcodeSummary] = useState<any>(null);
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [movements, setMovements] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [stateFilter, setStateFilter] = useState('ALL');
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(true);
  const [reason, setReason] = useState('');
  const [updatingState, setUpdatingState] = useState(false);

  const canChangeState = user?.role === 'MANAGEMENT' || user?.role === 'WAREHOUSE';

  const loadDevices = async () => {
    setLoadingList(true);
    try {
      const [devRes, sumRes] = await Promise.all([
        api.get('/devices'),
        api.get('/barcodes/summary').catch(() => ({ data: null })),
      ]);
      setDevices(devRes.data);
      setBarcodeSummary(sumRes.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const inspectImei = async (imei: string) => {
    const clean = imei.trim();
    if (!clean) return;
    try {
      const { data } = await api.get<LookupResult>(`/devices/lookup?code=${encodeURIComponent(clean)}`);
      setLookup(data);
      const mv = await api.get(`/stock-movements?device_id=${data.device.device_id}`);
      setMovements(mv.data);
    } catch (err) {
      setLookup(null);
      setMovements([]);
      showToast(getApiError(err), 'error');
    }
  };

  const handleStateChange = async (newState: 'AVAILABLE' | 'ON_HOLD') => {
    if (!lookup) return;
    if (reason.trim().length < 2) {
      showToast('Please enter a reason (at least 2 characters)', 'error');
      return;
    }
    setUpdatingState(true);
    try {
      await api.patch(`/devices/${lookup.device.device_id}/state`, {
        state: newState,
        reason: reason.trim(),
      });
      showToast(`Device marked as ${newState}`, 'success');
      setReason('');
      await Promise.all([inspectImei(lookup.matched_imei), loadDevices()]);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setUpdatingState(false);
    }
  };

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
      if (!tableSearch.trim()) return true;
      const q = tableSearch.toLowerCase();
      return (
        d.sku?.model?.toLowerCase().includes(q) ||
        d.sku?.variant_code?.toLowerCase().includes(q) ||
        d.branch?.code?.toLowerCase().includes(q) ||
        d.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [devices, stateFilter, tableSearch]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredDevices.length / pageSize));
  const pagedDevices = filteredDevices.slice((page - 1) * pageSize, page * pageSize);

  return (
    <Layout title="IMEI Lifecycle Tracker" breadcrumb={['Inventory', 'IMEI Tracker']}>
      <div className="space-y-6">
        {/* Barcode Management Summary KPIs */}
        {barcodeSummary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Registered Devices</div>
              <div className="text-xl font-bold">{barcodeSummary.total_devices}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">With Barcodes</div>
              <div className="text-xl font-bold text-emerald-400">{barcodeSummary.with_barcode}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Manufacturer Barcodes</div>
              <div className="text-xl font-bold text-cyan-400">{barcodeSummary.manufacturer_barcodes}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">System Generated</div>
              <div className="text-xl font-bold text-purple-400">{barcodeSummary.system_generated_barcodes}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Without Barcode</div>
              <div className="text-xl font-bold text-amber-400">{barcodeSummary.without_barcode}</div>
            </div>
          </div>
        )}

        {/* Barcode / IMEI Scanner & Search Bar */}
        <BarcodeScannerPanel
          scanning={scanning}
          onToggleScanning={setScanning}
          onScan={inspectImei}
          placeholder="Scan Code 128 barcode or enter IMEI (IMEI 1 / IMEI 2) to trace full device lifecycle..."
        />

        {/* Lookup Result */}
        {lookup && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="erp-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[var(--text-muted)] uppercase tracking-wider">Handset Details</div>
                  <h2 className="text-lg font-bold mt-0.5">
                    {lookup.device.sku.brand} {lookup.device.sku.model}
                  </h2>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {lookup.device.sku.variant_code} • {lookup.device.sku.ram}/{lookup.device.sku.storage} • {lookup.device.sku.colour}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                    STATE_BADGE[lookup.device.state] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
                  }`}
                >
                  {lookup.device.state}
                </span>
              </div>

              <div className="space-y-2 text-xs border-t border-[var(--border-subtle)] pt-3">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Branch</span>
                  <span className="font-medium flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                    {lookup.device.branch.code} ({lookup.device.branch.name})
                  </span>
                </div>
                {lookup.device.imeis.map((i) => (
                  <div key={i.imei} className="flex justify-between">
                    <span className="text-[var(--text-muted)]">IMEI {i.slot_no}</span>
                    <span className="font-mono font-semibold">{i.imei}</span>
                  </div>
                ))}
                {lookup.device.serial_number && (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Serial No</span>
                    <span className="font-mono">{lookup.device.serial_number}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Registered</span>
                  <span className="font-medium">{new Date(lookup.device.created_at).toLocaleDateString()}</span>
                </div>
                {lookup.device.dealer && (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Dealer Location</span>
                    <span className="font-semibold text-purple-300">{lookup.device.dealer.name}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Cost / Retail Price</span>
                  <span className="font-medium">
                    {formatINR(lookup.device.cost_snapshot)} / {formatINR(lookup.retail_price)}
                  </span>
                </div>
                {lookup.device.warranty_end && (
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Warranty Until</span>
                    <span className="font-medium flex items-center gap-1 text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {new Date(lookup.device.warranty_end).toLocaleDateString()}
                    </span>
                  </div>
                )}
                {lookup.device.hold_reason && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{lookup.device.hold_reason}</span>
                  </div>
                )}
                {lookup.device.invoice_lines?.[0] && (
                  <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-xs space-y-0.5">
                    <div className="font-semibold text-indigo-300">
                      {lookup.device.state === 'AT_DEALER' ? 'Dispatched on' : 'Sold on'}{' '}
                      {lookup.device.invoice_lines[0].invoice.invoice_number}
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      {lookup.device.invoice_lines[0].invoice.party?.name} •{' '}
                      {new Date(lookup.device.invoice_lines[0].invoice.created_at).toLocaleDateString()}
                    </div>
                  </div>
                )}
                {lookup.device.barcode && (
                  <div className="pt-2">
                    <BarcodeLabelCard
                      brand={lookup.device.sku.brand}
                      model={lookup.device.sku.model}
                      variantCode={lookup.device.sku.variant_code}
                      imei={lookup.device.imeis[0]?.imei || lookup.matched_imei}
                      serialNumber={lookup.device.serial_number}
                      barcode={lookup.device.barcode}
                      onPrint={() => {
                        api.post('/barcodes/print-log', { device_id: lookup.device.device_id, action: 'PRINT', copies: 1 }).catch(() => {});
                        window.print();
                      }}
                      onDownload={() => {
                        api.post('/barcodes/print-log', { device_id: lookup.device.device_id, action: 'DOWNLOAD', copies: 1 }).catch(() => {});
                      }}
                    />
                  </div>
                )}
              </div>

              {canChangeState &&
                (lookup.device.state === 'AVAILABLE' || lookup.device.state === 'ON_HOLD') && (
                  <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                    <div className="text-xs font-semibold">Update Stock Hold State</div>
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason (e.g. Damaged box / QC passed)"
                      className="erp-input w-full text-xs"
                    />
                    <div className="flex gap-2">
                      {lookup.device.state === 'AVAILABLE' ? (
                        <button
                          disabled={updatingState}
                          onClick={() => handleStateChange('ON_HOLD')}
                          className="erp-btn-ghost text-rose-400 border-rose-500/30 flex-1 text-xs"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          Place On Hold
                        </button>
                      ) : (
                        <button
                          disabled={updatingState}
                          onClick={() => handleStateChange('AVAILABLE')}
                          className="erp-btn-primary flex-1 text-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Release to Available
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </div>

            {/* Movement Timeline */}
            <div className="erp-card p-5 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  Movement & Custody History ({movements.length})
                </h3>
              </div>

              {movements.length === 0 ? (
                <EmptyState title="No movements recorded" subtitle="No stock movement events found for this IMEI." />
              ) : (
                <div className="space-y-3">
                  {movements.map((m) => (
                    <div
                      key={m.movement_id}
                      className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold">
                            {m.source_type}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {new Date(m.moved_at).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-medium">
                          <span>{m.fromBranch ? `${m.fromBranch.code}` : 'SUPPLIER / EXTERNAL'}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{m.toBranch ? `${m.toBranch.code}` : 'CUSTOMER / SOLD'}</span>
                        </div>
                        {m.notes && <div className="text-[var(--text-secondary)]">{m.notes}</div>}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">{m.source_id}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Devices Directory */}
        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h3 className="font-bold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-indigo-400" />
              IMEI Inventory Directory ({filteredDevices.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              <input
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter by IMEI, model, or branch..."
                className="erp-input text-xs w-56"
              />
              <select
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value);
                  setPage(1);
                }}
                className="erp-input text-xs"
              >
                <option value="ALL">All States</option>
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="RESERVED">RESERVED</option>
                <option value="AT_DEALER">AT_DEALER</option>
                <option value="IN_TRANSIT">IN_TRANSIT</option>
                <option value="SOLD">SOLD</option>
                <option value="ON_HOLD">ON_HOLD</option>
              </select>
            </div>
          </div>

          {loadingList ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading devices...</div>
          ) : pagedDevices.length === 0 ? (
            <EmptyState title="No matching devices" subtitle="Try clearing your search or state filter." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-2.5 pr-3">IMEI 1 / IMEI 2</th>
                      <th className="py-2.5 pr-3">Model</th>
                      <th className="py-2.5 pr-3">Branch</th>
                      <th className="py-2.5 pr-3">State</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {pagedDevices.map((d) => {
                      const primaryImei = d.imeis?.[0]?.imei || '';
                      return (
                        <tr key={d.device_id} className="hover:bg-white/5">
                          <td className="py-2.5 pr-3 font-mono">
                            {d.imeis?.map((i: any) => i.imei).join(' / ') || '—'}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{d.sku?.model}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {d.sku?.variant_code} • {d.sku?.colour}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">{d.branch?.code}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                STATE_BADGE[d.state] || ''
                              }`}
                            >
                              {d.state}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            {primaryImei && (
                              <button
                                onClick={() => inspectImei(primaryImei)}
                                className="erp-btn-ghost py-1 px-2.5 text-xs"
                              >
                                Trace
                              </button>
                            )}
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
      </div>
    </Layout>
  );
}
