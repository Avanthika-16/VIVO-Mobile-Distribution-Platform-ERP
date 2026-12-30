import React, { useEffect, useState } from 'react';
import {
  FileClock,
  Download,
  Search,
  RotateCcw,
  Eye,
  X,
  Activity,
  CalendarClock,
  Users,
  Boxes,
  IndianRupee,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { EmptyState } from './UI';
import { api, downloadFile, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import {
  formatAuditDescription,
  formatFieldLabel,
  formatFieldValue,
  getActionBadgeClass,
} from '../utils/auditFormatter';

export function AuditLogsPanel() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    total_activities: 0,
    todays_activities: 0,
    user_management: 0,
    inventory_operations: 0,
    sales_payments: 0,
  });
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    user_search: '',
    entity_search: '',
    action: '',
    role: 'ALL',
    from: '',
    to: '',
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  const buildQueryString = (targetPage = page, targetLimit = limit, activeFilters = filters) => {
    const params = new URLSearchParams();
    params.set('paginated', 'true');
    params.set('page', String(targetPage));
    params.set('limit', String(targetLimit));
    if (activeFilters.user_search.trim()) params.set('user_search', activeFilters.user_search.trim());
    if (activeFilters.entity_search.trim()) params.set('entity_search', activeFilters.entity_search.trim());
    if (activeFilters.action.trim()) params.set('action', activeFilters.action.trim());
    if (activeFilters.role !== 'ALL') params.set('role', activeFilters.role);
    if (activeFilters.from) params.set('from', activeFilters.from);
    if (activeFilters.to) params.set('to', activeFilters.to);
    return params.toString();
  };

  const loadLogs = async (targetPage = page, targetLimit = limit, activeFilters = filters) => {
    setLoading(true);
    try {
      const qs = buildQueryString(targetPage, targetLimit, activeFilters);
      const { data } = await api.get(`/audit-logs?${qs}`);
      setLogs(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs(1, limit, filters);
  }, []);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadLogs(1, limit, filters);
  };

  const handleResetFilters = () => {
    const reset = {
      user_search: '',
      entity_search: '',
      action: '',
      role: 'ALL',
      from: '',
      to: '',
    };
    setFilters(reset);
    setPage(1);
    loadLogs(1, limit, reset);
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      if (filters.user_search.trim()) params.set('user_search', filters.user_search.trim());
      if (filters.entity_search.trim()) params.set('entity_search', filters.entity_search.trim());
      if (filters.action.trim()) params.set('action', filters.action.trim());
      if (filters.role !== 'ALL') params.set('role', filters.role);
      if (filters.from) params.set('from', filters.from);
      if (filters.to) params.set('to', filters.to);
      const qs = params.toString();
      await downloadFile(`/reports/export/audit${qs ? `?${qs}` : ''}`, 'vivo-erp-audit.csv');
      showToast('Audit trail CSV exported', 'success');
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. 5 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Total Activities', value: summary.total_activities, icon: Activity, color: 'text-sky-400' },
          { label: "Today's Activities", value: summary.todays_activities, icon: CalendarClock, color: 'text-cyan-400' },
          { label: 'User Management', value: summary.user_management, icon: Users, color: 'text-purple-400' },
          { label: 'Inventory Operations', value: summary.inventory_operations, icon: Boxes, color: 'text-indigo-400' },
          { label: 'Sales & Payments', value: summary.sales_payments, icon: IndianRupee, color: 'text-emerald-400' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="erp-card p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] text-[var(--text-muted)]">{k.label}</span>
                <Icon className={`w-4 h-4 ${k.color}`} />
              </div>
              <div className="text-2xl font-bold">{k.value}</div>
            </div>
          );
        })}
      </div>

      {/* 2. Working Filter Toolbar + Export CSV */}
      <form onSubmit={handleApplyFilters} className="erp-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={filters.user_search}
              onChange={(e) => setFilters({ ...filters, user_search: e.target.value })}
              placeholder="Search user name / email..."
              className="erp-input w-full pl-8 text-xs"
            />
          </div>
          <input
            value={filters.entity_search}
            onChange={(e) => setFilters({ ...filters, entity_search: e.target.value })}
            placeholder="Search entity or ID..."
            className="erp-input w-full text-xs"
          />
          <input
            value={filters.action}
            onChange={(e) => setFilters({ ...filters, action: e.target.value })}
            placeholder="Action (e.g. SALE, PAYMENT)..."
            className="erp-input w-full text-xs"
          />
          <select
            value={filters.role}
            onChange={(e) => setFilters({ ...filters, role: e.target.value })}
            className="erp-input w-full text-xs"
          >
            <option value="ALL">All Roles</option>
            <option value="MANAGEMENT">Admin (MANAGEMENT)</option>
            <option value="WAREHOUSE">Warehouse</option>
            <option value="WHOLESALE">Wholesale</option>
            <option value="CASHIER">Retail Cashier</option>
          </select>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            className="erp-input w-full text-xs"
            title="From Date"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            className="erp-input w-full text-xs"
            title="To Date"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={handleExport} className="erp-btn-ghost text-xs py-1.5 px-3">
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Export CSV
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleResetFilters} className="erp-btn-ghost text-xs py-1.5 px-3">
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters
            </button>
            <button type="submit" className="erp-btn-primary text-xs py-1.5 px-4">
              Apply Filters
            </button>
          </div>
        </div>
      </form>

      {/* 3. Audit Log Table */}
      <div className="erp-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <FileClock className="w-4 h-4 text-cyan-400" />
            System Audit Logs ({total})
          </h3>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>Rows per page:</span>
            <select
              value={limit}
              onChange={(e) => {
                const nextLimit = Number(e.target.value);
                setLimit(nextLimit);
                setPage(1);
                loadLogs(1, nextLimit, filters);
              }}
              className="erp-input text-xs py-1"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <EmptyState title="No audit entries found" subtitle="Try adjusting your search or filter criteria." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase">
                  <tr>
                    <th className="py-2.5 pr-3 w-40">Timestamp</th>
                    <th className="py-2.5 pr-3 w-40">User / Actor</th>
                    <th className="py-2.5 pr-3 w-28">Role</th>
                    <th className="py-2.5 pr-3 w-48">Action</th>
                    <th className="py-2.5 pr-3 w-36">Entity</th>
                    <th className="py-2.5 pr-3">Details</th>
                    <th className="py-2.5 text-right w-28"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {logs.map((l) => (
                    <tr key={l.log_id} className="hover:bg-white/[0.03] transition">
                      <td className="py-3 pr-3 whitespace-nowrap text-[var(--text-muted)]">
                        {new Date(l.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-medium truncate max-w-[155px]">{l.user?.name || 'System'}</div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[155px]">
                          {l.user?.email || 'automated'}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/5 border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          {l.user?.role || 'SYSTEM'}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border font-mono ${getActionBadgeClass(
                            l.action
                          )}`}
                        >
                          {l.action}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-medium">{l.entity_name}</div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] truncate max-w-[125px]">
                          {l.entity_id}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[var(--text-secondary)]">
                        {formatAuditDescription(l)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(l)}
                          className="erp-btn-ghost py-1 px-2.5 text-xs text-cyan-400 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Backend Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <div className="text-[var(--text-muted)]">
                Showing page <span className="font-semibold text-[var(--text-primary)]">{page}</span> of{' '}
                <span className="font-semibold text-[var(--text-primary)]">{totalPages}</span> ({total} total records)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    const prev = page - 1;
                    setPage(prev);
                    loadLogs(prev, limit, filters);
                  }}
                  className="erp-btn-ghost py-1.5 px-3 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    const next = page + 1;
                    setPage(next);
                    loadLogs(next, limit, filters);
                  }}
                  className="erp-btn-ghost py-1.5 px-3 text-xs disabled:opacity-40"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Activity Details Side Panel */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] p-6 flex flex-col justify-between overflow-y-auto shadow-2xl">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <FileClock className="w-4 h-4 text-cyan-400" />
                  Audit Activity Details
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="text-[var(--text-muted)] hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-xs text-[var(--text-primary)]">
                {formatAuditDescription(selectedLog)}
              </div>

              <div className="space-y-3 text-xs bg-[var(--bg-surface-2)] p-4 rounded-xl border border-[var(--border-subtle)]">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Activity ID</span>
                  <span className="font-mono text-[11px] text-right break-all">{selectedLog.log_id}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Timestamp</span>
                  <span>{new Date(selectedLog.created_at).toLocaleString()}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Actor Name</span>
                  <span className="font-semibold">{selectedLog.user?.name || 'System'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Actor Role</span>
                  <span>{selectedLog.user?.role || 'SYSTEM'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Action Performed</span>
                  <span className="font-mono text-cyan-400 font-semibold">{selectedLog.action}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Entity Type</span>
                  <span>{selectedLog.entity_name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Entity ID</span>
                  <span className="font-mono text-[11px] text-right break-all">{selectedLog.entity_id}</span>
                </div>
                {selectedLog.reason && (
                  <div className="pt-2 border-t border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)] mb-0.5">Reason / Description</div>
                    <div>{selectedLog.reason}</div>
                  </div>
                )}
              </div>

              {selectedLog.metadata && typeof selectedLog.metadata === 'object' && Object.keys(selectedLog.metadata).length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-cyan-400">Structured Metadata</div>
                  <div className="space-y-2 text-xs bg-[var(--bg-surface-2)] p-4 rounded-xl border border-[var(--border-subtle)]">
                    {Object.entries(selectedLog.metadata as Record<string, unknown>).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3">
                        <span className="text-[var(--text-muted)] shrink-0">{formatFieldLabel(k)}</span>
                        <span className="font-medium text-right break-words">{formatFieldValue(k, v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] mt-6">
              <button type="button" onClick={() => setSelectedLog(null)} className="erp-btn-primary w-full text-xs">
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
