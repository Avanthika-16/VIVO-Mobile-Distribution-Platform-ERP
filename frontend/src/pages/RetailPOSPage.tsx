import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, CheckCircle2, Printer, RotateCcw, Clock, Download, ShoppingCart, Boxes, Search, Eye, X, Smartphone } from 'lucide-react';
import { Layout } from '../components/Layout';
import { BarcodeScannerPanel } from '../components/BarcodeScannerPanel';
import { RetailReturnsWarrantyPanel } from '../components/RetailReturnsWarrantyPanel';
import { RetailDashboardPanel } from '../components/RetailDashboardPanel';
import { api, downloadFile, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export type RetailTab =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'sales'
  | 'customers'
  | 'invoices'
  | 'shift'
  | 'returns'
  | 'credit'
  | 'reports';

export function RetailPOSPage({ initialTab = 'pos' }: { initialTab?: RetailTab }) {
  const { user, hasPermission } = useAuth();
  const [tab, setTab] = useState<RetailTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [scanning, setScanning] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [cart, setCart] = useState<any[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [custForm, setCustForm] = useState({ name: '', phone: '', email: '', address: '' });
  const [discount, setDiscount] = useState('0');
  const [payMode, setPayMode] = useState<'CASH' | 'UPI' | 'SPLIT'>('CASH');
  const [cashAmount, setCashAmount] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiRef, setUpiRef] = useState('');
  const [lastInvoice, setLastInvoice] = useState<any>(null);

  const [invoices, setInvoices] = useState<any[]>([]);
  const [retailDevices, setRetailDevices] = useState<any[]>([]);
  const [invSearch, setInvSearch] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');
  const [selectedDevice, setSelectedDevice] = useState<any | null>(null);
  const [currentShift, setCurrentShift] = useState<any>(null);
  const [shifts, setShifts] = useState<any[]>([]);
  const [openingCash, setOpeningCash] = useState('2000');
  const [actualCash, setActualCash] = useState('');
  const [returnForm, setReturnForm] = useState({ invoice_number: '', imei: '', fault: '', condition: 'Good' });

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = async () => {
    try {
      const storeBranchParam =
        user?.branch?.type === 'STORE' && user?.branch_id
          ? `&branch_id=${encodeURIComponent(user.branch_id)}`
          : '';
      const [invRes, curShift, allShifts, custRes, devRes] = await Promise.all([
        api.get('/invoices?channel=RETAIL'),
        api.get('/shifts/current').catch(() => ({ data: null })),
        api.get('/shifts').catch(() => ({ data: [] })),
        api.get('/parties?type=CUSTOMER').catch(() => ({ data: [] })),
        api.get(`/devices?department=RETAIL${storeBranchParam}`).catch(() => ({ data: [] })),
      ]);
      setInvoices(invRes.data);
      setCurrentShift(curShift.data);
      setShifts(allShifts.data);
      setCustomers(custRes.data);
      setRetailDevices(devRes.data);
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flash = (m: string) => {
    setMsg(m);
    setErr('');
    setTimeout(() => setMsg(''), 5000);
  };

  const subtotal = cart.reduce((s, c) => s + c.retail_price, 0);
  const total = Math.max(0, subtotal - Number(discount || 0));

  const handleScanCode = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setErr('');
    try {
      const branchQuery = user?.branch_id ? `&branch_id=${encodeURIComponent(user.branch_id)}` : '';
      const res = await api.get(`/devices/lookup?code=${encodeURIComponent(code)}&channel=RETAIL${branchQuery}`);
      const d = res.data;

      if (cart.some((c) => c.device.device_id === d.device.device_id)) {
        setScanFeedback({ type: 'warning', message: 'This device is already in your cart!' });
        return;
      }

      if (!d.availability?.available) {
        const msgText = d.availability?.message || 'This device is currently unavailable.';
        setScanFeedback({ type: 'error', message: msgText });
        return;
      }

      setCart((prev) => [...prev, d]);
      setScanFeedback({
        type: 'success',
        message: `Device successfully added to cart (${d.device.sku.brand} ${d.device.sku.model} — IMEI ${d.matched_imei}).`,
      });
    } catch (e) {
      setScanFeedback({ type: 'error', message: getApiError(e) });
    }
  };

  const handleClearCart = () => {
    if (cart.length === 0) return;
    if (window.confirm(`Clear all ${cart.length} scanned device(s) from the retail cart?`)) {
      setCart([]);
      setScanFeedback(null);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setErr('');
    try {
      const payments: Array<{ method: 'CASH' | 'UPI'; amount: number; external_ref: string }> = [];
      const ts = Date.now();
      if (payMode === 'CASH') {
        payments.push({ method: 'CASH', amount: total, external_ref: `CASH-${ts}` });
      } else if (payMode === 'UPI') {
        payments.push({ method: 'UPI', amount: total, external_ref: upiRef.trim() || `UPI-${ts}` });
      } else {
        const cAmt = Number(cashAmount || 0);
        const uAmt = Number(upiAmount || 0);
        if (cAmt > 0) payments.push({ method: 'CASH', amount: cAmt, external_ref: `CASH-${ts}` });
        if (uAmt > 0) payments.push({ method: 'UPI', amount: uAmt, external_ref: upiRef.trim() || `UPI-${ts}` });
      }

      const idempKey = `pos-${cart.map((c) => c.device.device_id).join('-')}-${ts}`;
      const res = await api.post(
        '/pos/checkout',
        {
          imeis: cart.map((c) => c.matched_imei),
          party_id: selectedPartyId || undefined,
          customer_name: customerName || undefined,
          customer_phone: customerPhone || undefined,
          discount: Number(discount || 0),
          payments,
        },
        { headers: { 'Idempotency-Key': idempKey } }
      );

      setLastInvoice(res.data.invoice);
      setCart([]);
      setSelectedPartyId('');
      setCustomerName('');
      setCustomerPhone('');
      setDiscount('0');
      setCashAmount('');
      setUpiAmount('');
      setUpiRef('');
      setScanFeedback(null);
      flash(`Sale completed! Invoice ${res.data.invoice.invoice_number} generated.`);
      loadData();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleOpenShift = async () => {
    try {
      await api.post('/shifts/open', { opening_cash: Number(openingCash || 0) });
      flash('Shift opened.');
      loadData();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleCloseShift = async () => {
    if (!currentShift) return;
    try {
      const res = await api.post(`/shifts/${currentShift.shift_id}/close`, {
        actual_cash: Number(actualCash || 0),
      });
      setActualCash('');
      flash(`Shift closed. Cash variance: ${formatINR(res.data.variance)}`);
      loadData();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/returns', returnForm);
      setReturnForm({ invoice_number: '', imei: '', fault: '', condition: 'Good' });
      flash('Return claim registered and device placed ON_HOLD for inspection.');
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/parties', { type: 'CUSTOMER', ...custForm });
      setCustForm({ name: '', phone: '', email: '', address: '' });
      flash('Customer added.');
      loadData();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const retailRevenue = invoices.reduce((s, i) => s + Number(i.total || 0), 0);
  const unpaidRetail = invoices.filter((i) => i.status !== 'PAID');

  const invStats = useMemo(() => {
    let available = 0;
    let sold = 0;
    let reserved = 0;
    let damaged = 0;
    for (const d of retailDevices) {
      if (d.state === 'AVAILABLE') available++;
      else if (d.state === 'SOLD') sold++;
      else if (d.state === 'RESERVED') reserved++;
      else if (d.state === 'ON_HOLD') damaged++;
    }
    return { total: retailDevices.length, available, sold, reserved, damaged };
  }, [retailDevices]);

  const productStockSummary = useMemo(() => {
    const map = new Map<string, { sku: any; available: number; sold: number; reserved: number; damaged: number; total: number }>();
    for (const d of retailDevices) {
      if (!d.sku) continue;
      const cur = map.get(d.sku_id) || { sku: d.sku, available: 0, sold: 0, reserved: 0, damaged: 0, total: 0 };
      cur.total++;
      if (d.state === 'AVAILABLE') cur.available++;
      else if (d.state === 'SOLD') cur.sold++;
      else if (d.state === 'RESERVED') cur.reserved++;
      else if (d.state === 'ON_HOLD') cur.damaged++;
      map.set(d.sku_id, cur);
    }
    return Array.from(map.values());
  }, [retailDevices]);

  const filteredRetailDevices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return retailDevices.filter((d) => {
      if (invStatusFilter !== 'ALL' && d.state !== invStatusFilter) return false;
      if (!q) return true;
      return (
        d.sku?.model?.toLowerCase().includes(q) ||
        d.sku?.brand?.toLowerCase().includes(q) ||
        d.sku?.variant_code?.toLowerCase().includes(q) ||
        d.serial_number?.toLowerCase().includes(q) ||
        d.barcode?.toLowerCase().includes(q) ||
        d.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [retailDevices, invSearch, invStatusFilter]);

  const getRetailStatusMeta = (state: string) => {
    switch (state) {
      case 'AVAILABLE':
        return { label: 'Available', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'SOLD':
        return { label: 'Sold', cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' };
      case 'RESERVED':
        return { label: 'Reserved', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
      case 'ON_HOLD':
        return { label: 'Damaged / Hold', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
      default:
        return { label: state, cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
    }
  };

  return (
    <Layout title="Retail Management & POS" breadcrumb={['Retail Management', tab]}>
      {msg && <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">{msg}</div>}
      {err && <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">{err}</div>}

      {tab === 'dashboard' && <RetailDashboardPanel />}

      {tab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <BarcodeScannerPanel
              scanning={scanning}
              onToggleScanning={setScanning}
              onScan={handleScanCode}
              feedback={scanFeedback}
              placeholder="Scan phone box Code 128 barcode or enter IMEI manually..."
            />

            <div className="erp-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-cyan-400" />
                  Live Retail Cart — Scanned Devices: <span className="text-cyan-400">{cart.length}</span>
                </h3>
                {cart.length > 0 && (
                  <button type="button" onClick={handleClearCart} className="erp-btn-ghost text-rose-400 border-rose-500/30 py-1 px-2.5 text-xs">
                    Clear Cart
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="py-12 text-center text-[var(--text-muted)] text-xs">
                  Click <strong>Start Scanning</strong> and scan a Vivo phone box barcode or enter an IMEI to add it to the cart.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                      <tr>
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Product & Model</th>
                        <th className="py-2 pr-3">IMEI / Serial</th>
                        <th className="py-2 pr-3 text-right">Qty</th>
                        <th className="py-2 pr-3 text-right">Unit Price</th>
                        <th className="py-2 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {cart.map((c, idx) => (
                        <tr key={c.device.device_id} className="hover:bg-white/5">
                          <td className="py-2.5 pr-3 font-mono text-[var(--text-muted)]">{idx + 1}</td>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold">{c.device.sku.brand} {c.device.sku.model}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {c.device.sku.variant_code} • {c.device.sku.ram}/{c.device.sku.storage} • {c.device.sku.colour}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            <div className="text-cyan-300">{c.device.imeis.map((i: any) => i.imei).join(' / ')}</div>
                            {c.device.serial_number && <div className="text-[10px] text-[var(--text-muted)]">SN: {c.device.serial_number}</div>}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-semibold">1</td>
                          <td className="py-2.5 pr-3 text-right font-semibold">{formatINR(c.retail_price)}</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setCart(cart.filter((x) => x.device.device_id !== c.device.device_id))}
                              className="text-rose-400 hover:text-rose-300 p-1"
                              title="Remove device"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {lastInvoice && (
              <div className="erp-card p-5 border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" /> Invoice Generated: {lastInvoice.invoice_number}
                  </div>
                  <div className="text-xs text-emerald-200/80 mt-1">Total Paid: {formatINR(lastInvoice.total)} • Balance: ₹0.00</div>
                </div>
                <button
                  onClick={() => downloadFile(`/invoices/${lastInvoice.invoice_id}/pdf`, `${lastInvoice.invoice_number}.pdf`)}
                  className="erp-btn-primary text-xs"
                >
                  <Printer className="w-4 h-4" /> Download PDF Receipt
                </button>
              </div>
            )}
          </div>

          {/* Payment Panel */}
          <div className="erp-card p-5 space-y-4 h-fit">
            <h3 className="font-bold text-sm">Customer & Payment</h3>
            <div className="space-y-2">
              <select
                value={selectedPartyId}
                onChange={(e) => setSelectedPartyId(e.target.value)}
                className="erp-input w-full text-xs"
              >
                <option value="">Walk-in / New Customer</option>
                {customers.map((c) => (
                  <option key={c.party_id} value={c.party_id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
              {!selectedPartyId && (
                <>
                  <input placeholder="Customer Name (optional)" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="erp-input w-full text-xs" />
                  <input placeholder="Customer Phone (optional)" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="erp-input w-full text-xs" />
                </>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Devices in Cart</span><span className="font-semibold">{cart.length}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Subtotal</span><span>{formatINR(subtotal)}</span></div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)]">Discount (₹)</span>
                <input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="erp-input w-24 py-1 text-right text-xs" />
              </div>
              <div className="flex justify-between font-bold text-base text-cyan-300 pt-2 border-t border-[var(--border-subtle)]">
                <span>Total Payable</span><span>{formatINR(total)}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['CASH', 'UPI', 'SPLIT'] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPayMode(m)}
                  className={`py-2 rounded-xl text-xs font-bold border transition ${
                    payMode === m
                      ? 'bg-gradient-to-r from-indigo-600 to-cyan-500 text-white border-transparent'
                      : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {payMode === 'SPLIT' && (
              <div className="grid grid-cols-2 gap-2">
                <input type="number" placeholder="Cash ₹" value={cashAmount} onChange={(e) => setCashAmount(e.target.value)} className="erp-input text-xs" />
                <input type="number" placeholder="UPI ₹" value={upiAmount} onChange={(e) => setUpiAmount(e.target.value)} className="erp-input text-xs" />
              </div>
            )}

            {(payMode === 'UPI' || payMode === 'SPLIT') && (
              <input placeholder="UPI Reference / UTR No." value={upiRef} onChange={(e) => setUpiRef(e.target.value)} className="erp-input w-full text-xs" />
            )}

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleCheckout}
              className="erp-btn-primary w-full py-3 text-sm"
            >
              Confirm Sale & Issue Invoice
            </button>
          </div>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="space-y-4">
          {/* Store Inventory KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Store Allocated</div>
              <div className="text-xl font-bold">{invStats.total}</div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Available</div>
              <div className="text-xl font-bold text-emerald-400">{invStats.available}</div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Sold</div>
              <div className="text-xl font-bold text-indigo-400">{invStats.sold}</div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Reserved</div>
              <div className="text-xl font-bold text-amber-400">{invStats.reserved}</div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Damaged / Hold</div>
              <div className="text-xl font-bold text-rose-400">{invStats.damaged}</div>
            </div>
          </div>

          {/* Product-Level Stock Summary */}
          <div className="erp-card p-4 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Boxes className="w-4 h-4 text-cyan-400" />
              Retail Store Stock by Product ({productStockSummary.length})
            </h3>
            {productStockSummary.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                No stock has been allocated or transferred to this retail store yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-2 pr-3">Product Name</th>
                      <th className="py-2 pr-3">Product Code</th>
                      <th className="py-2 pr-3 text-right">Available Qty</th>
                      <th className="py-2 pr-3 text-right">Sold Qty</th>
                      <th className="py-2 pr-3 text-right">Reserved</th>
                      <th className="py-2 text-right">Damaged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {productStockSummary.map((row) => (
                      <tr key={row.sku.sku_id} className="hover:bg-white/5">
                        <td className="py-2 pr-3 font-medium">
                          {row.sku.brand} {row.sku.model} ({row.sku.ram}/{row.sku.storage} • {row.sku.colour})
                        </td>
                        <td className="py-2 pr-3 font-mono text-cyan-400">{row.sku.variant_code}</td>
                        <td className="py-2 pr-3 text-right font-semibold text-emerald-400">{row.available}</td>
                        <td className="py-2 pr-3 text-right font-semibold text-indigo-400">{row.sold}</td>
                        <td className="py-2 pr-3 text-right text-amber-400">{row.reserved}</td>
                        <td className="py-2 text-right text-rose-400">{row.damaged}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Individual Device & IMEI Inventory */}
          <div className="erp-card p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-purple-400" />
                Individual Devices & IMEIs ({filteredRetailDevices.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder="Search model, code, IMEI, serial..."
                    className="erp-input pl-8 text-xs w-60"
                  />
                </div>
                <select
                  value={invStatusFilter}
                  onChange={(e) => setInvStatusFilter(e.target.value)}
                  className="erp-input text-xs"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="AVAILABLE">Available</option>
                  <option value="SOLD">Sold</option>
                  <option value="RESERVED">Reserved</option>
                  <option value="ON_HOLD">Damaged / On Hold</option>
                </select>
              </div>
            </div>

            {filteredRetailDevices.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                No retail devices match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">IMEI / Serial</th>
                      <th className="py-2 pr-3">Store Branch</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredRetailDevices.map((d) => {
                      const st = getRetailStatusMeta(d.state);
                      return (
                        <tr key={d.device_id} className="hover:bg-white/5">
                          <td className="py-2.5 pr-3 font-medium">
                            {d.sku?.brand} {d.sku?.model}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-cyan-400">
                            {d.sku?.variant_code}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            <div>{d.imeis?.map((i: any) => i.imei).join(' / ') || '—'}</div>
                            {d.serial_number && (
                              <div className="text-[10px] text-[var(--text-muted)]">SN: {d.serial_number}</div>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                            {d.branch?.name} ({d.branch?.code})
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.cls}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedDevice(d)}
                              className="erp-btn-ghost py-1 px-2 text-xs text-cyan-400 inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selectedDevice && (
            <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
              <div className="erp-card w-full max-w-md p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-cyan-400" />
                    Device Details
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedDevice(null)}
                    className="text-[var(--text-muted)] hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs bg-[var(--bg-surface-2)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Product</div>
                    <div className="font-semibold">{selectedDevice.sku?.brand} {selectedDevice.sku?.model}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Product Code</div>
                    <div className="font-mono text-cyan-400">{selectedDevice.sku?.variant_code}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Specs</div>
                    <div>{selectedDevice.sku?.ram} / {selectedDevice.sku?.storage} • {selectedDevice.sku?.colour}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Status</div>
                    <div className="font-semibold">{getRetailStatusMeta(selectedDevice.state).label}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-[10px] text-[var(--text-muted)]">IMEI(s)</div>
                    <div className="font-mono text-cyan-300">
                      {selectedDevice.imeis?.map((i: any) => `Slot ${i.slot_no}: ${i.imei}`).join(' | ') || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Serial Number</div>
                    <div className="font-mono">{selectedDevice.serial_number || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Barcode</div>
                    <div className="font-mono">{selectedDevice.barcode || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Store Branch</div>
                    <div>{selectedDevice.branch?.name} ({selectedDevice.branch?.code})</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Department</div>
                    <div>{selectedDevice.current_department}</div>
                  </div>
                  {selectedDevice.hold_reason && (
                    <div className="col-span-2 text-rose-400">
                      <div className="text-[10px] text-[var(--text-muted)]">Hold / Damage Reason</div>
                      <div>{selectedDevice.hold_reason}</div>
                    </div>
                  )}
                </div>
                <div className="flex justify-end">
                  <button type="button" onClick={() => setSelectedDevice(null)} className="erp-btn-primary text-xs">
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {(tab === 'invoices' || tab === 'sales') && (
        <div className="erp-card p-5 space-y-3">
          <h3 className="font-bold text-sm">Retail Invoices & Receipt Reprints</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                <tr>
                  <th className="py-2 pr-3">Invoice No</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {invoices.map((inv) => (
                  <tr key={inv.invoice_id} className="hover:bg-white/5">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-cyan-400">{inv.invoice_number}</td>
                    <td className="py-2.5 pr-3 text-[var(--text-muted)]">{new Date(inv.created_at).toLocaleDateString()}</td>
                    <td className="py-2.5 pr-3">{inv.party?.name}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold">{formatINR(inv.total)}</td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold">
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => downloadFile(`/invoices/${inv.invoice_id}/pdf`, `${inv.invoice_number}.pdf`)}
                        className="erp-btn-ghost py-1 px-2.5 text-xs inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'shift' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="erp-card p-5 space-y-4">
            <h3 className="font-bold text-sm flex items-center gap-2"><Clock className="w-4 h-4 text-cyan-400" /> Current Shift</h3>
            {!currentShift ? (
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-muted)]">No active shift. Open your daily shift before counting cash.</p>
                <input type="number" placeholder="Opening Cash ₹" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} className="erp-input w-full text-xs" />
                <button onClick={handleOpenShift} className="erp-btn-primary w-full text-xs">Open Shift</button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs space-y-1">
                  <div><strong className="text-cyan-400">Opened:</strong> {new Date(currentShift.opened_at).toLocaleString()}</div>
                  <div><strong className="text-cyan-400">Opening Cash:</strong> {formatINR(currentShift.opening_cash)}</div>
                  <div><strong className="text-cyan-400">Payments Recorded:</strong> {currentShift.payments?.length || 0}</div>
                </div>
                <input type="number" placeholder="Actual Counted Cash in Drawer ₹" value={actualCash} onChange={(e) => setActualCash(e.target.value)} className="erp-input w-full text-xs" />
                <button onClick={handleCloseShift} className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold transition">Close Shift & Reconcile</button>
              </div>
            )}
          </div>

          <div className="erp-card p-5">
            <h3 className="font-bold text-sm mb-3">Shift History</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                  <tr><th className="py-2 pr-3">Opened</th><th className="py-2 pr-3 text-right">Expected Cash</th><th className="py-2 pr-3 text-right">Actual</th><th className="py-2 text-right">Variance</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {shifts.map((s) => (
                    <tr key={s.shift_id} className="hover:bg-white/5">
                      <td className="py-2 pr-3">{new Date(s.opened_at).toLocaleString()}</td>
                      <td className="py-2 pr-3 text-right">{s.expected_cash != null ? formatINR(s.expected_cash) : '—'}</td>
                      <td className="py-2 pr-3 text-right">{s.actual_cash != null ? formatINR(s.actual_cash) : 'OPEN'}</td>
                      <td className={`py-2 text-right font-semibold ${Number(s.variance) < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {s.variance != null ? formatINR(s.variance) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'returns' && <RetailReturnsWarrantyPanel onDataChange={loadData} />}
      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddCustomer} className="erp-card p-5 space-y-3 h-fit">
            <h3 className="font-bold text-sm">Add Retail Customer</h3>
            <input required placeholder="Customer Name" value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} className="erp-input w-full text-xs" />
            <input required placeholder="Phone Number" value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} className="erp-input w-full text-xs" />
            <input type="email" placeholder="Email (optional)" value={custForm.email} onChange={(e) => setCustForm({ ...custForm, email: e.target.value })} className="erp-input w-full text-xs" />
            <input placeholder="Address (optional)" value={custForm.address} onChange={(e) => setCustForm({ ...custForm, address: e.target.value })} className="erp-input w-full text-xs" />
            <button className="erp-btn-primary w-full text-xs">Save Customer</button>
          </form>
          <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
            <h3 className="font-bold text-sm mb-3">Customer Directory ({customers.length})</h3>
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Phone</th><th className="py-2 pr-3">Email</th><th className="py-2">Address</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {customers.map((c) => (
                  <tr key={c.party_id}>
                    <td className="py-2 pr-3 font-medium">{c.name}</td>
                    <td className="py-2 pr-3 font-mono">{c.phone}</td>
                    <td className="py-2 pr-3">{c.email || '—'}</td>
                    <td className="py-2">{c.address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'credit' && (
        <div className="erp-card p-5 space-y-3">
          <h3 className="font-bold text-sm">Customer Credit & Unpaid Invoices ({unpaidRetail.length})</h3>
          {unpaidRetail.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)] py-6">All retail invoices are fully paid.</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="py-2 pr-3">Invoice</th><th className="py-2 pr-3">Customer</th><th className="py-2 pr-3">Total</th><th className="py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {unpaidRetail.map((inv) => (
                  <tr key={inv.invoice_id}>
                    <td className="py-2 pr-3 font-mono">{inv.invoice_number}</td>
                    <td className="py-2 pr-3">{inv.party?.name}</td>
                    <td className="py-2 pr-3">{formatINR(inv.total)}</td>
                    <td className="py-2">{inv.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="erp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Retail Sales Summary</h3>
            <button onClick={() => downloadFile('/reports/export/sales', 'vivo-retail-sales.csv')} className="erp-btn-ghost text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" /> Export Sales CSV
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[var(--text-muted)]">Total Invoices</div>
              <div className="text-xl font-bold">{invoices.length}</div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[var(--text-muted)]">Gross Retail Revenue</div>
              <div className="text-xl font-bold text-emerald-400">{formatINR(retailRevenue)}</div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[var(--text-muted)]">Shifts Recorded</div>
              <div className="text-xl font-bold">{shifts.length}</div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
