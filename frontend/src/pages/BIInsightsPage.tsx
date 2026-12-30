import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  TrendingUp,
  TrendingDown,
  Package,
  AlertTriangle,
  Wallet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Layout } from '../components/Layout';
import { EmptyState, SkeletonCard } from '../components/UI';
import { api, downloadFile, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';
type ReportTab = 'stock' | 'receivables' | 'suppliers' | 'margin';

export function BIInsightsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [period, setPeriod] = useState<Period>('monthly');
  const [tab, setTab] = useState<ReportTab>('stock');
  const [loading, setLoading] = useState(true);
  const [cmd, setCmd] = useState<any>(null);
  const [stockByBranch, setStockByBranch] = useState<any[]>([]);
  const [receivables, setReceivables] = useState<any[]>([]);
  const [supplierDues, setSupplierDues] = useState<any[]>([]);
  const [salesMargin, setSalesMargin] = useState<any[]>([]);

  const isManagement = user?.role === 'MANAGEMENT';

  const loadAll = async (p: Period) => {
    setLoading(true);
    try {
      const reqs: Promise<any>[] = [
        api.get(`/reports/command-centre?period=${p}`),
        api.get('/reports/stock-by-branch'),
        api.get('/reports/receivables'),
      ];
      if (isManagement) {
        reqs.push(api.get('/reports/supplier-dues'));
        reqs.push(api.get('/reports/sales-margin'));
      }
      const results = await Promise.all(reqs);
      setCmd(results[0].data);
      setStockByBranch(results[1].data);
      setReceivables(results[2].data);
      if (isManagement) {
        setSupplierDues(results[3].data);
        setSalesMargin(results[4].data);
      }
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(period);
  }, [period]);

  const handleExport = async (type: 'stock' | 'sales' | 'receivables' | 'audit') => {
    try {
      await downloadFile(`/reports/export/${type}`, `vivo-erp-${type}.csv`);
      showToast(`Exported ${type} CSV`, 'success');
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  return (
    <Layout
      title="BI & Financial Insights"
      breadcrumb={['Analytics', 'BI & Insights']}
      headerSlot={
        <div className="flex items-center gap-1.5">
          {(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition ${
                period === p
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      }
    >
      <div className="space-y-6">
        {/* Export Bar */}
        <div className="erp-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <BarChart3 className="w-4 h-4 text-cyan-400" />
            <span>CSV Exports & Data Extracts</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => handleExport('stock')} className="erp-btn-ghost text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" /> Stock CSV
            </button>
            <button onClick={() => handleExport('sales')} className="erp-btn-ghost text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" /> Sales CSV
            </button>
            <button onClick={() => handleExport('receivables')} className="erp-btn-ghost text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" /> Receivables CSV
            </button>
            {isManagement && (
              <button onClick={() => handleExport('audit')} className="erp-btn-ghost text-xs py-1.5 px-3">
                <Download className="w-3.5 h-3.5" /> Audit CSV
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        {loading || !cmd ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="erp-card p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">Total Revenue ({period})</div>
                <div className="text-2xl font-bold">{formatINR(cmd.summary.revenue)}</div>
                <div className="text-xs flex items-center gap-1 text-cyan-400">
                  {cmd.deltas.revenue_pct >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                  )}
                  <span>{cmd.deltas.revenue_pct}% vs previous period</span>
                </div>
              </div>

              <div className="erp-card p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">Net Profit & Margin</div>
                <div className="text-2xl font-bold">{formatINR(cmd.summary.netProfit)}</div>
                <div className="text-xs text-emerald-400 font-medium">
                  Margin: {cmd.summary.marginPct}% • Expenses: {formatINR(cmd.summary.expenses)}
                </div>
              </div>

              <div className="erp-card p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">Units Sold / Available</div>
                <div className="text-2xl font-bold">
                  {cmd.summary.unitsSold} <span className="text-sm font-normal text-[var(--text-muted)]">/ {cmd.total_available_handsets} avail</span>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Pending Orders: {cmd.pending_orders} • Approvals: {cmd.pending_approvals}
                </div>
              </div>

              <div className="erp-card p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">Dealer Receivables</div>
                <div className="text-2xl font-bold text-amber-400">{formatINR(cmd.outstanding_dealer)}</div>
                <div className="text-xs text-rose-400 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5" />
                  <span>{cmd.overdue_invoice_count} overdue dealer invoices</span>
                </div>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="erp-card p-5 space-y-3">
                <h3 className="font-bold text-sm">Revenue Trend (Retail vs Wholesale)</h3>
                <div className="h-64">
                  {cmd.trend.length === 0 ? (
                    <EmptyState title="No sales in this period" />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={cmd.trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="retail" stackId="1" stroke="#6366f1" fill="#6366f1" fillOpacity={0.35} name="Retail" />
                        <Area type="monotone" dataKey="wholesale" stackId="1" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.35} name="Wholesale" />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="erp-card p-5 space-y-3">
                <h3 className="font-bold text-sm">Top Performing Models</h3>
                <div className="h-64">
                  {cmd.top_models.length === 0 ? (
                    <EmptyState title="No model sales recorded" />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={cmd.top_models}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                        <XAxis dataKey="variant_code" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <Tooltip />
                        <Bar dataKey="revenue" fill="#8b5cf6" radius={[6, 6, 0, 0]} name="Revenue" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            {/* Low Stock Alerts */}
            {cmd.stock_alerts?.length > 0 && (
              <div className="erp-card p-5 space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2 text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                  Low & Out-of-Stock SKU Alerts ({cmd.stock_alerts.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {cmd.stock_alerts.map((a: any) => (
                    <div key={a.sku_id} className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs flex justify-between items-center">
                      <div>
                        <div className="font-semibold">{a.model}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{a.variant_code}</div>
                      </div>
                      <span className="font-bold text-amber-400">
                        {a.available} / {a.threshold}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Detailed Breakdown Tabs */}
        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <button
              onClick={() => setTab('stock')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${tab === 'stock' ? 'bg-indigo-600 text-white' : 'erp-btn-ghost'}`}
            >
              <Package className="w-3.5 h-3.5 inline mr-1" />
              Stock by Branch
            </button>
            <button
              onClick={() => setTab('receivables')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${tab === 'receivables' ? 'bg-indigo-600 text-white' : 'erp-btn-ghost'}`}
            >
              Dealer Receivables
            </button>
            {isManagement && (
              <>
                <button
                  onClick={() => setTab('suppliers')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${tab === 'suppliers' ? 'bg-indigo-600 text-white' : 'erp-btn-ghost'}`}
                >
                  Supplier Dues
                </button>
                <button
                  onClick={() => setTab('margin')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${tab === 'margin' ? 'bg-indigo-600 text-white' : 'erp-btn-ghost'}`}
                >
                  Sales & Margin
                </button>
              </>
            )}
          </div>

          {tab === 'stock' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">State</th>
                    <th className="py-2 text-right">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {stockByBranch.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-3 font-medium">{r.branch_code || r.branch_name || r.branch_id}</td>
                      <td className="py-2 pr-3">{r.model || r.variant_code || r.sku_id}</td>
                      <td className="py-2 pr-3">{r.state}</td>
                      <td className="py-2 text-right font-semibold">{r.count ?? r._count ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'receivables' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">Dealer</th>
                    <th className="py-2 pr-3">Credit Limit</th>
                    <th className="py-2 pr-3">Total Invoiced</th>
                    <th className="py-2 pr-3">Paid</th>
                    <th className="py-2 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {receivables.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-3 font-medium">{r.dealer_name || r.name}</td>
                      <td className="py-2 pr-3">{formatINR(r.credit_limit)}</td>
                      <td className="py-2 pr-3">{formatINR(r.total_invoiced ?? r.total)}</td>
                      <td className="py-2 pr-3">{formatINR(r.total_paid ?? r.paid)}</td>
                      <td className="py-2 text-right font-semibold text-amber-400">
                        {formatINR(r.outstanding ?? r.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'suppliers' && isManagement && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">Bill No</th>
                    <th className="py-2 pr-3">Supplier</th>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">Bill Amount</th>
                    <th className="py-2 text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {supplierDues.map((s) => (
                    <tr key={s.receipt_id}>
                      <td className="py-2 pr-3 font-mono">{s.supplier_bill_no}</td>
                      <td className="py-2 pr-3 font-medium">{s.supplier_name}</td>
                      <td className="py-2 pr-3">{s.branch_name}</td>
                      <td className="py-2 pr-3">{formatINR(s.bill_amount)}</td>
                      <td className="py-2 text-right font-semibold text-rose-400">{formatINR(s.due_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'margin' && isManagement && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">Invoice</th>
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 pr-3">Party</th>
                    <th className="py-2 pr-3">Revenue</th>
                    <th className="py-2 pr-3">Cost</th>
                    <th className="py-2 text-right">Gross Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {salesMargin.map((m) => (
                    <tr key={m.invoice_number}>
                      <td className="py-2 pr-3 font-mono">{m.invoice_number}</td>
                      <td className="py-2 pr-3">{m.channel}</td>
                      <td className="py-2 pr-3">{m.party_name}</td>
                      <td className="py-2 pr-3">{formatINR(m.revenue)}</td>
                      <td className="py-2 pr-3">{formatINR(m.cost)}</td>
                      <td className="py-2 text-right font-semibold text-emerald-400">
                        {formatINR(m.gross_margin)} ({m.margin_pct}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
