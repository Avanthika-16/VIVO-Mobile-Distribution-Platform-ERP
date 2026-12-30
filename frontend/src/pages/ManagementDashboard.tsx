import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Smartphone,
  CreditCard,
  AlertTriangle,
  Download,
  Check,
  X,
  Plus,
  SlidersHorizontal,
  Trash2,
  ShieldAlert,
  ArrowUpRight,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { EmptyState, SkeletonCard } from '../components/UI';
import { StaffAndRolesPanel } from '../components/StaffAndRolesPanel';
import { AuditLogsPanel } from '../components/AuditLogsPanel';
import { useToast } from '../context/ToastContext';
import { api, downloadFile, formatINR, getApiError } from '../api/client';

const DEFAULT_WIDGETS = {
  kpis: true,
  revenueTrend: true,
  channelMix: true,
  topModels: true,
  topDealers: true,
  stockAlerts: true,
  warrantyStats: true,
};

export type AdminTab = 'overview' | 'expenses' | 'branches' | 'users' | 'skus' | 'approvals' | 'reports' | 'audit';

export function ManagementDashboard({ initialTab = 'overview' }: { initialTab?: AdminTab }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [loading, setLoading] = useState(true);
  const [cc, setCc] = useState<any>(null);
  const [widgets, setWidgets] = useState<Record<string, boolean>>(DEFAULT_WIDGETS);
  const [showWidgetPanel, setShowWidgetPanel] = useState(false);

  const [expenses, setExpenses] = useState<any[]>([]);
  const [stockByBranch, setStockByBranch] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [receivables, setReceivables] = useState<any[]>([]);
  const [supplierDues, setSupplierDues] = useState<any[]>([]);
  const [salesMargin, setSalesMargin] = useState<any[]>([]);

  // Forms
  const [expenseForm, setExpenseForm] = useState({ branch_id: '', category: 'Rent', description: '', amount: '' });
  const [branchForm, setBranchForm] = useState({ name: '', code: '', type: 'STORE', address: '', phone: '' });
  const [userForm, setUserForm] = useState({ name: '', email: '', password: 'Password@123', role: 'CASHIER', branch_id: '' });
  const [skuForm, setSkuForm] = useState({ variant_code: '', model: '', ram: '8GB', storage: '128GB', colour: '', cost_price: '', retail_price: '', dealer_price: '' });
  const [priceForm, setPriceForm] = useState({ sku_id: '', channel: 'DEALER', min_qty: '10', price: '' });

  const loadCommandCentre = async (p = period) => {
    setLoading(true);
    try {
      const res = await api.get(`/reports/command-centre?period=${p}`);
      setCc(res.data);
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadAll = async () => {
    try {
      const [s, b, u, sk, ap, al, rc, sd, sm, ex, pref] = await Promise.all([
        api.get('/reports/stock-by-branch'),
        api.get('/branches'),
        api.get('/users'),
        api.get('/skus'),
        api.get('/discount-approvals'),
        api.get('/audit-logs'),
        api.get('/reports/receivables'),
        api.get('/reports/supplier-dues'),
        api.get('/reports/sales-margin'),
        api.get('/expenses').catch(() => ({ data: [] })),
        api.get('/preferences').catch(() => ({ data: null })),
      ]);
      setStockByBranch(s.data);
      setBranches(b.data);
      setUsers(u.data);
      setSkus(sk.data);
      setApprovals(ap.data);
      setAuditLogs(al.data);
      setReceivables(rc.data);
      setSupplierDues(sd.data);
      setSalesMargin(sm.data);
      setExpenses(ex.data);
      if (pref.data?.dashboard_widgets) setWidgets({ ...DEFAULT_WIDGETS, ...pref.data.dashboard_widgets });
      if (b.data[0]) {
        setUserForm((f) => ({ ...f, branch_id: f.branch_id || b.data[0].branch_id }));
        setExpenseForm((f) => ({ ...f, branch_id: f.branch_id || b.data[0].branch_id }));
      }
      if (sk.data[0]) setPriceForm((f) => ({ ...f, sku_id: f.sku_id || sk.data[0].sku_id }));
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  useEffect(() => {
    loadAll();
    loadCommandCentre(period);
  }, []);

  useEffect(() => {
    loadCommandCentre(period);
  }, [period]);

  const toggleWidget = (key: string) => {
    const next = { ...widgets, [key]: !widgets[key] };
    setWidgets(next);
    api.put('/preferences', { dashboard_widgets: next }).catch(() => {});
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/expenses', { ...expenseForm, amount: Number(expenseForm.amount) });
      setExpenseForm((f) => ({ ...f, description: '', amount: '' }));
      showToast('Expense recorded. Profit metrics updated.', 'success');
      loadAll();
      loadCommandCentre(period);
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await api.delete(`/expenses/${id}`);
      showToast('Expense deleted.', 'info');
      loadAll();
      loadCommandCentre(period);
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/branches', branchForm);
      setBranchForm({ name: '', code: '', type: 'STORE', address: '', phone: '' });
      showToast('Branch created successfully.', 'success');
      loadAll();
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', userForm);
      setUserForm((f) => ({ ...f, name: '', email: '' }));
      showToast('User account created.', 'success');
      loadAll();
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleCreateSku = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/skus', {
        ...skuForm,
        cost_price: Number(skuForm.cost_price),
        retail_price: skuForm.retail_price ? Number(skuForm.retail_price) : undefined,
        dealer_price: skuForm.dealer_price ? Number(skuForm.dealer_price) : undefined,
      });
      setSkuForm({ variant_code: '', model: '', ram: '8GB', storage: '128GB', colour: '', cost_price: '', retail_price: '', dealer_price: '' });
      showToast('SKU & price list created.', 'success');
      loadAll();
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleAddPriceRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/price-rules', {
        sku_id: priceForm.sku_id,
        channel: priceForm.channel,
        min_qty: Number(priceForm.min_qty),
        price: Number(priceForm.price),
      });
      setPriceForm((f) => ({ ...f, price: '' }));
      showToast('Price tier rule added and logged.', 'success');
      loadAll();
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  const handleDecideApproval = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await api.post(`/discount-approvals/${id}/decide`, { decision });
      showToast(`Override ${decision.toLowerCase()}.`, 'success');
      loadAll();
      loadCommandCentre(period);
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  return (
    <Layout
      title="Management Command Centre"
      breadcrumb={['Management', tab.charAt(0).toUpperCase() + tab.slice(1)]}
      headerSlot={
        tab === 'audit' ? undefined : (
          <div className="flex items-center gap-2">
          <div className="hidden sm:flex bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] rounded-xl p-0.5 text-xs">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-2.5 py-1 rounded-lg capitalize font-semibold transition ${
                  period === p ? 'bg-gradient-to-r from-indigo-600 to-cyan-500 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowWidgetPanel((v) => !v)}
            className="erp-btn-ghost py-1.5"
            title="Customise Widgets"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">Widgets</span>
          </button>
        </div>
        )
      }
    >
      {/* Customisable Widget Drawer */}
      {showWidgetPanel && (
        <div className="mb-5 erp-card p-4 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-cyan-400 uppercase tracking-wider">Visible Widgets:</span>
          {Object.entries({
            kpis: 'KPI Strip',
            revenueTrend: 'Revenue Trend',
            channelMix: 'Retail vs Wholesale',
            topModels: 'Top Models',
            topDealers: 'Top Dealers',
            stockAlerts: 'Stock Alerts',
            warrantyStats: 'Warranty Stats',
          }).map(([k, label]) => (
            <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer px-2.5 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
              <input type="checkbox" checked={!!widgets[k]} onChange={() => toggleWidget(k)} className="accent-cyan-500" />
              {label}
            </label>
          ))}
        </div>
      )}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {loading || !cc ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
            </div>
          ) : (
            <>
              {widgets.kpis && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <CmdKpi
                    icon={TrendingUp}
                    label="Total Revenue"
                    value={formatINR(cc.summary.revenue)}
                    delta={cc.deltas.revenue_pct}
                    sub={`Retail: ${formatINR(cc.summary.retailRev)}`}
                    accent="from-indigo-500 to-purple-500"
                    onClick={() => setTab('reports')}
                  />
                  <CmdKpi
                    icon={Wallet}
                    label="Net Profit & Margin"
                    value={formatINR(cc.summary.netProfit)}
                    delta={cc.deltas.profit_pct}
                    sub={`Margin: ${cc.summary.marginPct}% • Exp: ${formatINR(cc.summary.expenses)}`}
                    accent="from-emerald-500 to-cyan-500"
                    onClick={() => setTab('expenses')}
                  />
                  <CmdKpi
                    icon={CreditCard}
                    label="Dealer Receivables"
                    value={formatINR(cc.outstanding_dealer)}
                    sub={`${cc.overdue_invoice_count} overdue • ${cc.pending_orders} pending orders`}
                    accent="from-amber-500 to-orange-500"
                    onClick={() => navigate('/wholesale')}
                  />
                  <CmdKpi
                    icon={Smartphone}
                    label="Available Handsets"
                    value={String(cc.total_available_handsets)}
                    delta={cc.deltas.units_pct}
                    sub={`${cc.stock_alerts.length} stock alerts • ${cc.warranty_stats.pending} claims`}
                    accent="from-cyan-500 to-blue-500"
                    onClick={() => navigate('/warehouse')}
                  />
                </div>
              )}

              {/* Admin Staff & Infrastructure Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="erp-card p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Warehouse Staff</div>
                  <div className="text-xl font-bold text-cyan-400">
                    {users.filter((u) => u.role === 'WAREHOUSE').length}
                  </div>
                </div>
                <div className="erp-card p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Retail Staff</div>
                  <div className="text-xl font-bold text-purple-400">
                    {users.filter((u) => u.role === 'CASHIER').length}
                  </div>
                </div>
                <div className="erp-card p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Active Employees</div>
                  <div className="text-xl font-bold text-emerald-400">
                    {users.filter((u) => u.is_active).length} / {users.length}
                  </div>
                </div>
                <div className="erp-card p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Warehouses</div>
                  <div className="text-xl font-bold">
                    {branches.filter((b) => b.type === 'WAREHOUSE').length}
                  </div>
                </div>
                <div className="erp-card p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Retail Branches</div>
                  <div className="text-xl font-bold">
                    {branches.filter((b) => b.type === 'STORE').length}
                  </div>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {widgets.revenueTrend && (
                  <div className="lg:col-span-2 erp-card p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-base">Revenue Trend ({period})</h3>
                        <p className="text-xs text-[var(--text-muted)]">Real database invoices across Retail & Wholesale</p>
                      </div>
                      <button onClick={() => downloadFile('/reports/export/sales', 'vivo-sales.csv')} className="erp-btn-ghost py-1.5">
                        <Download className="w-3.5 h-3.5" /> CSV
                      </button>
                    </div>
                    <div className="h-64">
                      {cc.trend.length === 0 ? (
                        <EmptyState title="No sales in this period" subtitle="Switch to Yearly or record a sale in Retail POS / Wholesale." />
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={cc.trend}>
                            <defs>
                              <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                            <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                            <YAxis stroke="#94a3b8" fontSize={11} />
                            <Tooltip
                              contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, fontSize: 12 }}
                              formatter={(v: any) => formatINR(v)}
                            />
                            <Area type="monotone" dataKey="total" stroke="#22d3ee" strokeWidth={2.5} fill="url(#revGrad)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                )}

                {widgets.channelMix && (
                  <div className="erp-card p-5">
                    <h3 className="font-bold text-base mb-1">Retail vs Wholesale</h3>
                    <p className="text-xs text-[var(--text-muted)] mb-4">Channel comparison</p>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={[
                          { name: 'Retail', amount: cc.summary.retailRev },
                          { name: 'Wholesale', amount: cc.summary.wholesaleRev },
                          { name: 'Gross Profit', amount: cc.summary.grossProfit },
                          { name: 'Expenses', amount: cc.summary.expenses },
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                          <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                          <YAxis stroke="#94a3b8" fontSize={11} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, fontSize: 12 }}
                            formatter={(v: any) => formatINR(v)}
                          />
                          <Bar dataKey="amount" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>

              {/* Models / Dealers / Alerts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {widgets.topModels && (
                  <div className="erp-card p-5">
                    <h3 className="font-bold text-base mb-3">Best-Performing Models</h3>
                    {cc.top_models.length === 0 ? (
                      <EmptyState title="No sales yet" />
                    ) : (
                      <div className="space-y-3">
                        {cc.top_models.map((m: any) => (
                          <div key={m.variant_code} className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-[var(--bg-surface-2)]">
                            <div>
                              <div className="font-semibold">{m.model}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">{m.units} units sold</div>
                            </div>
                            <div className="text-right">
                              <div className="font-semibold text-cyan-400">{formatINR(m.revenue)}</div>
                              <div className="text-[11px] text-emerald-400">+{formatINR(m.profit)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {widgets.topDealers && (
                  <div className="erp-card p-5">
                    <h3 className="font-bold text-base mb-3">Top Dealers & Branches</h3>
                    {cc.top_dealers.length === 0 && cc.top_branches.length === 0 ? (
                      <EmptyState title="No channel activity yet" />
                    ) : (
                      <div className="space-y-3">
                        {cc.top_dealers.map((d: any) => (
                          <div key={d.party_id} className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-[var(--bg-surface-2)]">
                            <div>
                              <div className="font-semibold">{d.name}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">Dealer • {d.invoices} invoices</div>
                            </div>
                            <div className="font-semibold text-purple-400">{formatINR(d.revenue)}</div>
                          </div>
                        ))}
                        {cc.top_branches.slice(0, 3).map((b: any) => (
                          <div key={b.branch_id} className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-[var(--bg-surface-2)]">
                            <div>
                              <div className="font-semibold">{b.code} — {b.name}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">Branch • {b.units} units</div>
                            </div>
                            <div className="font-semibold text-cyan-400">{formatINR(b.revenue)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {widgets.stockAlerts && (
                  <div className="erp-card p-5 space-y-4">
                    <h3 className="font-bold text-base flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" /> Low / Out-of-Stock Alerts
                    </h3>
                    {cc.stock_alerts.length === 0 ? (
                      <div className="text-xs text-emerald-400 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                        All SKUs are above low-stock threshold.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {cc.stock_alerts.map((a: any) => (
                          <div key={a.sku_id} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-amber-500/20 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{a.model}</div>
                              <div className="text-[var(--text-muted)]">Threshold: {a.threshold}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${a.status === 'OUT_OF_STOCK' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'}`}>
                              {a.available} left
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {widgets.warrantyStats && (
                      <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                          <div className="text-lg font-bold">{cc.warranty_stats.total}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">Claims</div>
                        </div>
                        <div className="p-2 rounded-xl bg-amber-500/10">
                          <div className="text-lg font-bold text-amber-400">{cc.warranty_stats.pending}</div>
                          <div className="text-[10px] text-amber-300">Pending</div>
                        </div>
                        <div className="p-2 rounded-xl bg-emerald-500/10">
                          <div className="text-lg font-bold text-emerald-400">{cc.warranty_stats.refunded}</div>
                          <div className="text-[10px] text-emerald-300">Resolved</div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* EXPENSES */}
      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddExpense} className="erp-card p-5 space-y-3 h-fit">
            <h3 className="font-bold flex items-center gap-2"><Plus className="w-4 h-4 text-cyan-400" /> Record Operating Expense</h3>
            <select value={expenseForm.branch_id} onChange={(e) => setExpenseForm({ ...expenseForm, branch_id: e.target.value })} className="erp-input w-full">
              {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.code} — {b.name}</option>)}
            </select>
            <select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} className="erp-input w-full">
              {['Rent', 'Salaries', 'Logistics', 'Utilities', 'Marketing', 'Maintenance', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input required placeholder="Description" value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} className="erp-input w-full" />
            <input required type="number" min="1" step="0.01" placeholder="Amount ₹" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} className="erp-input w-full" />
            <button className="erp-btn-primary w-full">Add Expense</button>
          </form>

          <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
            <h3 className="font-bold mb-3">Expense Ledger</h3>
            {expenses.length === 0 ? (
              <EmptyState title="No expenses recorded" subtitle="Add rent, logistics, or salaries to calculate accurate net profit." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr><th className="p-2.5 text-left">Date</th><th className="p-2.5 text-left">Category</th><th className="p-2.5 text-left">Description</th><th className="p-2.5 text-right">Amount</th><th className="p-2.5"></th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {expenses.map((ex) => (
                    <tr key={ex.expense_id}>
                      <td className="p-2.5 text-xs text-[var(--text-muted)]">{new Date(ex.incurred_at).toLocaleDateString()}</td>
                      <td className="p-2.5"><span className="px-2 py-0.5 rounded-full text-xs bg-purple-500/15 text-purple-300">{ex.category}</span></td>
                      <td className="p-2.5">{ex.description}</td>
                      <td className="p-2.5 text-right font-semibold text-rose-400">{formatINR(ex.amount)}</td>
                      <td className="p-2.5 text-right">
                        <button onClick={() => handleDeleteExpense(ex.expense_id)} className="text-rose-400 hover:text-rose-300"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* BRANCHES */}
      {tab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateBranch} className="erp-card p-5 space-y-3 h-fit">
            <h3 className="font-bold">Create Branch / Warehouse</h3>
            <input required placeholder="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} className="erp-input w-full" />
            <input required placeholder="Code (e.g., ST-BLR3)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} className="erp-input w-full" />
            <select value={branchForm.type} onChange={(e) => setBranchForm({ ...branchForm, type: e.target.value })} className="erp-input w-full">
              <option value="STORE">STORE</option>
              <option value="WAREHOUSE">WAREHOUSE</option>
            </select>
            <input required placeholder="Address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="erp-input w-full" />
            <input placeholder="Phone" value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} className="erp-input w-full" />
            <button className="erp-btn-primary w-full">Create Branch</button>
          </form>

          <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
            <h3 className="font-bold mb-3">All Branches & Warehouses</h3>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="p-2.5 text-left">Code</th><th className="p-2.5 text-left">Name</th><th className="p-2.5 text-left">Type</th><th className="p-2.5 text-left">Address</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {branches.map((b) => (
                  <tr key={b.branch_id}>
                    <td className="p-2.5 font-mono font-semibold text-cyan-400">{b.code}</td>
                    <td className="p-2.5 font-medium">{b.name}</td>
                    <td className="p-2.5"><span className="px-2 py-0.5 rounded-full text-xs bg-indigo-500/15 text-indigo-300">{b.type}</span></td>
                    <td className="p-2.5 text-[var(--text-muted)]">{b.address}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* USERS & ROLES */}
      {tab === 'users' && (
        <StaffAndRolesPanel branches={branches} onChanged={loadAll} />
      )}

      {/* SKUs & PRICING */}
      {tab === 'skus' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <form onSubmit={handleCreateSku} className="erp-card p-5 space-y-2.5">
              <h3 className="font-bold">Add Product SKU</h3>
              <input required placeholder="Variant Code" value={skuForm.variant_code} onChange={(e) => setSkuForm({ ...skuForm, variant_code: e.target.value })} className="erp-input w-full" />
              <input required placeholder="Model" value={skuForm.model} onChange={(e) => setSkuForm({ ...skuForm, model: e.target.value })} className="erp-input w-full" />
              <div className="grid grid-cols-3 gap-2">
                <input placeholder="RAM" value={skuForm.ram} onChange={(e) => setSkuForm({ ...skuForm, ram: e.target.value })} className="erp-input w-full" />
                <input placeholder="Storage" value={skuForm.storage} onChange={(e) => setSkuForm({ ...skuForm, storage: e.target.value })} className="erp-input w-full" />
                <input required placeholder="Colour" value={skuForm.colour} onChange={(e) => setSkuForm({ ...skuForm, colour: e.target.value })} className="erp-input w-full" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input required type="number" placeholder="Cost ₹" value={skuForm.cost_price} onChange={(e) => setSkuForm({ ...skuForm, cost_price: e.target.value })} className="erp-input w-full" />
                <input type="number" placeholder="Retail ₹" value={skuForm.retail_price} onChange={(e) => setSkuForm({ ...skuForm, retail_price: e.target.value })} className="erp-input w-full" />
                <input type="number" placeholder="Dealer ₹" value={skuForm.dealer_price} onChange={(e) => setSkuForm({ ...skuForm, dealer_price: e.target.value })} className="erp-input w-full" />
              </div>
              <button className="erp-btn-primary w-full">Create SKU</button>
            </form>

            <form onSubmit={handleAddPriceRule} className="erp-card p-5 space-y-2.5">
              <h3 className="font-bold">Add Price Tier Rule</h3>
              <select value={priceForm.sku_id} onChange={(e) => setPriceForm({ ...priceForm, sku_id: e.target.value })} className="erp-input w-full">
                {skus.map((s) => <option key={s.sku_id} value={s.sku_id}>{s.variant_code} ({s.model})</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <select value={priceForm.channel} onChange={(e) => setPriceForm({ ...priceForm, channel: e.target.value })} className="erp-input w-full">
                  <option value="RETAIL">RETAIL</option>
                  <option value="DEALER">DEALER</option>
                </select>
                <input required type="number" min="1" placeholder="Min Qty" value={priceForm.min_qty} onChange={(e) => setPriceForm({ ...priceForm, min_qty: e.target.value })} className="erp-input w-full" />
                <input required type="number" placeholder="Price ₹" value={priceForm.price} onChange={(e) => setPriceForm({ ...priceForm, price: e.target.value })} className="erp-input w-full" />
              </div>
              <button className="erp-btn-primary w-full">Add Rule</button>
            </form>
          </div>

          <div className="lg:col-span-2 erp-card p-5 overflow-x-auto">
            <h3 className="font-bold mb-3">SKUs & Active Price Tiers</h3>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="p-2.5 text-left">Variant</th><th className="p-2.5 text-left">Model</th><th className="p-2.5 text-right">Cost</th><th className="p-2.5 text-left">Rules</th><th className="p-2.5 text-right">Avail</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {skus.map((s) => (
                  <tr key={s.sku_id}>
                    <td className="p-2.5 font-mono text-xs text-cyan-400">{s.variant_code}</td>
                    <td className="p-2.5 font-medium">{s.model} <span className="text-[var(--text-muted)] text-xs">{s.ram}/{s.storage}</span></td>
                    <td className="p-2.5 text-right">{formatINR(s.cost_price)}</td>
                    <td className="p-2.5 text-xs space-x-1">
                      {s.price_rules.map((r: any) => (
                        <span key={r.rule_id} className="inline-block px-2 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] mb-1">
                          {r.channel} {r.min_qty}+: <strong>{formatINR(r.price)}</strong>
                        </span>
                      ))}
                    </td>
                    <td className="p-2.5 text-right font-semibold text-emerald-400">{s.is_accessory ? 'Qty' : s._count?.devices ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* APPROVALS */}
      {tab === 'approvals' && (
        <div className="erp-card p-5 overflow-x-auto">
          <h3 className="font-bold mb-4 flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-purple-400" /> Discount & Price Override Approvals</h3>
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr><th className="p-3 text-left">Requested By</th><th className="p-3 text-right">Original</th><th className="p-3 text-right">Requested</th><th className="p-3 text-left">Reason</th><th className="p-3 text-left">Status</th><th className="p-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {approvals.length === 0 && <tr><td colSpan={6}><EmptyState title="No override requests" /></td></tr>}
              {approvals.map((a) => (
                <tr key={a.approval_id}>
                  <td className="p-3">{a.requester?.name} ({a.requester?.role})</td>
                  <td className="p-3 text-right">{formatINR(a.original_price)}</td>
                  <td className="p-3 text-right font-semibold text-cyan-400">{formatINR(a.requested_price)}</td>
                  <td className="p-3">{a.reason}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded bg-[var(--bg-surface-2)] text-xs">{a.status}</span></td>
                  <td className="p-3 text-right space-x-2">
                    {a.status === 'PENDING' && (
                      <>
                        <button onClick={() => handleDecideApproval(a.approval_id, 'APPROVED')} className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs inline-flex items-center gap-1"><Check className="w-3 h-3" /> Approve</button>
                        <button onClick={() => handleDecideApproval(a.approval_id, 'REJECTED')} className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-xs inline-flex items-center gap-1"><X className="w-3 h-3" /> Reject</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => downloadFile('/reports/export/sales', 'vivo-sales.csv')} className="erp-btn-ghost"><Download className="w-3.5 h-3.5" /> Sales CSV</button>
            <button onClick={() => downloadFile('/reports/export/receivables', 'vivo-receivables.csv')} className="erp-btn-ghost"><Download className="w-3.5 h-3.5" /> Receivables CSV</button>
            <button onClick={() => downloadFile('/reports/export/stock', 'vivo-stock.csv')} className="erp-btn-ghost"><Download className="w-3.5 h-3.5" /> Stock CSV</button>
            <button onClick={() => downloadFile('/reports/export/audit', 'vivo-audit.csv')} className="erp-btn-ghost"><Download className="w-3.5 h-3.5" /> Audit CSV</button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="erp-card p-5 overflow-x-auto">
              <h3 className="font-bold mb-3">Dealer Receivables</h3>
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr><th className="p-2 text-left">Invoice</th><th className="p-2 text-left">Dealer</th><th className="p-2 text-right">Balance</th><th className="p-2 text-left">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {receivables.length === 0 && <tr><td colSpan={4}><EmptyState title="No open receivables" /></td></tr>}
                  {receivables.map((r) => (
                    <tr key={r.invoice_id}>
                      <td className="p-2 font-mono text-xs text-cyan-400">{r.invoice_number}</td>
                      <td className="p-2">{r.dealer_name}</td>
                      <td className="p-2 text-right font-semibold">{formatINR(r.balance)}</td>
                      <td className="p-2">{r.is_overdue ? <span className="text-rose-400 text-xs font-semibold">Overdue {r.days_overdue}d</span> : r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="erp-card p-5 overflow-x-auto">
              <h3 className="font-bold mb-3">Supplier Dues</h3>
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr><th className="p-2 text-left">Bill</th><th className="p-2 text-left">Supplier</th><th className="p-2 text-right">Bill</th><th className="p-2 text-right">Due</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {supplierDues.map((s) => (
                    <tr key={s.receipt_id}>
                      <td className="p-2 font-mono text-xs">{s.supplier_bill_no}</td>
                      <td className="p-2">{s.supplier_name}</td>
                      <td className="p-2 text-right">{formatINR(s.bill_amount)}</td>
                      <td className="p-2 text-right font-semibold text-rose-400">{formatINR(s.due_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="erp-card p-5 overflow-x-auto">
            <h3 className="font-bold mb-3">Stock by Branch & Model</h3>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="p-2.5 text-left">Branch</th><th className="p-2.5 text-left">Model</th><th className="p-2.5 text-right">Avail</th><th className="p-2.5 text-right">Reserved</th><th className="p-2.5 text-right">Transit</th><th className="p-2.5 text-right">Hold</th><th className="p-2.5 text-right">Sold</th><th className="p-2.5 text-right">Value</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {stockByBranch.map((r, i) => (
                  <tr key={i}>
                    <td className="p-2.5">{r.branch_code}</td>
                    <td className="p-2.5">{r.model}</td>
                    <td className="p-2.5 text-right text-emerald-400 font-semibold">{r.available}</td>
                    <td className="p-2.5 text-right text-amber-400">{r.reserved}</td>
                    <td className="p-2.5 text-right text-indigo-400">{r.in_transit}</td>
                    <td className="p-2.5 text-right text-rose-400">{r.on_hold}</td>
                    <td className="p-2.5 text-right text-[var(--text-muted)]">{r.sold}</td>
                    <td className="p-2.5 text-right font-semibold">{formatINR(r.stock_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="erp-card p-5 overflow-x-auto">
            <h3 className="font-bold mb-3">Sales & Gross Margin</h3>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="p-2 text-left">Invoice</th><th className="p-2 text-left">Channel</th><th className="p-2 text-left">Party</th><th className="p-2 text-right">Revenue</th><th className="p-2 text-right">Cost</th><th className="p-2 text-right">Margin</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {salesMargin.map((s) => (
                  <tr key={s.invoice_number}>
                    <td className="p-2 font-mono text-xs text-cyan-400">{s.invoice_number}</td>
                    <td className="p-2">{s.channel}</td>
                    <td className="p-2">{s.party_name}</td>
                    <td className="p-2 text-right">{formatINR(s.revenue)}</td>
                    <td className="p-2 text-right">{formatINR(s.cost)}</td>
                    <td className="p-2 text-right font-semibold text-emerald-400">{formatINR(s.gross_margin)} ({s.margin_pct}%)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AUDIT */}
      {tab === 'audit' && <AuditLogsPanel />}
    </Layout>
  );
}

function CmdKpi({
  icon: Icon,
  label,
  value,
  delta,
  sub,
  accent,
  onClick,
}: {
  icon: any;
  label: string;
  value: string;
  delta?: number;
  sub: string;
  accent: string;
  onClick?: () => void;
}) {
  const pos = (delta ?? 0) >= 0;
  return (
    <button
      onClick={onClick}
      className="erp-card p-5 text-left group hover:border-cyan-400/50 hover:-translate-y-0.5 relative overflow-hidden"
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${accent} flex items-center justify-center text-white shadow-lg`}>
          <Icon className="w-5 h-5" />
        </div>
        {delta !== undefined && (
          <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${pos ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
            {pos ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {pos ? '+' : ''}{delta}%
          </span>
        )}
      </div>
      <div className="mt-3 text-xs font-medium text-[var(--text-muted)] flex items-center justify-between">
        <span>{label}</span>
        <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-cyan-400 transition" />
      </div>
      <div className="text-2xl font-display font-bold mt-0.5 truncate">{value}</div>
      <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">{sub}</div>
    </button>
  );
}
