import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Building2,
  Warehouse,
  LogOut,
  Smartphone,
  ShieldCheck,
  ScanSearch,
  ShieldAlert,
  BarChart3,
  FileClock,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Zap,
  ChevronRight,
  ChevronDown,
  Package,
  QrCode,
  ArrowLeftRight,
  PackagePlus,
  Boxes,
  AlertTriangle,
  Receipt,
  Users,
  Clock,
  CreditCard,
  FileText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../api/client';

interface NavEntry {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  perm: string;
}

const WAREHOUSE_NAV: NavEntry[] = [
  { label: 'Warehouse Dashboard', to: '/warehouse', icon: Warehouse, perm: 'warehouse_dashboard' },
  { label: 'Product Registration', to: '/warehouse/products', icon: PackagePlus, perm: 'product_management' },
  { label: 'Inventory', to: '/warehouse/inventory', icon: Boxes, perm: 'inventory_management' },
  { label: 'Stock Allocation', to: '/warehouse/allocation', icon: Package, perm: 'inventory_management' },
  { label: 'Barcode Generator', to: '/warehouse/barcodes', icon: QrCode, perm: 'barcode_management' },
  { label: 'Damaged Products', to: '/warehouse/damaged', icon: AlertTriangle, perm: 'damaged_stock' },
  { label: 'Warehouse Reports', to: '/warehouse/reports', icon: FileText, perm: 'warehouse_reports' },
  { label: 'IMEI Tracker', to: '/imei-tracker', icon: ScanSearch, perm: 'imei_tracker' },
];

const RETAIL_NAV: NavEntry[] = [
  { label: 'Retail Dashboard', to: '/retail', icon: LayoutDashboard, perm: 'retail_dashboard' },
  { label: 'POS Checkout & Billing', to: '/pos', icon: ShoppingCart, perm: 'retail_pos' },
  { label: 'Inventory', to: '/retail/inventory', icon: Boxes, perm: 'retail_dashboard' },
  { label: 'Sales & Invoices', to: '/retail/invoices', icon: Receipt, perm: 'retail_sales' },
  { label: 'Customers', to: '/retail/customers', icon: Users, perm: 'customer_management' },
  { label: 'Shifts', to: '/retail/shifts', icon: Clock, perm: 'shift_management' },
  { label: 'Returns / Warranty', to: '/retail/returns', icon: ShieldAlert, perm: 'returns_warranty' },
  { label: 'Customer Credit', to: '/retail/credit', icon: CreditCard, perm: 'customer_credit' },
  { label: 'Retail Reports', to: '/retail/reports', icon: FileText, perm: 'retail_reports' },
];

const WHOLESALE_NAV: NavEntry[] = [
  { label: 'Wholesale Dashboard', to: '/wholesale', icon: Building2, perm: 'wholesale_dashboard' },
  { label: 'Catalogue', to: '/wholesale/products', icon: Package, perm: 'wholesale_products' },
  { label: 'Dealers', to: '/wholesale/dealers', icon: Users, perm: 'wholesale_dealers' },
  { label: 'Orders & Scan-to-Cart', to: '/wholesale/orders', icon: ShoppingCart, perm: 'wholesale_orders' },
  { label: 'Bulk Purchases', to: '/wholesale/purchases', icon: PackagePlus, perm: 'wholesale_purchases' },
  { label: 'Wholesale Inventory', to: '/wholesale/inventory', icon: Boxes, perm: 'wholesale_inventory' },
  { label: 'Wholesale IMEI Tracker', to: '/wholesale/imei', icon: ScanSearch, perm: 'wholesale_orders' },
  { label: 'Invoices', to: '/wholesale/invoices', icon: Receipt, perm: 'wholesale_invoices' },
  { label: 'Payments', to: '/wholesale/payments', icon: CreditCard, perm: 'wholesale_payments' },
  { label: 'Credit & Receivables', to: '/wholesale/credit', icon: FileText, perm: 'wholesale_credit' },
  { label: 'Warranty Management', to: '/wholesale/warranty', icon: ShieldAlert, perm: 'wholesale_returns' },
  { label: 'Returns Management', to: '/wholesale/returns', icon: ArrowLeftRight, perm: 'wholesale_returns' },
];

