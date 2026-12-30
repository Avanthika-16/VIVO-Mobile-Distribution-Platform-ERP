import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Receipt,
  Users,
  Clock,
  Smartphone,
  Boxes,
  ShieldAlert,
  IndianRupee,
  AlertTriangle,
  Activity,
  X,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api, downloadFile, formatINR, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';

export function RetailDashboardPanel() {
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('/retail/dashboard');
      setData(res.data);
    } catch (e) {
      showToast(getApiError(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading || !data) {
    return (
      <div className="py-12 text-center text-xs text-[var(--text-muted)]">
        Loading Retail Dashboard...
      </div>
    );
  }

  const { kpis, sales_analytics, recent_sales, inventory_overview, recent_activities, shift_summary } = data;

  return (
    <div className="space-y-5">
      {/* ROW 1: Dashboard Summary Cards (8 KPIs) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Retail Revenue', value: formatINR(kpis.total_revenue), icon: TrendingUp, color: 'text-emerald-400' },
          { label: 'Retail Invoices', value: kpis.retail_invoices, icon: Receipt, color: 'text-sky-400' },
          { label: 'Registered Customers', value: kpis.registered_customers, icon: Users, color: 'text-cyan-400' },
          { label: 'Active Shift', value: kpis.active_shift, icon: Clock, color: 'text-indigo-400' },
          { label: 'Total Devices Sold', value: kpis.total_devices_sold, icon: Smartphone, color: 'text-purple-400' },
          { label: 'Available Store Inventory', value: kpis.available_inventory, icon: Boxes, color: 'text-emerald-400' },
          { label: 'Pending Warranty Claims', value: kpis.pending_warranty_claims, icon: ShieldAlert, color: 'text-amber-400' },
          { label: "Today's Sales", value: formatINR(kpis.todays_sales), icon: IndianRupee, color: 'text-cyan-300' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="erp-card p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] text-[var(--text-muted)]">{k.label}</span>
                <Icon className={`w-4 h-4 ${k.color}`} />
              </div>
              <div className="text-xl font-bold">{k.value}</div>
            </div>
          );
        })}
      </div>

      {/* ROW 2: Sales Analytics (Left, 2 cols) + Top-Selling Products (Right, 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 erp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-sm">Sales Analytics</h3>
            <div className="flex flex-wrap gap-3 text-xs">
              <div className="px-3 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Daily: </span>
                <span className="font-semibold text-cyan-400">{formatINR(sales_analytics.daily_sales)}</span>
              </div>
              <div className="px-3 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Weekly: </span>
                <span className="font-semibold text-indigo-400">{formatINR(sales_analytics.weekly_sales)}</span>
              </div>
              <div className="px-3 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Monthly: </span>
                <span className="font-semibold text-emerald-400">{formatINR(sales_analytics.monthly_sales)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-56">
              <div className="text-[11px] text-[var(--text-muted)] mb-2">Revenue Trend</div>
              {sales_analytics.revenue_trend.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[var(--text-muted)]">
                  No revenue data recorded yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="90%">
                  <LineChart data={sales_analytics.revenue_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8, fontSize: 12 }}
                      formatter={(v: any) => formatINR(v)}
                    />
                    <Line type="monotone" dataKey="revenue" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="h-56">
              <div className="text-[11px] text-[var(--text-muted)] mb-2">Sales by Product Model</div>
              {sales_analytics.sales_by_model.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[var(--text-muted)]">
                  No model sales recorded yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="90%">
                  <BarChart data={sales_analytics.sales_by_model}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="model" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8, fontSize: 12 }}
                      formatter={(v: any) => formatINR(v)}
                    />
                    <Bar dataKey="revenue" fill="#818cf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Top-Selling Products */}
        <div className="erp-card p-5 space-y-3">
          <h3 className="font-bold text-sm">Top-Selling Vivo Models</h3>
          {sales_analytics.sales_by_model.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              No retail product sales recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sales_analytics.sales_by_model.map((m: any, idx: number) => (
                <div key={m.model} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {idx + 1}. {m.model}
                    </span>
                    <span className="font-semibold text-cyan-400">{formatINR(m.revenue)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>{m.units} unit(s) sold</span>
                    <span>{m.contribution_pct}% share</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-full"
                      style={{ width: `${Math.max(6, m.contribution_pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ROW 3: Recent Sales Table (Left, 2 cols) + Inventory Overview (Right, 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 erp-card p-5 space-y-3">
          <h3 className="font-bold text-sm">Recent Retail Sales</h3>
          {recent_sales.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No retail transactions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                  <tr>
                    <th className="py-2 pr-3">Invoice</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">IMEI</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Payment</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {recent_sales.map((s: any) => (
                    <tr
                      key={s.invoice_id}
                      onClick={() => setSelectedInvoice(s)}
                      className="hover:bg-white/5 cursor-pointer transition"
                    >
                      <td className="py-2.5 pr-3 font-mono font-semibold text-cyan-400">{s.invoice_number}</td>
                      <td className="py-2.5 pr-3">{s.customer_name}</td>
                      <td className="py-2.5 pr-3 font-medium">{s.product}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{s.imei}</td>
                      <td className="py-2.5 pr-3 text-[var(--text-muted)]">
                        {new Date(s.sale_date).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 pr-3">{s.payment_method}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{formatINR(s.total_amount)}</td>
                      <td className="py-2.5">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold">
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inventory Overview */}
        <div className="erp-card p-5 space-y-4">
          <h3 className="font-bold text-sm">Store Inventory Overview</h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[10px] text-[var(--text-muted)]">Total Allocated</div>
              <div className="text-lg font-bold">{inventory_overview.total_allocated}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[10px] text-[var(--text-muted)]">Available</div>
              <div className="text-lg font-bold text-emerald-400">{inventory_overview.available}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[10px] text-[var(--text-muted)]">Sold</div>
              <div className="text-lg font-bold text-indigo-400">{inventory_overview.sold}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]">
              <div className="text-[10px] text-[var(--text-muted)]">Reserved / Damaged</div>
              <div className="text-lg font-bold text-amber-400">
                {inventory_overview.reserved} / <span className="text-rose-400">{inventory_overview.damaged}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold flex items-center gap-1.5 text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              Low-Stock Alerts ({inventory_overview.low_stock_alerts.length})
            </div>
            {inventory_overview.low_stock_alerts.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">All store models are adequately stocked.</div>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {inventory_overview.low_stock_alerts.map((a: any) => (
                  <div
                    key={a.variant_code}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20"
                  >
                    <span className="truncate">{a.model}</span>
                    <span className="font-semibold text-amber-400 shrink-0">{a.available} left</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ROW 4: Recent Activities (Left, 2 cols) + Shift Summary (Right, 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 erp-card p-5 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            Recent Store Activities
          </h3>
          {recent_activities.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">No recent activities recorded.</div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recent_activities.map((act: any, idx: number) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{act.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">{act.detail}</div>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] shrink-0">
                    {new Date(act.timestamp).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Shift Information */}
        <div className="erp-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" />
              Shift Summary
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                shift_summary.status === 'OPEN'
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-slate-500/15 text-slate-300 border-slate-500/30'
              }`}
            >
              {shift_summary.status}
            </span>
          </div>
          <div className="space-y-2 text-xs bg-[var(--bg-surface-2)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Cashier</span>
              <span className="font-medium">{shift_summary.cashier_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Opening Time</span>
              <span>{shift_summary.opened_at ? new Date(shift_summary.opened_at).toLocaleString() : '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Total Transactions</span>
              <span className="font-semibold">{shift_summary.total_transactions}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Cash Collected</span>
              <span className="font-semibold text-emerald-400">{formatINR(shift_summary.cash_collected)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[var(--border-subtle)] font-bold text-cyan-400">
              <span>Expected Closing</span>
              <span>{formatINR(shift_summary.expected_closing_balance)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Detail Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="erp-card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-cyan-400 font-mono">{selectedInvoice.invoice_number}</h3>
              <button type="button" onClick={() => setSelectedInvoice(null)} className="text-[var(--text-muted)] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-1.5 bg-[var(--bg-surface-2)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
              <div><span className="text-[var(--text-muted)]">Customer:</span> {selectedInvoice.customer_name}</div>
              <div><span className="text-[var(--text-muted)]">Sale Date:</span> {new Date(selectedInvoice.sale_date).toLocaleString()}</div>
              <div><span className="text-[var(--text-muted)]">Payment:</span> {selectedInvoice.payment_method}</div>
              <div><span className="text-[var(--text-muted)]">Total:</span> <span className="font-bold text-emerald-400">{formatINR(selectedInvoice.total_amount)}</span></div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Line Items</div>
              {selectedInvoice.lines.map((l: any, i: number) => (
                <div key={i} className="flex justify-between text-xs p-2 rounded-lg bg-white/5">
                  <div>
                    <div className="font-medium">{l.model}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.imei}</div>
                  </div>
                  <div className="font-semibold">{formatINR(l.price)}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => downloadFile(`/invoices/${selectedInvoice.invoice_id}/pdf`, `${selectedInvoice.invoice_number}.pdf`)}
                className="erp-btn-primary text-xs inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
