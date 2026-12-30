import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client';

export type UserRole = 'MANAGEMENT' | 'CASHIER' | 'WHOLESALE' | 'WAREHOUSE';

export interface AuthUser {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  custom_role_id?: string | null;
  custom_role_name?: string | null;
  permissions?: string[];
  branch_id: string;
  branch: {
    branch_id: string;
    name: string;
    code: string;
    type: 'STORE' | 'WAREHOUSE';
  };
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  hasPermission: (key: string) => boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('vivo_erp_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('vivo_erp_token'));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (token && !user) {
      setLoading(true);
      api
        .get('/auth/me')
        .then((res) => {
          setUser(res.data);
          localStorage.setItem('vivo_erp_user', JSON.stringify(res.data));
        })
        .catch(() => {
          localStorage.removeItem('vivo_erp_token');
          localStorage.removeItem('vivo_erp_user');
          setToken(null);
          setUser(null);
        })
        .finally(() => setLoading(false));
    }
  }, [token, user]);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    const { token: newToken, user: newUser } = res.data;
    localStorage.setItem('vivo_erp_token', newToken);
    localStorage.setItem('vivo_erp_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    return newUser;
  };

  const logout = () => {
    localStorage.removeItem('vivo_erp_token');
    localStorage.removeItem('vivo_erp_user');
    setToken(null);
    setUser(null);
  };

  const hasPermission = (key: string) => {
    if (!user) return false;
    if (user.role === 'MANAGEMENT') return true;
    if (Array.isArray(user.permissions) && user.permissions.length > 0) {
      return user.permissions.includes(key);
    }
    if (user.role === 'CASHIER') {
      return ['retail_dashboard', 'retail_pos', 'retail_sales', 'customer_management', 'retail_billing', 'invoices_reprint', 'shift_management', 'returns_warranty', 'imei_tracker'].includes(key);
    }
    if (user.role === 'WAREHOUSE') {
      return ['warehouse_dashboard', 'product_management', 'device_registration', 'inventory_management', 'stock_receiving', 'stock_transfers', 'imei_tracker', 'barcode_management', 'damaged_stock', 'warehouse_reports'].includes(key);
    }
    if (user.role === 'WHOLESALE') {
      return [
        'wholesale_desk',
        'wholesale_dashboard',
        'wholesale_products',
        'wholesale_dealers',
        'wholesale_orders',
        'wholesale_inventory',
        'wholesale_dispatch',
        'wholesale_invoices',
        'wholesale_payments',
        'wholesale_credit',
        'wholesale_returns',
        'bi_insights',
        'imei_tracker',
        'returns_warranty',
      ].includes(key);
    }
    return false;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, hasPermission, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
