import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Check,
  X,
  Truck,
  Download,
  ShoppingCart,
  Trash2,
  CheckCircle2,
  Sparkles,
  UserCheck,
  Warehouse as WarehouseIcon,
  TrendingUp,
  ScanSearch,
  Clock,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Layout } from '../components/Layout';
import { BarcodeScannerPanel } from '../components/BarcodeScannerPanel';
import { api, downloadFile, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export type WholesaleTab =
  | 'dashboard'
  | 'products'
  | 'dealers'
  | 'orders'
  | 'purchases'
  | 'inventory'
  | 'imei'
  | 'dispatch'
  | 'invoices'
  | 'payments'
  | 'receivables';

export function WholesaleDeskPage({ initialTab = 'orders' }: { initialTab?: WholesaleTab }) {
  const { user, hasPermission } = useAuth();
  const [tab, setTab] = useState<WholesaleTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [dealers, setDealers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [receivables, setReceivables] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [wholesaleImeis, setWholesaleImeis] = useState<any[]>([]);
  const [inventorySummary, setInventorySummary] = useState<Array<{ sku_id: string; branch_id: string; state: string; count: number }>>([]);
  const [imeiSearch, setImeiSearch] = useState('');
  const [selectedTrackedImei, setSelectedTrackedImei] = useState<any>(null);

  // Scan-to-Cart Wholesale State
  const [scanDealerId, setScanDealerId] = useState('');
  const [scanBranchId, setScanBranchId] = useState('');
  const [scanOrderId, setScanOrderId] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [cart, setCart] = useState<any[]>([]);
  const [cartDiscount, setCartDiscount] = useState('0');
  const [cartNotes, setCartNotes] = useState('');
  const [lastWholesaleInvoice, setLastWholesaleInvoice] = useState<any>(null);

  // Dealer Profile Drawer/Panel
  const [selectedDealerProfile, setSelectedDealerProfile] = useState<any>(null);
  const [customPriceForm, setCustomPriceForm] = useState({ sku_id: '', price: '' });

  // Inventory Filter
  const [invView, setInvView] = useState<'WAREHOUSE' | 'DEALER'>('WAREHOUSE');
  const [invSearch, setInvSearch] = useState('');

  // Forms
  const [poForm, setPoForm] = useState({ supplier_id: '', branch_id: '', sku_id: '', qty: '10', unit_cost: '', notes: '' });
  const [dealerForm, setDealerForm] = useState({ name: '', phone: '', gstin: '', credit_limit: '100000', payment_terms_days: '15' });
  const [orderForm, setOrderForm] = useState({ party_id: '', branch_id: '', sku_id: '', qty: '1', notes: '' });
  const [payForm, setPayForm] = useState({ party_id: '', method: 'UPI', amount: '', external_ref: '', notes: '' });
  const [imeiPrompt, setImeiPrompt] = useState<{ orderId: string; lineId: string; mode: 'reserve' | 'dispatch'; imeis: string } | null>(null);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = async () => {
    try {
      const [d, b, s, o, p, r, inv, dev, po, sup, ana, wImei, invSum] = await Promise.all([
        api.get('/parties?type=DEALER'),
        api.get('/branches'),
        api.get('/skus'),
        api.get('/orders'),
        api.get('/payments?party_type=DEALER'),
        api.get('/reports/receivables'),
        api.get('/invoices?channel=DEALER').catch(() => ({ data: [] })),
        api.get('/devices').catch(() => ({ data: [] })),
        api.get('/purchase-orders').catch(() => ({ data: [] })),
        api.get('/parties?type=SUPPLIER').catch(() => ({ data: [] })),
        api.get('/wholesale/analytics').catch(() => ({ data: null })),
        api.get('/wholesale/imeis').catch(() => ({ data: [] })),
        api.get('/inventory/summary').catch(() => ({ data: [] })),
      ]);
      setDealers(d.data);
      setBranches(b.data);
      const phoneSkus = s.data.filter((x: any) => !x.is_accessory);
      setSkus(phoneSkus);
      setOrders(o.data);
      setPayments(p.data);
      setReceivables(r.data);
      setInvoices(inv.data);
      setDevices(dev.data);
      setPurchaseOrders(po.data);
      setSuppliers(sup.data);
      setAnalytics(ana.data);
      setWholesaleImeis(wImei.data);
      setInventorySummary(invSum.data || []);

      if (d.data[0]) {
        if (!orderForm.party_id) setOrderForm((f) => ({ ...f, party_id: d.data[0].party_id }));
        if (!payForm.party_id) setPayForm((f) => ({ ...f, party_id: d.data[0].party_id }));
        if (!scanDealerId) setScanDealerId(d.data[0].party_id);
      }
      if (b.data[0]) {
        const wh = b.data.find((x: any) => x.type === 'WAREHOUSE') || b.data[0];
        if (!orderForm.branch_id) setOrderForm((f) => ({ ...f, branch_id: wh.branch_id }));
        if (!poForm.branch_id) setPoForm((f) => ({ ...f, branch_id: wh.branch_id }));
        if (!scanBranchId) setScanBranchId(wh.branch_id);
      }
      if (phoneSkus[0]) {
        if (!orderForm.sku_id) setOrderForm((f) => ({ ...f, sku_id: phoneSkus[0].sku_id }));
        if (!poForm.sku_id) setPoForm((f) => ({ ...f, sku_id: phoneSkus[0].sku_id, unit_cost: String(phoneSkus[0].cost_price || '') }));
        if (!customPriceForm.sku_id) setCustomPriceForm((f) => ({ ...f, sku_id: phoneSkus[0].sku_id }));
      }
      if (sup.data[0] && !poForm.supplier_id) {
        setPoForm((f) => ({ ...f, supplier_id: sup.data[0].party_id }));
      }
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (m: string) => {
    setMsg(m);
    setErr('');
    setTimeout(() => setMsg(''), 5000);
  };

  // Scan-to-Cart Handler
  const selectedOrderObj = useMemo(
    () => orders.find((o) => o.order_id === scanOrderId) || null,
    [orders, scanOrderId]
  );

  const targetOrderQty = useMemo(() => {
    if (!selectedOrderObj) return null;
    return selectedOrderObj.lines.reduce((s: number, l: any) => s + Math.max(0, l.qty - l.dispatched_qty), 0);
  }, [selectedOrderObj]);

  const handleScanCode = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setErr('');
    try {
      const q = new URLSearchParams({ code, channel: 'WHOLESALE' });
      if (scanBranchId) q.set('branch_id', scanBranchId);
      if (scanDealerId) q.set('party_id', scanDealerId);
      const res = await api.get(`/devices/lookup?${q.toString()}`);
      const d = res.data;

      if (cart.some((c) => c.device.device_id === d.device.device_id)) {
        setScanFeedback({ type: 'warning', message: 'This device is already in your cart!' });
        return;
      }

      if (!d.availability?.available) {
        setScanFeedback({ type: 'error', message: d.availability?.message || 'This device is currently unavailable.' });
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

  const cartSubtotal = useMemo(() => cart.reduce((s, c) => s + Number(c.wholesale_price || 0), 0), [cart]);
  const cartTotal = Math.max(0, cartSubtotal - Number(cartDiscount || 0));

  const handleClearCart = () => {
    if (cart.length === 0) return;
    if (window.confirm(`Clear all ${cart.length} scanned device(s) from the wholesale cart?`)) {
      setCart([]);
      setScanFeedback(null);
    }
  };

  const handleWholesaleCartCheckout = async () => {
    if (cart.length === 0 || !scanDealerId || !scanBranchId) return;
    setErr('');
    try {
      const ts = Date.now();
      const idempKey = `whl-${scanDealerId}-${cart.map((c) => c.device.device_id).join('-')}-${ts}`;
      const res = await api.post(
        '/wholesale/checkout',
        {
          party_id: scanDealerId,
          branch_id: scanBranchId,
          order_id: scanOrderId || undefined,
          imeis: cart.map((c) => c.matched_imei),
          discount: Number(cartDiscount || 0),
          notes: cartNotes || undefined,
        },
        { headers: { 'Idempotency-Key': idempKey } }
      );
      setLastWholesaleInvoice(res.data.invoice);
      setCart([]);
      setCartDiscount('0');
      setCartNotes('');
      setScanOrderId('');
      setScanFeedback(null);
      flash(
        `Wholesale dispatch complete! Invoice ${res.data.invoice.invoice_number} generated for ${res.data.invoice.party.name}.`
      );
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const openDealerProfile = async (partyId: string) => {
    try {
      const { data } = await api.get(`/dealers/${partyId}/profile`);
      setSelectedDealerProfile(data);
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleSetDealerPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDealerProfile) return;
    try {
      await api.post(`/dealers/${selectedDealerProfile.dealer.party_id}/prices`, {
        sku_id: customPriceForm.sku_id,
        price: Number(customPriceForm.price),
      });
      setCustomPriceForm((f) => ({ ...f, price: '' }));
      flash('Dealer-specific SKU price saved.');
      await openDealerProfile(selectedDealerProfile.dealer.party_id);
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleCreateDealer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/parties', {
        type: 'DEALER',
        name: dealerForm.name,
        phone: dealerForm.phone,
        gstin: dealerForm.gstin || undefined,
        credit_limit: Number(dealerForm.credit_limit),
        payment_terms_days: Number(dealerForm.payment_terms_days),
      });
      setDealerForm({ name: '', phone: '', gstin: '', credit_limit: '100000', payment_terms_days: '15' });
      flash('Dealer account created.');
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/orders', {
        party_id: orderForm.party_id,
        branch_id: orderForm.branch_id,
        notes: orderForm.notes || undefined,
        lines: [{ sku_id: orderForm.sku_id, qty: Number(orderForm.qty) }],
      });
      const warn = res.data.credit_check?.exceeds_credit
        ? ' (Credit limit exceeded — sent for MANAGEMENT approval!)'
        : '';
      flash(`Order ${res.data.order_number} created as ${res.data.status}${warn}`);
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleAutoAllocate = async (orderId: string, lineId: string) => {
    try {
      const res = await api.post(`/orders/${orderId}/auto-allocate`, { line_id: lineId });
      flash(`Auto-allocated ${res.data.length} unique available IMEI(s) from warehouse.`);
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleOrderAction = async () => {
    if (!imeiPrompt) return;
    const imeiList = imeiPrompt.imeis.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    if (imeiList.length === 0) return;
    try {
      if (imeiPrompt.mode === 'reserve') {
        await api.post(`/orders/${imeiPrompt.orderId}/reserve`, { line_id: imeiPrompt.lineId, imeis: imeiList });
        flash(`Reserved ${imeiList.length} device(s).`);
      } else {
        const res = await api.post(`/orders/${imeiPrompt.orderId}/dispatch`, {
          items: [{ line_id: imeiPrompt.lineId, imeis: imeiList }],
        });
        flash(`Dispatched ${imeiList.length} device(s) to dealer inventory! Invoice ${res.data.invoice.invoice_number} created.`);
      }
      setImeiPrompt(null);
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/payments', {
        ...payForm,
        amount: Number(payForm.amount),
      });
      setPayForm((f) => ({ ...f, amount: '', external_ref: '', notes: '' }));
      flash('Dealer payment recorded.');
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/purchase-orders', {
        supplier_id: poForm.supplier_id,
        branch_id: poForm.branch_id,
        notes: poForm.notes || undefined,
        lines: [{ sku_id: poForm.sku_id, qty: Number(poForm.qty), unit_cost: Number(poForm.unit_cost) }],
      });
      flash('Bulk purchase order issued.');
      loadAll();
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const totalWholesaleRev = analytics?.kpis?.wholesale_revenue ?? invoices.reduce((s, i) => s + Number(i.total || 0), 0);
  const totalOutstanding = analytics?.kpis?.outstanding_payments ?? receivables.reduce((s, r) => s + Number(r.balance || 0), 0);

  const warehouseDevices = useMemo(
    () =>
      devices.filter((d) => {
        if (d.state !== 'AVAILABLE' && d.state !== 'RESERVED') return false;
        if (!invSearch.trim()) return true;
        const q = invSearch.toLowerCase();
        return (
          d.sku?.model?.toLowerCase().includes(q) ||
          d.barcode?.toLowerCase().includes(q) ||
          d.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
        );
      }),
    [devices, invSearch]
  );

  const dealerHeldDevices = useMemo(
    () =>
      devices.filter((d) => {
        if (d.state !== 'AT_DEALER') return false;
        if (!invSearch.trim()) return true;
        const q = invSearch.toLowerCase();
        return (
          d.sku?.model?.toLowerCase().includes(q) ||
          d.dealer?.name?.toLowerCase().includes(q) ||
          d.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
        );
      }),
    [devices, invSearch]
  );

  const visibleTabs: Array<[WholesaleTab, string]> = [
    ['dashboard', 'Dashboard'],
    ...(hasPermission('wholesale_products') || hasPermission('wholesale_desk') ? [['products', 'Catalogue'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_dealers') || hasPermission('wholesale_desk') ? [['dealers', 'Dealers'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_orders') || hasPermission('wholesale_dispatch') || hasPermission('wholesale_desk') ? [['orders', 'Orders & Scan-to-Cart'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_purchases') || hasPermission('wholesale_desk') ? [['purchases', 'Bulk Purchases'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_inventory') || hasPermission('wholesale_desk') ? [['inventory', 'Wholesale Inventory'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_invoices') || hasPermission('wholesale_desk') ? [['invoices', 'Invoices'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_payments') || hasPermission('wholesale_desk') ? [['payments', 'Payments'] as [WholesaleTab, string]] : []),
    ...(hasPermission('wholesale_credit') || hasPermission('wholesale_desk') ? [['receivables', 'Credit & Receivables'] as [WholesaleTab, string]] : []),
  ];

  return (
    <Layout title="Wholesale & Dealer Distribution" breadcrumb={['Wholesale', tab]}>
      {msg && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
          {msg}
        </div>
      )}
      {err && (
        <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
          {err}
        </div>
      )}

      {/* WHOLESALE DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="erp-card p-5">
              <div className="text-xs text-[var(--text-muted)]">Wholesale Revenue</div>
              <div className="text-2xl font-bold text-emerald-400">{formatINR(totalWholesaleRev)}</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">
                Profit: <span className="text-cyan-400">{formatINR(analytics?.kpis?.wholesale_profit || 0)}</span>
              </div>
            </div>
            <div className="erp-card p-5">
              <div className="text-xs text-[var(--text-muted)]">Wholesale Orders</div>
              <div className="text-2xl font-bold text-cyan-400">{analytics?.kpis?.total_orders ?? orders.length}</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">
                Pending: {analytics?.kpis?.pending_orders ?? 0} • Completed: {analytics?.kpis?.completed_orders ?? 0}
              </div>
            </div>
            <div className="erp-card p-5">
              <div className="text-xs text-[var(--text-muted)]">Devices Distributed / Warehouse</div>
              <div className="text-2xl font-bold">
                {analytics?.kpis?.devices_distributed ?? dealerHeldDevices.length}{' '}
                <span className="text-sm text-[var(--text-muted)]">/ {analytics?.kpis?.available_warehouse_stock ?? warehouseDevices.length}</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">Active Dealers: {dealers.length}</div>
            </div>
            <div className="erp-card p-5">
              <div className="text-xs text-[var(--text-muted)]">Outstanding Dealer Credit</div>
              <div className="text-2xl font-bold text-amber-400">{formatINR(totalOutstanding)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="erp-card p-5 space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                Monthly Wholesale Revenue & Profit
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics?.monthly_series || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#f1f5f9' }} />
                    <Bar dataKey="revenue" name="Revenue" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="profit" name="Profit" fill="#a78bfa" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="erp-card p-5 space-y-3">
              <h3 className="font-bold text-sm">Top-Performing Dealers</h3>
              <div className="space-y-2 text-xs">
                {(analytics?.top_dealers || []).length === 0 ? (
                  <div className="text-[var(--text-muted)] py-8 text-center">No dealer invoices recorded yet.</div>
                ) : (
                  analytics.top_dealers.map((td: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl bg-[var(--bg-surface-2)] flex justify-between items-center">
                      <div>
                        <div className="font-semibold">{td.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{td.units} units distributed</div>
                      </div>
                      <div className="font-bold text-emerald-400">{formatINR(td.revenue)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CATALOGUE */}
      {tab === 'products' && (
        <div className="erp-card p-5 overflow-x-auto">
          <h3 className="font-bold text-sm mb-3">Wholesale Product Catalogue ({skus.length})</h3>
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2 pr-3">Variant Code</th>
                <th className="py-2 pr-3">Model</th>
                <th className="py-2 pr-3">Specs</th>
                <th className="py-2 pr-3">Dealer Tier Price</th>
                <th className="py-2 text-right">Avail Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {skus.map((s) => {
                const dealerRule = s.price_rules?.find((r: any) => r.channel === 'DEALER');
                const liveAvail = inventorySummary
                  .filter((row) => row.sku_id === s.sku_id && row.state === 'AVAILABLE')
                  .reduce((sum, row) => sum + row.count, 0);
                return (
                  <tr key={s.sku_id}>
                    <td className="py-1.5 pr-3 font-mono text-cyan-400">{s.variant_code}</td>
                    <td className="py-1.5 pr-3 font-medium">{s.brand} {s.model}</td>
                    <td className="py-1.5 pr-3">{s.ram}/{s.storage} • {s.colour}</td>
                    <td className="py-1.5 pr-3 font-semibold">{dealerRule ? formatINR(dealerRule.price) : formatINR(s.cost_price)}</td>
                    <td className="py-1.5 text-right font-bold">{liveAvail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ORDERS & SCAN-TO-CART */}
      {(tab === 'orders' || tab === 'dispatch') && (
        <div className="space-y-6">
          {/* LIVE SCAN-TO-CART WHOLESALE BUILDER */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="erp-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] font-semibold">1. Select Dealer</label>
                  <select value={scanDealerId} onChange={(e) => setScanDealerId(e.target.value)} className="erp-input w-full text-xs mt-1">
                    {dealers.map((d) => (
                      <option key={d.party_id} value={d.party_id}>
                        {d.name} (Avail: {formatINR(d.available_credit)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] font-semibold">2. Source Warehouse / Branch</label>
                  <select value={scanBranchId} onChange={(e) => setScanBranchId(e.target.value)} className="erp-input w-full text-xs mt-1">
                    {branches.map((b) => (
                      <option key={b.branch_id} value={b.branch_id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] font-semibold">3. Link Open Order (Optional)</label>
                  <select value={scanOrderId} onChange={(e) => setScanOrderId(e.target.value)} className="erp-input w-full text-xs mt-1">
                    <option value="">Direct Bulk Scan Order</option>
                    {orders
                      .filter((o) => o.party_id === scanDealerId && (o.status === 'CONFIRMED' || o.status === 'PARTIAL_DISPATCHED'))
                      .map((o) => (
                        <option key={o.order_id} value={o.order_id}>
                          {o.order_number}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <BarcodeScannerPanel
                scanning={scanning}
                onToggleScanning={setScanning}
                onScan={handleScanCode}
                feedback={scanFeedback}
                placeholder="Scan phone box Code 128 barcode or enter IMEI manually..."
              />

              {/* LIVE WHOLESALE CART */}
              <div className="erp-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-cyan-400" />
                    Live Wholesale Cart — Scanned Devices:{' '}
                    <span className="text-cyan-400">
                      {cart.length}
                      {targetOrderQty !== null ? ` / ${targetOrderQty}` : ''}
                    </span>
                  </h3>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearCart}
                      className="erp-btn-ghost text-rose-400 border-rose-500/30 py-1 px-2.5 text-xs"
                    >
                      Clear Cart
                    </button>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="py-10 text-center text-[var(--text-muted)] text-xs">
                    Click <strong>Start Scanning</strong> and scan Vivo phone boxes to automatically add individual IMEIs to this wholesale cart.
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
                            <td className="py-2 pr-3 font-mono text-[var(--text-muted)]">{idx + 1}</td>
                            <td className="py-2 pr-3">
                              <div className="font-semibold">{c.device.sku.brand} {c.device.sku.model}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {c.device.sku.variant_code} • {c.device.sku.ram}/{c.device.sku.storage}
                              </div>
                            </td>
                            <td className="py-2 pr-3 font-mono">
                              <div className="text-cyan-300">{c.device.imeis.map((i: any) => i.imei).join(' / ')}</div>
                              {c.device.serial_number && <div className="text-[10px] text-[var(--text-muted)]">SN: {c.device.serial_number}</div>}
                            </td>
                            <td className="py-2 pr-3 text-right font-semibold">1</td>
                            <td className="py-2 pr-3 text-right font-semibold">{formatINR(c.wholesale_price)}</td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                onClick={() => setCart(cart.filter((x) => x.device.device_id !== c.device.device_id))}
                                className="text-rose-400 hover:text-rose-300 p-1"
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

              {lastWholesaleInvoice && (
                <div className="erp-card p-4 border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4" /> Wholesale Invoice Generated: {lastWholesaleInvoice.invoice_number}
                    </div>
                    <div className="text-xs text-emerald-200/80 mt-0.5">
                      Dealer: {lastWholesaleInvoice.party?.name} • Total: {formatINR(lastWholesaleInvoice.total)}
                    </div>
                  </div>
                  <button
                    onClick={() => downloadFile(`/invoices/${lastWholesaleInvoice.invoice_id}/pdf`, `${lastWholesaleInvoice.invoice_number}.pdf`)}
                    className="erp-btn-primary text-xs"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Invoice PDF
                  </button>
                </div>
              )}
            </div>

            {/* WHOLESALE CART SUMMARY */}
            <div className="erp-card p-5 space-y-4 h-fit">
              <h3 className="font-bold text-sm">Wholesale Checkout Summary</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Scanned Devices</span>
                  <span className="font-bold text-cyan-300">{cart.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Subtotal</span>
                  <span>{formatINR(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">Discount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={cartDiscount}
                    onChange={(e) => setCartDiscount(e.target.value)}
                    className="erp-input w-24 py-1 text-right text-xs"
                  />
                </div>
                <div className="flex justify-between font-bold text-base text-cyan-300 pt-2 border-t border-[var(--border-subtle)]">
                  <span>Total Invoice</span>
                  <span>{formatINR(cartTotal)}</span>
                </div>
              </div>
              <input
                placeholder="Order / Dispatch notes (optional)"
                value={cartNotes}
                onChange={(e) => setCartNotes(e.target.value)}
                className="erp-input w-full text-xs"
              />
              <button
                type="button"
                disabled={cart.length === 0 || !scanDealerId}
                onClick={handleWholesaleCartCheckout}
                className="erp-btn-primary w-full py-3 text-xs"
              >
                <Truck className="w-4 h-4" />
                Confirm Dispatch & Generate Invoice
              </button>
            </div>
          </div>

          {/* STANDARD ORDER CREATION */}
          <form onSubmit={handleCreateOrder} className="erp-card p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-[var(--text-muted)]">Dealer</label>
              <select value={orderForm.party_id} onChange={(e) => setOrderForm({ ...orderForm, party_id: e.target.value })} className="erp-input w-full text-xs mt-1">
                {dealers.map((d) => <option key={d.party_id} value={d.party_id}>{d.name} (Avail: {formatINR(d.available_credit)})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">Branch</label>
              <select value={orderForm.branch_id} onChange={(e) => setOrderForm({ ...orderForm, branch_id: e.target.value })} className="erp-input w-full text-xs mt-1">
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.code}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">SKU Model</label>
              <select value={orderForm.sku_id} onChange={(e) => setOrderForm({ ...orderForm, sku_id: e.target.value })} className="erp-input w-full text-xs mt-1">
                {skus.map((s) => <option key={s.sku_id} value={s.sku_id}>{s.model} ({s.ram}/{s.storage})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">Quantity</label>
              <input type="number" min="1" value={orderForm.qty} onChange={(e) => setOrderForm({ ...orderForm, qty: e.target.value })} className="erp-input w-full text-xs mt-1" />
            </div>
            <button className="erp-btn-primary text-xs py-2.5">
              <Plus className="w-4 h-4" /> Create Order
            </button>
          </form>

          {imeiPrompt && (
            <div className="erp-card p-4 border-cyan-500/30 space-y-2">
              <div className="font-bold text-cyan-300 text-xs">
                {imeiPrompt.mode === 'reserve' ? 'Reserve Devices by IMEI' : 'Dispatch Devices by IMEI (Generates Invoice & Transfers to Dealer Stock)'}
              </div>
              <textarea
                rows={2}
                placeholder="Enter comma or newline separated IMEIs..."
                value={imeiPrompt.imeis}
                onChange={(e) => setImeiPrompt({ ...imeiPrompt, imeis: e.target.value })}
                className="erp-input w-full text-xs font-mono"
              />
              <div className="flex gap-2">
                <button onClick={handleOrderAction} className="erp-btn-primary text-xs py-1.5 px-4">Confirm {imeiPrompt.mode}</button>
                <button onClick={() => setImeiPrompt(null)} className="erp-btn-ghost text-xs py-1.5 px-4">Cancel</button>
              </div>
            </div>
          )}

          <div className="erp-card p-5 space-y-4">
            <h3 className="font-bold text-sm">Wholesale Orders ({orders.length})</h3>
            {orders.length === 0 && <p className="text-xs text-[var(--text-muted)]">No wholesale orders yet.</p>}
            {orders.map((o) => (
              <div key={o.order_id} className="border border-[var(--border-subtle)] rounded-xl p-4 space-y-3 bg-[var(--bg-surface-2)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-cyan-400">{o.order_number}</span>
                    <span className="ml-2 font-semibold text-sm">{o.party?.name}</span>
                    <span className="ml-2 px-2 py-0.5 rounded bg-white/10 text-[11px] font-semibold">{o.status}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{formatINR(o.total_amount)}</span>
                    {o.status === 'PENDING_APPROVAL' && user?.role === 'MANAGEMENT' && (
                      <button onClick={async () => { await api.post(`/orders/${o.order_id}/approve`); flash('Order approved.'); loadAll(); }} className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs inline-flex items-center gap-1"><Check className="w-3 h-3" /> Approve</button>
                    )}
                    {o.status !== 'CANCELLED' && o.status !== 'DISPATCHED' && (
                      <button onClick={async () => { await api.post(`/orders/${o.order_id}/cancel`); flash('Order cancelled & reservations released.'); loadAll(); }} className="erp-btn-ghost text-rose-400 border-rose-500/30 py-1 px-2.5 text-xs"><X className="w-3 h-3" /> Cancel</button>
                    )}
                  </div>
                </div>
                <table className="w-full text-xs">
                  <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                    <tr><th className="p-2 text-left">SKU</th><th className="p-2 text-right">Agreed Price</th><th className="p-2 text-right">Ordered</th><th className="p-2 text-right">Dispatched</th><th className="p-2 text-right">Reserved</th><th className="p-2 text-right">Actions</th></tr>
                  </thead>
                  <tbody>
                    {o.lines.map((l: any) => (
                      <React.Fragment key={l.line_id}>
                        <tr className="border-t border-[var(--border-subtle)]">
                          <td className="p-2 font-medium">{l.sku?.model} ({l.sku?.ram}/{l.sku?.storage})</td>
                          <td className="p-2 text-right">{formatINR(l.agreed_price)}</td>
                          <td className="p-2 text-right">{l.qty}</td>
                          <td className="p-2 text-right font-semibold text-emerald-400">{l.dispatched_qty}</td>
                          <td className="p-2 text-right text-amber-400">{l.reservations?.length || 0}</td>
                          <td className="p-2 text-right space-x-1.5">
                            {(o.status === 'CONFIRMED' || o.status === 'PARTIAL_DISPATCHED') && l.dispatched_qty < l.qty && (
                              <>
                                <button onClick={() => handleAutoAllocate(o.order_id, l.line_id)} className="erp-btn-ghost py-1 px-2 text-xs text-purple-300 border-purple-500/30">
                                  <Sparkles className="w-3 h-3" /> Auto-Allocate
                                </button>
                                <button onClick={() => setImeiPrompt({ orderId: o.order_id, lineId: l.line_id, mode: 'reserve', imeis: '' })} className="erp-btn-ghost py-1 px-2 text-xs text-amber-300">
                                  Reserve
                                </button>
                                <button
                                  onClick={() => setImeiPrompt({ orderId: o.order_id, lineId: l.line_id, mode: 'dispatch', imeis: l.reservations?.map((r: any) => r.device?.imeis?.[0]?.imei).filter(Boolean).join(', ') || '' })}
                                  className="erp-btn-primary py-1 px-2.5 text-xs"
                                >
                                  <Truck className="w-3 h-3" /> Dispatch
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                        {((l.dispatch_lines?.length || 0) > 0 || (l.reservations?.length || 0) > 0) && (
                          <tr>
                            <td colSpan={6} className="px-2 pb-2 pt-0.5">
                              <div className="flex flex-wrap gap-1.5 text-[11px]">
                                {l.dispatch_lines?.map((dl: any) => (
                                  <span key={dl.dispatch_id} className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono">
                                    DISPATCHED: {dl.device?.imeis?.[0]?.imei}
                                    {dl.invoice_lines?.[0]?.invoice?.invoice_number ? ` (${dl.invoice_lines[0].invoice.invoice_number})` : ''}
                                  </span>
                                ))}
                                {l.reservations?.map((r: any) => (
                                  <span key={r.reservation_id} className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono">
                                    RESERVED: {r.device?.imeis?.[0]?.imei}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DEALERS */}
      {tab === 'dealers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleCreateDealer} className="erp-card p-5 space-y-3 h-fit">
              <h3 className="font-bold text-sm">Add Dealer Account</h3>
              <input required placeholder="Dealer Name" value={dealerForm.name} onChange={(e) => setDealerForm({ ...dealerForm, name: e.target.value })} className="erp-input w-full text-xs" />
              <input required placeholder="Phone" value={dealerForm.phone} onChange={(e) => setDealerForm({ ...dealerForm, phone: e.target.value })} className="erp-input w-full text-xs" />
              <input placeholder="GSTIN" value={dealerForm.gstin} onChange={(e) => setDealerForm({ ...dealerForm, gstin: e.target.value })} className="erp-input w-full text-xs" />
              <input required type="number" placeholder="Credit Limit ₹" value={dealerForm.credit_limit} onChange={(e) => setDealerForm({ ...dealerForm, credit_limit: e.target.value })} className="erp-input w-full text-xs" />
              <input required type="number" placeholder="Payment Terms (Days)" value={dealerForm.payment_terms_days} onChange={(e) => setDealerForm({ ...dealerForm, payment_terms_days: e.target.value })} className="erp-input w-full text-xs" />
              <button className="erp-btn-primary w-full text-xs">Create Dealer</button>
            </form>

            <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
              <h3 className="font-bold text-sm mb-3">Dealer Credit & Account Directory ({dealers.length})</h3>
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                  <tr>
                    <th className="py-2 pr-3">Dealer</th>
                    <th className="py-2 pr-3 text-right">Credit Limit</th>
                    <th className="py-2 pr-3 text-right">Outstanding</th>
                    <th className="py-2 pr-3 text-right">Available</th>
                    <th className="py-2 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {dealers.map((d) => (
                    <tr key={d.party_id} className="hover:bg-white/5">
                      <td className="py-2.5 pr-3 font-medium">
                        {d.name}
                        <div className="text-[11px] text-[var(--text-muted)]">{d.phone}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right">{formatINR(d.credit_limit)}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-400 font-semibold">{formatINR(d.outstanding_balance)}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-400 font-semibold">{formatINR(d.available_credit)}</td>
                      <td className="py-2.5 text-right">
                        <button onClick={() => openDealerProfile(d.party_id)} className="erp-btn-ghost py-1 px-2.5 text-xs">
                          <UserCheck className="w-3.5 h-3.5" /> View Profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedDealerProfile && (
            <div className="erp-card p-5 space-y-4 border-cyan-500/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base text-cyan-300">{selectedDealerProfile.dealer.name} — Buyer Profile</h3>
                  <div className="text-xs text-[var(--text-muted)]">
                    Buyer ID: <span className="font-mono">{selectedDealerProfile.dealer.party_id.slice(0, 8)}</span> • {selectedDealerProfile.dealer.phone}
                    {selectedDealerProfile.dealer.address ? ` • ${selectedDealerProfile.dealer.address}` : ''} • GSTIN: {selectedDealerProfile.dealer.gstin || 'N/A'}
                  </div>
                </div>
                <button onClick={() => setSelectedDealerProfile(null)} className="erp-btn-ghost text-xs">Close</button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
                  <div className="text-[var(--text-muted)]">Total Qty Purchased</div>
                  <div className="text-lg font-bold text-purple-300">{selectedDealerProfile.metrics.total_quantity_purchased ?? selectedDealerProfile.metrics.allocated_device_count}</div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
                  <div className="text-[var(--text-muted)]">Total Purchased</div>
                  <div className="text-lg font-bold text-emerald-400">{formatINR(selectedDealerProfile.metrics.total_purchased)}</div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
                  <div className="text-[var(--text-muted)]">Total Paid</div>
                  <div className="text-lg font-bold text-cyan-400">{formatINR(selectedDealerProfile.metrics.total_paid)}</div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
                  <div className="text-[var(--text-muted)]">Outstanding</div>
                  <div className="text-lg font-bold text-rose-400">{formatINR(selectedDealerProfile.metrics.outstanding_balance)}</div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
                  <div className="text-[var(--text-muted)]">Available Credit</div>
                  <div className="text-lg font-bold">{formatINR(selectedDealerProfile.metrics.available_credit)}</div>
                </div>
              </div>

              {selectedDealerProfile.allocated_devices?.length > 0 && (
                <div className="overflow-x-auto pt-2 border-t border-[var(--border-subtle)]">
                  <div className="text-xs font-bold mb-2">Purchased Devices & IMEI History ({selectedDealerProfile.allocated_devices.length})</div>
                  <table className="w-full text-xs text-left">
                    <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                      <tr>
                        <th className="py-1.5 pr-3">IMEI 1</th>
                        <th className="py-1.5 pr-3">Model</th>
                        <th className="py-1.5 pr-3">Order #</th>
                        <th className="py-1.5 pr-3">Invoice #</th>
                        <th className="py-1.5">Dispatched</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {selectedDealerProfile.allocated_devices.slice(0, 30).map((d: any) => (
                        <tr key={d.device_id}>
                          <td className="py-1.5 pr-3 font-mono text-cyan-300">{d.imeis?.[0]?.imei}</td>
                          <td className="py-1.5 pr-3">{d.sku?.brand} {d.sku?.model}</td>
                          <td className="py-1.5 pr-3 font-mono">{d.order_number || '—'}</td>
                          <td className="py-1.5 pr-3 font-mono">{d.invoice_number || '—'}</td>
                          <td className="py-1.5 text-[var(--text-muted)]">{d.dispatched_at ? new Date(d.dispatched_at).toLocaleDateString() : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <form onSubmit={handleSetDealerPrice} className="flex flex-wrap gap-2 items-center pt-2 border-t border-[var(--border-subtle)] text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Set Dealer-Specific Price:</span>
                <select value={customPriceForm.sku_id} onChange={(e) => setCustomPriceForm({ ...customPriceForm, sku_id: e.target.value })} className="erp-input text-xs">
                  {skus.map((s) => <option key={s.sku_id} value={s.sku_id}>{s.model} ({s.ram}/{s.storage})</option>)}
                </select>
                <input required type="number" placeholder="Custom Price ₹" value={customPriceForm.price} onChange={(e) => setCustomPriceForm({ ...customPriceForm, price: e.target.value })} className="erp-input w-36 text-xs" />
                <button className="erp-btn-primary text-xs py-1.5 px-3">Save Price</button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* PAYMENTS */}
      {tab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleRecordPayment} className="erp-card p-5 space-y-3 h-fit">
            <h3 className="font-bold text-sm">Record Dealer Payment / Advance</h3>
            <select value={payForm.party_id} onChange={(e) => setPayForm({ ...payForm, party_id: e.target.value })} className="erp-input w-full text-xs">
              {dealers.map((d) => <option key={d.party_id} value={d.party_id}>{d.name}</option>)}
            </select>
            <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="erp-input w-full text-xs">
              <option value="UPI">UPI</option>
              <option value="CASH">CASH</option>
            </select>
            <input required type="number" placeholder="Amount ₹" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="erp-input w-full text-xs" />
            <input required placeholder="Unique Reference / UTR" value={payForm.external_ref} onChange={(e) => setPayForm({ ...payForm, external_ref: e.target.value })} className="erp-input w-full text-xs" />
            <input placeholder="Notes" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="erp-input w-full text-xs" />
            <button className="erp-btn-primary w-full text-xs">Record Payment</button>
          </form>

          <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
            <h3 className="font-bold text-sm mb-3">Recent Payments</h3>
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                <tr><th className="py-2 pr-3">Ref</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Method</th><th className="py-2 pr-3 text-right">Amount</th><th className="py-2 text-right">Unallocated</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td className="py-2 pr-3 font-mono">{p.external_ref}</td>
                    <td className="py-2 pr-3">{p.party?.name}</td>
                    <td className="py-2 pr-3">{p.method}</td>
                    <td className="py-2 pr-3 text-right font-semibold">{formatINR(p.amount)}</td>
                    <td className="py-2 text-right text-cyan-400">{formatINR(p.unallocated_advance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RECEIVABLES */}
      {tab === 'receivables' && (
        <div className="erp-card p-5 overflow-x-auto">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-sm">Open Dealer Receivables</h3>
            <button onClick={() => downloadFile('/reports/export/receivables', 'receivables.csv')} className="erp-btn-ghost text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
              <tr><th className="py-2 pr-3">Invoice</th><th className="py-2 pr-3">Dealer</th><th className="py-2 pr-3 text-right">Total</th><th className="py-2 pr-3 text-right">Paid</th><th className="py-2 pr-3 text-right">Balance</th><th className="py-2">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {receivables.map((r) => (
                <tr key={r.invoice_id}>
                  <td className="py-2 pr-3 font-mono">{r.invoice_number}</td>
                  <td className="py-2 pr-3">{r.dealer_name}</td>
                  <td className="py-2 pr-3 text-right">{formatINR(r.total)}</td>
                  <td className="py-2 pr-3 text-right text-emerald-400">{formatINR(r.paid)}</td>
                  <td className="py-2 pr-3 text-right font-bold">{formatINR(r.balance)}</td>
                  <td className="py-2">{r.is_overdue ? <span className="text-rose-400 font-semibold">Overdue {r.days_overdue}d</span> : r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* BULK PURCHASES */}
      {tab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreatePO} className="erp-card p-5 space-y-3 h-fit">
            <h3 className="font-bold text-sm">Issue Bulk Purchase Order</h3>
            <select value={poForm.supplier_id} onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })} className="erp-input w-full text-xs">
              {suppliers.map((s) => <option key={s.party_id} value={s.party_id}>{s.name}</option>)}
            </select>
            <select value={poForm.branch_id} onChange={(e) => setPoForm({ ...poForm, branch_id: e.target.value })} className="erp-input w-full text-xs">
              {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.code} — {b.name}</option>)}
            </select>
            <select value={poForm.sku_id} onChange={(e) => setPoForm({ ...poForm, sku_id: e.target.value })} className="erp-input w-full text-xs">
              {skus.map((s) => <option key={s.sku_id} value={s.sku_id}>{s.model} ({s.ram}/{s.storage})</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min="1" placeholder="Qty" value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: e.target.value })} className="erp-input text-xs" />
              <input required type="number" step="0.01" placeholder="Unit Cost ₹" value={poForm.unit_cost} onChange={(e) => setPoForm({ ...poForm, unit_cost: e.target.value })} className="erp-input text-xs" />
            </div>
            <input placeholder="Notes (optional)" value={poForm.notes} onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })} className="erp-input w-full text-xs" />
            <button className="erp-btn-primary w-full text-xs">Create Purchase Order</button>
          </form>
          <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
            <h3 className="font-bold text-sm mb-3">Bulk Purchase Orders ({purchaseOrders.length})</h3>
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="py-2 pr-3">PO Number</th><th className="py-2 pr-3">Supplier</th><th className="py-2 pr-3">Branch</th><th className="py-2 pr-3">Total</th><th className="py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {purchaseOrders.map((po) => (
                  <tr key={po.po_id}>
                    <td className="py-2 pr-3 font-mono text-cyan-400">{po.po_number}</td>
                    <td className="py-2 pr-3">{po.supplier?.name}</td>
                    <td className="py-2 pr-3">{po.branch?.code}</td>
                    <td className="py-2 pr-3 font-semibold">{formatINR(po.total_amount)}</td>
                    <td className="py-2">{po.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WHOLESALE INVENTORY: WAREHOUSE VS DEALER */}
      {tab === 'inventory' && (
        <div className="space-y-4">
        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setInvView('WAREHOUSE')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${invView === 'WAREHOUSE' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'erp-btn-ghost'}`}
              >
                <WarehouseIcon className="w-3.5 h-3.5 inline mr-1" />
                Warehouse Stock ({warehouseDevices.length})
              </button>
              <button
                onClick={() => setInvView('DEALER')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${invView === 'DEALER' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40' : 'erp-btn-ghost'}`}
              >
                Dealer-Allocated Stock ({dealerHeldDevices.length})
              </button>
            </div>
            <input
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder="Search IMEI, model, dealer..."
              className="erp-input text-xs w-56"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">IMEI 1</th>
                  <th className="py-2 pr-3">Barcode</th>
                  <th className="py-2 pr-3">{invView === 'WAREHOUSE' ? 'Branch' : 'Dealer Owner'}</th>
                  <th className="py-2">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {(invView === 'WAREHOUSE' ? warehouseDevices : dealerHeldDevices).slice(0, 100).map((d) => (
                  <tr key={d.device_id}>
                    <td className="py-2 pr-3 font-medium">{d.sku?.model} ({d.sku?.colour})</td>
                    <td className="py-2 pr-3 font-mono">{d.imeis?.[0]?.imei}</td>
                    <td className="py-2 pr-3 font-mono text-cyan-400">{d.barcode || '—'}</td>
                    <td className="py-2 pr-3">{invView === 'WAREHOUSE' ? d.branch?.code : d.dealer?.name || '—'}</td>
                    <td className="py-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10">{d.state}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* WHOLESALE IMEI TRACKING */}
      {tab === 'imei' && (
        <div className="space-y-6">
          <div className="erp-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <ScanSearch className="w-4 h-4 text-cyan-400" />
                  Wholesale Device & IMEI Tracking ({wholesaleImeis.length})
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Trace every wholesale-allocated or dispatched IMEI with buyer, order, invoice, and dispatch history.
                </p>
              </div>
              <input
                value={imeiSearch}
                onChange={(e) => setImeiSearch(e.target.value)}
                placeholder="Search IMEI, buyer, order #, invoice #..."
                className="erp-input text-xs w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">IMEI 1 / IMEI 2</th>
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 pr-3">Buyer / Company</th>
                    <th className="py-2 pr-3">Order #</th>
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 pr-3">Dispatch Date</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {wholesaleImeis
                    .filter((item) => {
                      if (!imeiSearch.trim()) return true;
                      const q = imeiSearch.toLowerCase();
                      return (
                        item.imeis?.some((i: any) => i.imei.toLowerCase().includes(q)) ||
                        item.sku?.model?.toLowerCase().includes(q) ||
                        item.buyer?.name?.toLowerCase().includes(q) ||
                        item.order_number?.toLowerCase().includes(q) ||
                        item.invoice_number?.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 100)
                    .map((item) => (
                      <tr key={item.device_id} className="hover:bg-white/5">
                        <td className="py-2 pr-3 font-mono text-cyan-300">
                          {item.imeis?.map((i: any) => i.imei).join(' / ') || '—'}
                        </td>
                        <td className="py-2 pr-3 font-medium">
                          {item.sku?.brand} {item.sku?.model}
                          <div className="text-[11px] text-[var(--text-muted)]">{item.sku?.variant_code}</div>
                        </td>
                        <td className="py-2 pr-3">{item.buyer?.name || '—'}</td>
                        <td className="py-2 pr-3 font-mono">{item.order_number || '—'}</td>
                        <td className="py-2 pr-3 font-mono">{item.invoice_number || '—'}</td>
                        <td className="py-2 pr-3 text-[var(--text-muted)]">
                          {item.dispatched_at ? new Date(item.dispatched_at).toLocaleString() : 'Pending Dispatch'}
                        </td>
                        <td className="py-2 pr-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            {item.state}
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <button onClick={() => setSelectedTrackedImei(item)} className="erp-btn-ghost py-1 px-2 text-xs">
                            Trace
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedTrackedImei && (
            <div className="erp-card p-5 space-y-3 border-cyan-500/30">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  IMEI Movement History — {selectedTrackedImei.imeis?.map((i: any) => i.imei).join(' / ')}
                </h4>
                <button onClick={() => setSelectedTrackedImei(null)} className="erp-btn-ghost text-xs">Close</button>
              </div>
              <div className="space-y-2 text-xs">
                {(selectedTrackedImei.movements || []).map((m: any) => (
                  <div key={m.movement_id} className="p-3 rounded-xl bg-[var(--bg-surface-2)] flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold mr-2">{m.source_type}</span>
                      <span className="text-[var(--text-muted)]">{new Date(m.moved_at).toLocaleString()}</span>
                      <div className="mt-1 flex items-center gap-1.5 font-medium">
                        <span>{m.fromBranch?.code || 'SUPPLIER'}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{m.dealer?.name || m.toBranch?.code || 'WHOLESALE'}</span>
                      </div>
                      {m.notes && <div className="text-[var(--text-secondary)] mt-0.5">{m.notes}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* INVOICES */}
      {tab === 'invoices' && (
        <div className="erp-card p-5 overflow-x-auto">
          <h3 className="font-bold text-sm mb-3">Wholesale Dealer Invoices ({invoices.length})</h3>
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr><th className="py-2 pr-3">Invoice No</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Dealer</th><th className="py-2 pr-3">Total</th><th className="py-2 pr-3">Status</th><th className="py-2 text-right">PDF</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {invoices.map((inv) => (
                <tr key={inv.invoice_id}>
                  <td className="py-2 pr-3 font-mono font-semibold">{inv.invoice_number}</td>
                  <td className="py-2 pr-3">{new Date(inv.created_at).toLocaleDateString()}</td>
                  <td className="py-2 pr-3">{inv.party?.name}</td>
                  <td className="py-2 pr-3 font-semibold">{formatINR(inv.total)}</td>
                  <td className="py-2 pr-3">{inv.status}</td>
                  <td className="py-2 text-right">
                    <button onClick={() => downloadFile(`/invoices/${inv.invoice_id}/pdf`, `${inv.invoice_number}.pdf`)} className="erp-btn-ghost py-1 px-2 text-xs">
                      <Download className="w-3 h-3" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}
