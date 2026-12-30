import { PrismaClient, UserRole } from '@prisma/client';

export const ALL_MODULES = [
  // Warehouse Management
  { key: 'warehouse_dashboard', label: 'Warehouse Dashboard', group: 'Warehouse' },
  { key: 'product_management', label: 'Product Management', group: 'Warehouse' },
  { key: 'device_registration', label: 'Individual Device Registration', group: 'Warehouse' },
  { key: 'inventory_management', label: 'Inventory Management', group: 'Warehouse' },
  { key: 'stock_receiving', label: 'Stock Receiving', group: 'Warehouse' },
  { key: 'stock_transfers', label: 'Stock Transfers', group: 'Warehouse' },
  { key: 'imei_tracker', label: 'IMEI Tracker', group: 'Warehouse' },
  { key: 'barcode_management', label: 'Barcode Management', group: 'Warehouse' },
  { key: 'damaged_stock', label: 'Damaged Stock', group: 'Warehouse' },
  { key: 'warehouse_reports', label: 'Warehouse Reports', group: 'Warehouse' },
  // Retail Management
  { key: 'retail_dashboard', label: 'Retail Dashboard', group: 'Retail' },
  { key: 'retail_pos', label: 'Retail POS Counter', group: 'Retail' },
  { key: 'retail_sales', label: 'Retail Sales', group: 'Retail' },
  { key: 'customer_management', label: 'Customer Management', group: 'Retail' },
  { key: 'retail_billing', label: 'Retail Billing', group: 'Retail' },
  { key: 'invoices_reprint', label: 'Invoices & Reprint', group: 'Retail' },
  { key: 'shift_management', label: 'Shift Management', group: 'Retail' },
  { key: 'returns_warranty', label: 'Returns & Warranty', group: 'Retail' },
  { key: 'customer_credit', label: 'Customer Credit Tracking', group: 'Retail' },
  { key: 'retail_reports', label: 'Retail Reports', group: 'Retail' },
  // Wholesale Management
  { key: 'wholesale_desk', label: 'Wholesale Desk (All)', group: 'Wholesale' },
  { key: 'wholesale_dashboard', label: 'Wholesale Dashboard', group: 'Wholesale' },
  { key: 'wholesale_products', label: 'Wholesale Product Catalogue', group: 'Wholesale' },
  { key: 'wholesale_dealers', label: 'Dealer Management', group: 'Wholesale' },
  { key: 'wholesale_orders', label: 'Wholesale Orders', group: 'Wholesale' },
  { key: 'wholesale_purchases', label: 'Bulk Purchases', group: 'Wholesale' },
  { key: 'wholesale_inventory', label: 'Wholesale Inventory', group: 'Wholesale' },
  { key: 'wholesale_dispatch', label: 'Wholesale Dispatch', group: 'Wholesale' },
  { key: 'wholesale_invoices', label: 'Wholesale Invoices', group: 'Wholesale' },
  { key: 'wholesale_payments', label: 'Dealer Payments', group: 'Wholesale' },
  { key: 'wholesale_credit', label: 'Dealer Credit Tracking', group: 'Wholesale' },
  { key: 'wholesale_returns', label: 'Wholesale Returns', group: 'Wholesale' },
  { key: 'wholesale_analytics', label: 'Wholesale Business Analytics', group: 'Wholesale' },
  // Analytics & Admin
  { key: 'bi_insights', label: 'BI & Insights', group: 'Analytics' },
  { key: 'audit_trail', label: 'Audit Trail', group: 'Admin' },
  { key: 'staff_management', label: 'Staff Management', group: 'Admin' },
  { key: 'role_management', label: 'Role Management', group: 'Admin' },
  { key: 'branch_management', label: 'Branch Management', group: 'Admin' },
] as const;

export type ModuleKey = (typeof ALL_MODULES)[number]['key'];

export const WAREHOUSE_KEYS: ModuleKey[] = ALL_MODULES.filter((m) => m.group === 'Warehouse').map((m) => m.key);
export const RETAIL_KEYS: ModuleKey[] = ALL_MODULES.filter((m) => m.group === 'Retail').map((m) => m.key);
export const WHOLESALE_KEYS: ModuleKey[] = ALL_MODULES.filter((m) => m.group === 'Wholesale').map((m) => m.key);
export const ALL_KEYS: ModuleKey[] = ALL_MODULES.map((m) => m.key);

