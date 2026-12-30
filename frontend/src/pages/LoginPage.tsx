import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Smartphone,
  Lock,
  Mail,
  ArrowRight,
  Warehouse,
  Building2,
  ShieldCheck,
  Eye,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import { useAuth, AuthUser } from '../context/AuthContext';
import { getApiError } from '../api/client';

type PortalMode = 'WAREHOUSE' | 'WHOLESALE' | 'ADMIN';

const PORTAL_INFO: Record<
  PortalMode,
  {
    subtitle: string;
    btnLabel: string;
    defaultEmail: string;
    quickAccounts: Array<{ label: string; email: string; desc: string }>;
  }
> = {
  WAREHOUSE: {
    subtitle: 'Warehouse & Retail Operations Portal',
    btnLabel: 'Sign In to Warehouse Portal',
    defaultEmail: 'warehouse@vivoerp.local',
    quickAccounts: [
      { label: 'Warehouse Staff', email: 'warehouse@vivoerp.local', desc: 'Warehouse Modules & Stock Transfers' },
      { label: 'Retail Staff (Cashier)', email: 'cashier1@vivoerp.local', desc: 'Retail POS, Inventory & Billing' },
    ],
  },
  WHOLESALE: {
    subtitle: 'Wholesale & Dealer Distribution Portal',
    btnLabel: 'Sign In to Wholesale Portal',
    defaultEmail: 'wholesale@vivoerp.local',
    quickAccounts: [
      { label: 'Wholesale Desk', email: 'wholesale@vivoerp.local', desc: 'Dealer Orders, Credit, Warranty & Returns' },
    ],
  },
  ADMIN: {
    subtitle: 'Central Administration Portal',
    btnLabel: 'Sign In to Admin Portal',
    defaultEmail: 'admin@vivoerp.local',
    quickAccounts: [
      { label: 'Super Admin', email: 'admin@vivoerp.local', desc: 'Staff, Roles, BI Insights & All Operations' },
    ],
  },
};

