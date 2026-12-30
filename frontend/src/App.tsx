import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { LoginPage } from './pages/LoginPage';
import { ManagementDashboard } from './pages/ManagementDashboard';
import { RetailPOSPage } from './pages/RetailPOSPage';
import { WholesaleDeskPage } from './pages/WholesaleDeskPage';
import { WarehousePage } from './pages/WarehousePage';
import { IMEITrackerPage } from './pages/IMEITrackerPage';
import { WarrantyReturnsPage } from './pages/WarrantyReturnsPage';
import { WholesaleWarrantyPage } from './pages/WholesaleWarrantyPage';
import { WholesaleReturnsPage } from './pages/WholesaleReturnsPage';
import { BIInsightsPage } from './pages/BIInsightsPage';
import { AuditTrailPage } from './pages/AuditTrailPage';

function getHomePath(user: ReturnType<typeof useAuth>['user'], hasPermission: (k: string) => boolean) {
  if (!user) return '/login';
  if (user.role === 'MANAGEMENT') return '/management';
  if (hasPermission('warehouse_dashboard')) return '/warehouse';
  if (hasPermission('retail_pos')) return '/pos';
  if (hasPermission('retail_dashboard')) return '/retail';
  if (hasPermission('wholesale_desk')) return '/wholesale';
  return '/warehouse';
}