export const DEFAULT_SYSTEM_ROLES: Array<{
  name: string;
  slug: string;
  base_role: UserRole;
  description: string;
  permissions: ModuleKey[];
}> = [
  {
    name: 'Super Admin',
    slug: 'super-admin',
    base_role: UserRole.MANAGEMENT,
    description: 'Complete system access across all warehouses, retail branches, staff, and roles.',
    permissions: ALL_KEYS,
  },
  {
    name: 'Warehouse Admin',
    slug: 'warehouse-admin',
    base_role: UserRole.WAREHOUSE,
    description: 'Manages assigned warehouse, stock, transfers, and warehouse staff.',
    permissions: [...WAREHOUSE_KEYS, 'returns_warranty', 'staff_management', 'bi_insights'],
  },
  {
    name: 'Warehouse Staff',
    slug: 'warehouse-staff',
    base_role: UserRole.WAREHOUSE,
    description: 'Handles stock receiving, individual IMEI/barcode registration, and transfers.',
    permissions: [
      'warehouse_dashboard',
      'product_management',
      'device_registration',
      'inventory_management',
      'stock_receiving',
      'stock_transfers',
      'imei_tracker',
      'barcode_management',
      'damaged_stock',
    ],
  },
  {
    name: 'Inventory Manager',
    slug: 'inventory-manager',
    base_role: UserRole.WAREHOUSE,
    description: 'Monitors stock levels, IMEI lifecycles, damaged stock, and warehouse reports.',
    permissions: [
      'warehouse_dashboard',
      'product_management',
      'inventory_management',
      'imei_tracker',
      'barcode_management',
      'damaged_stock',
      'warehouse_reports',
      'bi_insights',
    ],
  },
  {
    name: 'Retail Manager',
    slug: 'retail-manager',
    base_role: UserRole.CASHIER,
    description: 'Manages retail operations, POS counter, cashiers, returns, and retail reports.',
    permissions: [...RETAIL_KEYS, 'imei_tracker', 'staff_management'],
  },
  {
    name: 'Cashier',
    slug: 'cashier',
    base_role: UserRole.CASHIER,
    description: 'Handles POS billing, customer details, shifts, invoices, and returns.',
    permissions: [
      'retail_dashboard',
      'retail_pos',
      'retail_sales',
      'customer_management',
      'retail_billing',
      'invoices_reprint',
      'shift_management',
      'returns_warranty',
      'imei_tracker',
    ],
  },
  {
    name: 'Wholesale Admin',
    slug: 'wholesale-admin',
    base_role: UserRole.WHOLESALE,
    description: 'Manages wholesale operations, dealers, bulk orders, credit, and wholesale staff.',
    permissions: [...WHOLESALE_KEYS, 'bi_insights', 'staff_management'],
  },
  {
    name: 'Wholesale Staff',
    slug: 'wholesale-staff',
    base_role: UserRole.WHOLESALE,
    description: 'Handles dealer orders, dispatch, wholesale invoices, and dealer payments.',
    permissions: [
      'wholesale_desk',
      'wholesale_dashboard',
      'wholesale_products',
      'wholesale_dealers',
      'wholesale_orders',
      'wholesale_purchases',
      'wholesale_inventory',
      'wholesale_dispatch',
      'wholesale_invoices',
      'wholesale_payments',
      'wholesale_credit',
      'wholesale_returns',
    ],
  },
  {
    name: 'Finance Manager',
    slug: 'finance-manager',
    base_role: UserRole.WHOLESALE,
    description: 'Monitors payments, dealer credit, supplier dues, profit margins, and financial reports.',
    permissions: [
      'wholesale_dashboard',
      'wholesale_invoices',
      'wholesale_payments',
      'wholesale_credit',
      'wholesale_analytics',
      'customer_credit',
      'retail_reports',
      'warehouse_reports',
      'bi_insights',
    ],
  },
];

export function fallbackPermissionsForBaseRole(role: UserRole): string[] {
  switch (role) {
    case UserRole.MANAGEMENT:
      return [...ALL_KEYS];
    case UserRole.WAREHOUSE:
      return DEFAULT_SYSTEM_ROLES.find((r) => r.slug === 'warehouse-staff')!.permissions;
    case UserRole.CASHIER:
      return DEFAULT_SYSTEM_ROLES.find((r) => r.slug === 'cashier')!.permissions;
    case UserRole.WHOLESALE:
      return DEFAULT_SYSTEM_ROLES.find((r) => r.slug === 'wholesale-staff')!.permissions;
    default:
      return [];
  }
}

export function resolveEffectivePermissions(input: {
  role: UserRole;
  custom_role?: { permissions: unknown } | null;
  module_permissions?: unknown;
}): string[] {
  if (input.role === UserRole.MANAGEMENT) {
    return [...ALL_KEYS];
  }
  const base = Array.isArray(input.custom_role?.permissions)
    ? (input.custom_role!.permissions as string[])
    : fallbackPermissionsForBaseRole(input.role);

  if (Array.isArray(input.module_permissions) && input.module_permissions.length > 0) {
    return Array.from(new Set([...(input.module_permissions as string[])]));
  }
  return Array.from(new Set(base));
}

let seededRolesDone = false;

export async function ensureDefaultRoles(prisma: PrismaClient) {
  if (seededRolesDone) return;
  for (const r of DEFAULT_SYSTEM_ROLES) {
    await prisma.role.upsert({
      where: { slug: r.slug },
      update: {},
      create: {
        name: r.name,
        slug: r.slug,
        base_role: r.base_role,
        description: r.description,
        permissions: r.permissions,
        is_system: true,
      },
    });
  }
  seededRolesDone = true;
}
