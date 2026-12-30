import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, PackageCheck, RefreshCw, ScanBarcode } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';

interface IncomingReceiptsPanelProps {
  department: 'WHOLESALE' | 'RETAIL';
  onConfirmed?: () => void;
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'RECEIVED':
      return { label: 'Received', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
    case 'PARTIAL_RECEIVED':
      return { label: 'Partially Received', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
    case 'DISCREPANCY':
      return { label: 'Discrepancy', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
    case 'REJECTED':
      return { label: 'Rejected', cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30' };
    default:
      return { label: 'Awaiting Confirmation', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' };
  }
}

export function IncomingReceiptsPanel({ department, onConfirmed }: IncomingReceiptsPanelProps) {
  const { showToast } = useToast();
  const [transfers, setTransfers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedTransferId, setSelectedTransferId] = useState<string | null>(null);
  const [scanInput, setScanInput] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [discrepancyTarget, setDiscrepancyTarget] = useState<{ transferId: string; deviceId: string; label: string } | null>(null);
  const [discrepancyReason, setDiscrepancyReason] = useState('');
  const [reportingDiscrepancy, setReportingDiscrepancy] = useState(false);

  const loadTransfers = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/distribution/transfers?to_department=${department}`);
      setTransfers(res.data || []);
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransfers();
  }, [department]);

  const selectedTransfer = useMemo(
    () => transfers.find((t) => t.transfer_id === selectedTransferId) || null,
    [transfers, selectedTransferId]
  );

  const stats = useMemo(() => {
    let pendingTransfers = 0;
    let pendingUnits = 0;
    let confirmedUnits = 0;
    let discrepancyTransfers = 0;
    for (const t of transfers) {
      const items = t.items || [];
      const pend = items.filter((i: any) => i.status === 'PENDING').length;
      const conf = items.filter((i: any) => i.status === 'CONFIRMED').length;
      pendingUnits += pend;
      confirmedUnits += conf;
      if (pend > 0 && t.status !== 'RECEIVED' && t.status !== 'REJECTED') pendingTransfers++;
      if (t.status === 'DISCREPANCY') discrepancyTransfers++;
    }
    return { pendingTransfers, pendingUnits, confirmedUnits, discrepancyTransfers };
  }, [transfers]);

  const handleConfirmIdentifiers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTransfer) return;
    const identifiers = scanInput
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (identifiers.length === 0) {
      showToast('Scan or enter at least one IMEI or Internal Unit ID.', 'error');
      return;
    }

    setConfirming(true);
    try {
      const res = await api.post(`/distribution/transfers/${selectedTransfer.transfer_id}/confirm-items`, {
        identifiers,
      });
      const updated = res.data;
      const confCount = (updated.items || []).filter((i: any) => i.status === 'CONFIRMED').length;
      const pendCount = (updated.items || []).filter((i: any) => i.status === 'PENDING').length;
      showToast(
        `Confirmed ${identifiers.length} unit(s). Transfer ${updated.transfer_number}: ${confCount} confirmed, ${pendCount} pending.`,
        'success'
      );
      setScanInput('');
      await loadTransfers();
      onConfirmed?.();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setConfirming(false);
    }
  };

  const handleReportDiscrepancy = async () => {
    if (!discrepancyTarget || discrepancyReason.trim().length < 3) return;
    setReportingDiscrepancy(true);
    try {
      await api.post(`/distribution/transfers/${discrepancyTarget.transferId}/discrepancy`, {
        device_id: discrepancyTarget.deviceId,
        reason: discrepancyReason.trim(),
      });
      showToast('Discrepancy recorded and Warehouse notified.', 'warning');
      setDiscrepancyTarget(null);
      setDiscrepancyReason('');
      await loadTransfers();
      onConfirmed?.();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setReportingDiscrepancy(false);
    }
  };

  return (
    <div className="erp-card p-4 space-y-4 border-cyan-500/25">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-sm flex items-center gap-2 text-cyan-300">
            <ClipboardCheck className="w-4 h-4" />
            Incoming Stock / Pending Receipts ({department})
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Verify physical units dispatched from Warehouse by scanning IMEIs (smartphones) or Internal Unit IDs (accessories).
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
            Pending Transfers: <strong>{stats.pendingTransfers}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/25">
            Pending Units: <strong>{stats.pendingUnits}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
            Confirmed Units: <strong>{stats.confirmedUnits}</strong>
          </span>
          <button
            type="button"
            onClick={loadTransfers}
            disabled={loading}
            className="erp-btn-ghost text-xs py-1 px-2.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {transfers.length === 0 ? (
        <div className="py-6 text-center text-xs text-[var(--text-muted)]">
          No incoming warehouse transfers for {department}.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2 pr-3">Transfer ID</th>
                <th className="py-2 pr-3">Product & Variant</th>
                <th className="py-2 pr-3 text-right">Dispatched</th>
                <th className="py-2 pr-3 text-right">Confirmed</th>
                <th className="py-2 pr-3 text-right">Pending</th>
                <th className="py-2 pr-3">Dispatch Date</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {transfers.map((t) => {
                const items = t.items || [];
                const dispatchedQty = items.length;
                const confirmedQty = items.filter((i: any) => i.status === 'CONFIRMED').length;
                const pendingQty = items.filter((i: any) => i.status === 'PENDING').length;
                const firstSku = items[0]?.device?.sku;
                const badge = getStatusBadge(t.status);
                const isSelected = selectedTransferId === t.transfer_id;

                return (
                  <tr key={t.transfer_id} className={isSelected ? 'bg-cyan-500/10' : 'hover:bg-white/5'}>
                    <td className="py-2 pr-3 font-mono font-semibold text-cyan-300">{t.transfer_number}</td>
                    <td className="py-2 pr-3">
                      <div className="font-medium">
                        {firstSku ? `${firstSku.brand} ${firstSku.model}` : 'Mixed Products'}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {firstSku?.variant_code || `${dispatchedQty} unit(s)`}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold">{dispatchedQty}</td>
                    <td className="py-2 pr-3 text-right font-semibold text-emerald-400">{confirmedQty}</td>
                    <td className="py-2 pr-3 text-right font-semibold text-amber-300">{pendingQty}</td>
                    <td className="py-2 pr-3 text-[var(--text-muted)]">
                      {t.dispatched_at ? new Date(t.dispatched_at).toLocaleString() : new Date(t.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedTransferId(isSelected ? null : t.transfer_id)}
                        className={isSelected ? 'erp-btn-ghost text-xs py-1 px-2.5' : 'erp-btn-primary text-xs py-1 px-2.5'}
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        {isSelected ? 'Hide Units' : pendingQty > 0 ? 'Verify & Confirm' : 'View Units'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedTransfer && (
        <div className="p-4 rounded-xl bg-[var(--bg-surface-2)] border border-cyan-500/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <strong className="text-cyan-300 font-mono">{selectedTransfer.transfer_number}</strong> —{' '}
              Dispatched: <strong>{selectedTransfer.items?.length || 0}</strong> •{' '}
              Confirmed:{' '}
              <strong className="text-emerald-400">
                {(selectedTransfer.items || []).filter((i: any) => i.status === 'CONFIRMED').length}
              </strong>{' '}
              • Pending:{' '}
              <strong className="text-amber-300">
                {(selectedTransfer.items || []).filter((i: any) => i.status === 'PENDING').length}
              </strong>
            </div>
          </div>

          {selectedTransfer.status !== 'RECEIVED' && (
            <form onSubmit={handleConfirmIdentifiers} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <ScanBarcode className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Scan or enter IMEI / Internal Unit ID(s) separated by space or comma..."
                  className="erp-input pl-9 w-full font-mono text-xs h-9"
                />
              </div>
              <button type="submit" disabled={confirming || !scanInput.trim()} className="erp-btn-primary text-xs px-4 h-9">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {confirming ? 'Verifying...' : 'Confirm Receipt'}
              </button>
            </form>
          )}

          {discrepancyTarget && discrepancyTarget.transferId === selectedTransfer.transfer_id && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center text-xs">
              <span className="text-rose-300 font-medium shrink-0">
                Missing / Discrepancy ({discrepancyTarget.label}):
              </span>
              <input
                value={discrepancyReason}
                onChange={(e) => setDiscrepancyReason(e.target.value)}
                placeholder="Enter reason (e.g. Unit missing from box)..."
                className="erp-input flex-1 text-xs"
              />
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setDiscrepancyTarget(null);
                    setDiscrepancyReason('');
                  }}
                  className="erp-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reportingDiscrepancy || discrepancyReason.trim().length < 3}
                  onClick={handleReportDiscrepancy}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                >
                  {reportingDiscrepancy ? 'Reporting...' : 'Report Discrepancy'}
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-1.5 px-3">Internal Unit ID</th>
                  <th className="py-1.5 px-3">IMEI</th>
                  <th className="py-1.5 px-3">Barcode</th>
                  <th className="py-1.5 px-3">Item Status</th>
                  <th className="py-1.5 px-3">Confirmed At</th>
                  <th className="py-1.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {(selectedTransfer.items || []).map((item: any) => {
                  const unitId = item.device?.serial_number || '—';
                  const imei = item.device?.imeis?.[0]?.imei || '—';
                  const identifier = item.device?.imeis?.[0]?.imei || item.device?.serial_number || item.device?.barcode || '';
                  return (
                    <tr key={item.item_id} className="hover:bg-white/5">
                      <td className="py-1.5 px-3 font-mono text-cyan-300">{unitId}</td>
                      <td className="py-1.5 px-3 font-mono">{imei}</td>
                      <td className="py-1.5 px-3 font-mono text-[var(--text-muted)]">{item.device?.barcode || '—'}</td>
                      <td className="py-1.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            item.status === 'CONFIRMED'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : item.status === 'MISSING'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {item.status === 'CONFIRMED'
                            ? `Received by ${department}`
                            : item.status === 'MISSING'
                            ? `Missing (${item.discrepancy_reason || 'Discrepancy'})`
                            : 'Pending'}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-[var(--text-muted)]">
                        {item.confirmed_at ? new Date(item.confirmed_at).toLocaleString() : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {item.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!identifier) return;
                                try {
                                  await api.post(`/distribution/transfers/${selectedTransfer.transfer_id}/confirm-items`, {
                                    identifiers: [identifier],
                                  });
                                  showToast(`Confirmed unit ${identifier}.`, 'success');
                                  await loadTransfers();
                                  onConfirmed?.();
                                } catch (err) {
                                  showToast(getApiError(err), 'error');
                                }
                              }}
                              className="erp-btn-primary py-0.5 px-2 text-[10px]"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDiscrepancyTarget({
                                  transferId: selectedTransfer.transfer_id,
                                  deviceId: item.device_id,
                                  label: identifier || item.device_id.slice(0, 8),
                                })
                              }
                              className="erp-btn-ghost py-0.5 px-2 text-[10px] text-rose-400 border-rose-500/30"
                            >
                              <AlertTriangle className="w-3 h-3" /> Missing
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