export function LoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [portal, setPortal] = useState<PortalMode>('WAREHOUSE');
  const [email, setEmail] = useState('warehouse@vivoerp.local');
  const [password, setPassword] = useState('Password@123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchPortal = (mode: PortalMode) => {
    setPortal(mode);
    setError('');
    setEmail(PORTAL_INFO[mode].defaultEmail);
    setPassword('Password@123');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user: AuthUser = await login(email, password);
      const perms = user.permissions || [];
      const isAdmin = user.role === 'MANAGEMENT';
      const hasWholesale = isAdmin || user.role === 'WHOLESALE' || perms.some((p) => p.startsWith('wholesale_'));
      const hasWarehouseOrRetail =
        isAdmin ||
        user.role === 'WAREHOUSE' ||
        user.role === 'CASHIER' ||
        perms.some((p) => !p.startsWith('wholesale_') && p !== 'bi_insights');

      if (portal === 'ADMIN') {
        if (!isAdmin) {
          logout();
          setError('Admin Login is restricted to Admin accounts. Please use Warehouse or Wholesale Login.');
          setSubmitting(false);
          return;
        }
        navigate('/management');
        return;
      }

      if (portal === 'WHOLESALE') {
        if (!hasWholesale) {
          logout();
          setError('This account does not have Wholesale Portal access. Please use Warehouse Login.');
          setSubmitting(false);
          return;
        }
        navigate('/wholesale');
        return;
      }

      // WAREHOUSE portal (Warehouse + Retail)
      if (!hasWarehouseOrRetail) {
        logout();
        setError('Wholesale-only accounts must sign in through Wholesale Login.');
        setSubmitting(false);
        return;
      }
      if (isAdmin) {
        navigate('/warehouse');
      } else if (user.role === 'WAREHOUSE' || perms.includes('warehouse_dashboard')) {
        navigate('/warehouse');
      } else {
        navigate('/pos');
      }
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const info = PORTAL_INFO[portal];

  return (
    <div className="min-h-screen bg-[#050814] relative overflow-hidden flex items-center justify-center p-4 sm:p-6">
      {/* Subtle Ambient Enterprise Background */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 18% 20%, rgba(124, 58, 237, 0.16), transparent 45%), radial-gradient(circle at 82% 78%, rgba(6, 182, 212, 0.14), transparent 45%)',
        }}
      />
      <div className="absolute -top-40 -left-40 w-[30rem] h-[30rem] rounded-full bg-purple-600/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-[30rem] h-[30rem] rounded-full bg-cyan-500/15 blur-3xl pointer-events-none" />

      <div className="w-full max-w-[760px] relative z-10 space-y-5">
        {/* Main Glassmorphic Login Card */}
        <div className="rounded-3xl bg-slate-900/75 backdrop-blur-2xl border border-slate-700/60 shadow-2xl shadow-black/60 overflow-hidden">
          {/* Branding Header */}
          <div className="px-8 py-7 bg-gradient-to-br from-indigo-950/90 via-slate-900/95 to-cyan-950/80 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-cyan-400 flex items-center justify-center shadow-xl shadow-indigo-500/30 shrink-0">
              <Smartphone className="w-8 h-8 text-white" />
            </div>
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
                Vivo Distribution ERP
              </h1>
              <p className="text-sm text-cyan-300/90 font-medium">{info.subtitle}</p>
            </div>
          </div>

          {/* Three Equal-Width Portal Selection Tabs */}
          <div className="p-2.5 bg-slate-950/70 border-b border-slate-800/80">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => switchPortal('WAREHOUSE')}
                className={`py-3.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 transition-all duration-200 ${
                  portal === 'WAREHOUSE'
                    ? 'bg-gradient-to-r from-indigo-600/25 to-cyan-500/20 text-cyan-300 border border-cyan-400/50 shadow-lg shadow-cyan-500/10'
                    : 'text-slate-400 border border-transparent hover:text-white hover:bg-white/5'
                }`}
              >
                <Warehouse className="w-4 h-4 shrink-0" />
                <span>Warehouse</span>
              </button>
              <button
                type="button"
                onClick={() => switchPortal('WHOLESALE')}
                className={`py-3.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 transition-all duration-200 ${
                  portal === 'WHOLESALE'
                    ? 'bg-gradient-to-r from-purple-600/25 to-cyan-500/20 text-purple-300 border border-purple-400/50 shadow-lg shadow-purple-500/10'
                    : 'text-slate-400 border border-transparent hover:text-white hover:bg-white/5'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Wholesale</span>
              </button>
              <button
                type="button"
                onClick={() => switchPortal('ADMIN')}
                className={`py-3.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 transition-all duration-200 ${
                  portal === 'ADMIN'
                    ? 'bg-gradient-to-r from-indigo-600/30 to-purple-500/25 text-indigo-200 border border-indigo-400/50 shadow-lg shadow-indigo-500/15'
                    : 'text-slate-400 border border-transparent hover:text-white hover:bg-white/5'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Admin</span>
              </button>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-12 pl-10 pr-4 rounded-xl bg-slate-950/70 border border-slate-700/80 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20"
                    placeholder="name@vivoerp.local"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-12 pl-10 pr-11 rounded-xl bg-slate-950/70 border border-slate-700/80 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 p-1 transition"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500 hover:brightness-110 shadow-lg shadow-indigo-500/25 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{submitting ? 'Signing in...' : info.btnLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Separate Elegant Demo Account Card */}
        <div className="rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-slate-800/80 px-6 py-5">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Demo Account
              </h2>
            </div>
            <span className="text-xs font-mono text-cyan-300/90 bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-0.5 rounded-full">
              Password: Password@123
            </span>
          </div>

          <div className={`grid gap-3 ${info.quickAccounts.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            {info.quickAccounts.map((acc) => {
              const selected = email === acc.email;
              return (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Password@123');
                  }}
                  className={`text-left px-4 py-3 rounded-xl border transition-all ${
                    selected
                      ? 'bg-indigo-500/10 border-cyan-400/50 shadow-md shadow-cyan-500/5'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{acc.label}</span>
                    <span className="text-xs font-mono text-cyan-300">{acc.email}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{acc.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