const ADMIN_NAV: NavEntry[] = [
  { label: 'Command Centre', to: '/management', icon: ShieldCheck, perm: 'staff_management' },
  { label: 'Expenses', to: '/management/expenses', icon: CreditCard, perm: 'staff_management' },
  { label: 'Branches', to: '/management/branches', icon: Building2, perm: 'staff_management' },
  { label: 'Users & Roles', to: '/management/users', icon: Users, perm: 'staff_management' },
  { label: 'SKUs & Pricing', to: '/management/skus', icon: Package, perm: 'staff_management' },
  { label: 'Approvals', to: '/management/approvals', icon: ShieldAlert, perm: 'staff_management' },
  { label: 'Receivables & Margin', to: '/management/reports', icon: FileText, perm: 'staff_management' },
  { label: 'Audit Logs', to: '/management/audit', icon: FileClock, perm: 'staff_management' },
  { label: 'BI & Insights', to: '/bi', icon: BarChart3, perm: 'bi_insights' },
  { label: 'Audit Trail', to: '/audit', icon: FileClock, perm: 'audit_trail' },
];

export function Layout({
  children,
  title,
  breadcrumb,
  headerSlot,
}: {
  children: React.ReactNode;
  title: string;
  breadcrumb?: string[];
  headerSlot?: React.ReactNode;
}) {
  const { user, logout, hasPermission } = useAuth();
  const { theme, toggleTheme, sidebarCollapsed, setSidebarCollapsed } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [quickOpen, setQuickOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(
    () => location.pathname.startsWith('/management') || location.pathname === '/bi' || location.pathname === '/audit'
  );
  const [warehouseOpen, setWarehouseOpen] = useState(
    () => location.pathname.startsWith('/warehouse') || location.pathname === '/imei-tracker'
  );
  const [retailOpen, setRetailOpen] = useState(
    () => location.pathname.startsWith('/retail') || location.pathname === '/pos' || location.pathname === '/warranty'
  );
  const [wholesaleOpen, setWholesaleOpen] = useState(
    () => location.pathname.startsWith('/wholesale')
  );

  const hasAnyRetail =
    hasPermission('retail_dashboard') ||
    hasPermission('retail_pos') ||
    hasPermission('retail_billing') ||
    hasPermission('retail_sales');
  const hasAnyWholesale =
    hasPermission('wholesale_dashboard') ||
    hasPermission('wholesale_desk') ||
    hasPermission('wholesale_orders') ||
    hasPermission('wholesale_dealers');
  const hasAnyWarehouse =
    hasPermission('warehouse_dashboard') ||
    hasPermission('product_management') ||
    hasPermission('device_registration') ||
    hasPermission('inventory_management') ||
    hasPermission('stock_receiving') ||
    hasPermission('stock_transfers') ||
    hasPermission('barcode_management') ||
    hasPermission('damaged_stock') ||
    hasPermission('warehouse_reports');
  const visibleWarehouse = hasAnyWarehouse ? WAREHOUSE_NAV.filter((i) => hasPermission(i.perm) || i.to === '/warehouse') : [];
  const visibleRetail = hasAnyRetail ? RETAIL_NAV.filter((i) => hasPermission(i.perm) || i.to === '/retail') : [];
  const visibleWholesale = hasAnyWholesale
    ? WHOLESALE_NAV.filter((i) => hasPermission(i.perm) || hasPermission('wholesale_desk') || i.to === '/wholesale')
    : [];
  const visibleAdmin = ADMIN_NAV.filter((i) => hasPermission(i.perm));

  const handleLogout = async () => {
    await api.post('/auth/logout').catch(() => {});
    logout();
    navigate('/login');
  };

  const renderLink = (item: NavEntry) => {
    const Icon = item.icon;
    const active = location.pathname === item.to;
    return (
      <Link
        key={item.to}
        to={item.to}
        title={item.label}
        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
          active
            ? 'bg-gradient-to-r from-indigo-600/90 via-purple-600/80 to-cyan-600/60 text-white shadow-lg shadow-indigo-500/20 border border-white/10'
            : 'text-slate-400 hover:bg-white/5 hover:text-white'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  const renderSection = (
    label: string,
    SectionIcon: React.ComponentType<{ className?: string }>,
    items: NavEntry[],
    isOpen: boolean,
    onToggle: () => void
  ) => {
    if (items.length === 0) return null;
    const hasActiveChild = items.some((i) => location.pathname === i.to);
    const highlighted = isOpen || hasActiveChild;

    return (
      <div className="space-y-1">
        {!sidebarCollapsed && (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isOpen}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              highlighted
                ? 'text-cyan-400 bg-white/[0.04]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <SectionIcon className={`w-4 h-4 shrink-0 ${highlighted ? 'text-cyan-400' : 'text-slate-400'}`} />
              <span className="truncate tracking-wide">{label}</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                isOpen ? 'rotate-180 text-cyan-400' : 'rotate-0 text-slate-400'
              }`}
            />
          </button>
        )}
        {(isOpen || sidebarCollapsed) && (
          <div className={sidebarCollapsed ? 'space-y-1' : 'pl-2.5 ml-2.5 border-l border-slate-800/80 space-y-0.5'}>
            {items.map(renderLink)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-screen overflow-hidden print:h-auto print:overflow-visible flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarCollapsed ? 'w-16' : 'w-60'
        } h-screen sticky top-0 bg-[#060a14] border-r border-slate-800/80 text-white flex flex-col shrink-0 transition-all duration-200 print:hidden`}
      >
        <div className="h-12 px-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/30 shrink-0">
              <Smartphone className="w-5 h-5 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-display font-bold tracking-tight text-sm truncate">Vivo ERP</div>
                <div className="text-[10px] text-cyan-300/80 font-medium tracking-wide uppercase truncate">
                  {user?.role === 'MANAGEMENT'
                    ? 'Admin Portal'
                    : user?.role === 'WHOLESALE'
                    ? 'Wholesale Portal'
                    : 'Warehouse Portal'}
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto sidebar-scroll">
          {renderSection('Administration', ShieldCheck, visibleAdmin, adminOpen, () => setAdminOpen((v) => !v))}
          {renderSection('Warehouse', Warehouse, visibleWarehouse, warehouseOpen, () => setWarehouseOpen((v) => !v))}
          {renderSection('Retail', ShoppingCart, visibleRetail, retailOpen, () => setRetailOpen((v) => !v))}
          {renderSection('Wholesale', Building2, visibleWholesale, wholesaleOpen, () => setWholesaleOpen((v) => !v))}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-2 py-2 rounded-xl bg-white/5 border border-white/5 text-xs space-y-0.5">
              <div className="flex items-center gap-1.5 text-cyan-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="font-semibold uppercase tracking-wide text-[10px]">
                  {user?.custom_role_name || user?.role}
                </span>
              </div>
              <div className="font-medium text-white truncate">{user?.name}</div>
              <div className="text-slate-400 text-[11px] truncate">
                {user?.branch?.code} • {user?.branch?.type}
              </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 text-xs font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            {!sidebarCollapsed && 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden print:h-auto print:overflow-visible">
        <header className="h-12 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-4 flex items-center justify-between gap-3 shrink-0 z-30 print:hidden">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
              <span>Vivo ERP</span>
              {(breadcrumb || [title]).map((b, i) => (
                <React.Fragment key={i}>
                  <ChevronRight className="w-3 h-3" />
                  <span className={i === (breadcrumb || [title]).length - 1 ? 'text-cyan-400 font-medium' : ''}>
                    {b}
                  </span>
                </React.Fragment>
              ))}
            </div>
            <h1 className="text-sm font-display font-bold truncate leading-tight">{title}</h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {headerSlot}

            <div className="relative">
              <button
                onClick={() => setQuickOpen((v) => !v)}
                className="erp-btn-ghost py-1.5 px-2.5"
                title="Quick Actions"
              >
                <Zap className="w-4 h-4 text-purple-400" />
                <span className="hidden md:inline">Quick</span>
              </button>
              {quickOpen && (
                <div
                  onMouseLeave={() => setQuickOpen(false)}
                  className="absolute right-0 mt-2 w-48 erp-card p-1.5 z-50 text-xs"
                >
                  {hasPermission('retail_pos') && (
                    <button
                      onClick={() => {
                        setQuickOpen(false);
                        navigate('/pos');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-indigo-500/10"
                    >
                      New Retail Sale
                    </button>
                  )}
                  {hasPermission('imei_tracker') && (
                    <button
                      onClick={() => {
                        setQuickOpen(false);
                        navigate('/imei-tracker');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-indigo-500/10"
                    >
                      Track IMEI / Barcode
                    </button>
                  )}
                  {hasPermission('product_management') && (
                    <button
                      onClick={() => {
                        setQuickOpen(false);
                        navigate('/warehouse/products');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-indigo-500/10"
                    >
                      Register Product & Stock
                    </button>
                  )}
                  {hasPermission('returns_warranty') && (
                    <button
                      onClick={() => {
                        setQuickOpen(false);
                        navigate('/warranty');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-indigo-500/10"
                    >
                      Warranty & Returns
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="erp-btn-ghost p-2"
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 overflow-y-auto overflow-x-hidden print:overflow-visible">{children}</main>
      </div>
    </div>
  );
}