function ProtectedRoute({ perm, children }: { perm?: string | string[]; children: React.ReactNode }) {
  const { user, hasPermission } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (perm) {
    const allowed = Array.isArray(perm) ? perm.some((p) => hasPermission(p)) : hasPermission(perm);
    if (!allowed) {
      return <Navigate to={getHomePath(user, hasPermission)} replace />;
    }
  }
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, hasPermission } = useAuth();
  return <Navigate to={getHomePath(user, hasPermission)} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<HomeRedirect />} />

              {/* Admin & Management */}
              <Route path="/management" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="overview" /></ProtectedRoute>} />
              <Route path="/management/expenses" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="expenses" /></ProtectedRoute>} />
              <Route path="/management/branches" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="branches" /></ProtectedRoute>} />
              <Route path="/management/users" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="users" /></ProtectedRoute>} />
              <Route path="/management/skus" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="skus" /></ProtectedRoute>} />
              <Route path="/management/approvals" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="approvals" /></ProtectedRoute>} />
              <Route path="/management/reports" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="reports" /></ProtectedRoute>} />
              <Route path="/management/audit" element={<ProtectedRoute perm="staff_management"><ManagementDashboard initialTab="audit" /></ProtectedRoute>} />
              {/* Wholesale Portal */}
              <Route path="/wholesale" element={<ProtectedRoute perm="wholesale_dashboard"><WholesaleDeskPage initialTab="dashboard" /></ProtectedRoute>} />
              <Route path="/wholesale/products" element={<ProtectedRoute perm="wholesale_products"><WholesaleDeskPage initialTab="products" /></ProtectedRoute>} />
              <Route path="/wholesale/dealers" element={<ProtectedRoute perm="wholesale_dealers"><WholesaleDeskPage initialTab="dealers" /></ProtectedRoute>} />
              <Route path="/wholesale/orders" element={<ProtectedRoute perm="wholesale_orders"><WholesaleDeskPage initialTab="orders" /></ProtectedRoute>} />
              <Route path="/wholesale/purchases" element={<ProtectedRoute perm={['wholesale_purchases', 'wholesale_desk']}><WholesaleDeskPage initialTab="purchases" /></ProtectedRoute>} />
              <Route path="/wholesale/inventory" element={<ProtectedRoute perm="wholesale_inventory"><WholesaleDeskPage initialTab="inventory" /></ProtectedRoute>} />
              <Route path="/wholesale/imei" element={<ProtectedRoute perm="wholesale_orders"><WholesaleDeskPage initialTab="imei" /></ProtectedRoute>} />
              <Route path="/wholesale/dispatch" element={<ProtectedRoute perm="wholesale_dispatch"><WholesaleDeskPage initialTab="dispatch" /></ProtectedRoute>} />
              <Route path="/wholesale/invoices" element={<ProtectedRoute perm="wholesale_invoices"><WholesaleDeskPage initialTab="invoices" /></ProtectedRoute>} />
              <Route path="/wholesale/payments" element={<ProtectedRoute perm="wholesale_payments"><WholesaleDeskPage initialTab="payments" /></ProtectedRoute>} />
              <Route path="/wholesale/credit" element={<ProtectedRoute perm="wholesale_credit"><WholesaleDeskPage initialTab="receivables" /></ProtectedRoute>} />
              <Route path="/wholesale/warranty" element={<ProtectedRoute perm="wholesale_returns"><WholesaleWarrantyPage /></ProtectedRoute>} />
              <Route path="/wholesale/returns" element={<ProtectedRoute perm="wholesale_returns"><WholesaleReturnsPage /></ProtectedRoute>} />
              <Route path="/wholesale/analytics" element={<ProtectedRoute perm="wholesale_analytics"><BIInsightsPage /></ProtectedRoute>} />
              <Route path="/bi" element={<ProtectedRoute perm="bi_insights"><BIInsightsPage /></ProtectedRoute>} />
              <Route path="/audit" element={<ProtectedRoute perm="audit_trail"><AuditTrailPage /></ProtectedRoute>} />

              {/* Warehouse Management Submodule */}
              <Route path="/warehouse" element={<ProtectedRoute perm="warehouse_dashboard"><WarehousePage initialTab="dashboard" /></ProtectedRoute>} />
              <Route path="/warehouse/products" element={<ProtectedRoute perm="product_management"><WarehousePage initialTab="products" /></ProtectedRoute>} />
              <Route path="/warehouse/inventory" element={<ProtectedRoute perm="inventory_management"><WarehousePage initialTab="inventory" /></ProtectedRoute>} />
              <Route path="/warehouse/allocation" element={<ProtectedRoute perm="inventory_management"><WarehousePage initialTab="allocation" /></ProtectedRoute>} />
              <Route path="/warehouse/barcodes" element={<ProtectedRoute perm="barcode_management"><WarehousePage initialTab="barcodes" /></ProtectedRoute>} />
              <Route path="/warehouse/damaged" element={<ProtectedRoute perm="damaged_stock"><WarehousePage initialTab="damaged" /></ProtectedRoute>} />
              <Route path="/warehouse/reports" element={<ProtectedRoute perm="warehouse_reports"><WarehousePage initialTab="reports" /></ProtectedRoute>} />
              <Route path="/imei-tracker" element={<ProtectedRoute perm="imei_tracker"><IMEITrackerPage /></ProtectedRoute>} />

              {/* Retail Management Submodule (Inside Unified Warehouse Portal) */}
              <Route path="/retail" element={<ProtectedRoute perm="retail_dashboard"><RetailPOSPage initialTab="dashboard" /></ProtectedRoute>} />
              <Route path="/pos" element={<ProtectedRoute perm="retail_pos"><RetailPOSPage initialTab="pos" /></ProtectedRoute>} />
              <Route path="/retail/inventory" element={<ProtectedRoute perm="retail_dashboard"><RetailPOSPage initialTab="inventory" /></ProtectedRoute>} />
              <Route path="/retail/sales" element={<ProtectedRoute perm="retail_sales"><RetailPOSPage initialTab="sales" /></ProtectedRoute>} />
              <Route path="/retail/customers" element={<ProtectedRoute perm="customer_management"><RetailPOSPage initialTab="customers" /></ProtectedRoute>} />
              <Route path="/retail/billing" element={<ProtectedRoute perm="retail_billing"><RetailPOSPage initialTab="pos" /></ProtectedRoute>} />
              <Route path="/retail/invoices" element={<ProtectedRoute perm="invoices_reprint"><RetailPOSPage initialTab="invoices" /></ProtectedRoute>} />
              <Route path="/retail/shifts" element={<ProtectedRoute perm="shift_management"><RetailPOSPage initialTab="shift" /></ProtectedRoute>} />
              <Route path="/retail/returns" element={<ProtectedRoute perm="returns_warranty"><RetailPOSPage initialTab="returns" /></ProtectedRoute>} />
              <Route path="/warranty" element={<ProtectedRoute perm="returns_warranty"><WarrantyReturnsPage /></ProtectedRoute>} />
              <Route path="/retail/credit" element={<ProtectedRoute perm="customer_credit"><RetailPOSPage initialTab="credit" /></ProtectedRoute>} />
              <Route path="/retail/reports" element={<ProtectedRoute perm="retail_reports"><RetailPOSPage initialTab="reports" /></ProtectedRoute>} />

              <Route path="*" element={<HomeRedirect />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
