import { formatINR } from '../api/client';

const KEY_LABELS: Record<string, string> = {
  amount: 'Amount',
  total: 'Total Amount',
  total_amount: 'Total Amount',
  method: 'Payment Method',
  external_ref: 'Reference',
  invoice_number: 'Invoice Number',
  order_number: 'Order Number',
  claim_number: 'Claim ID',
  claim_type: 'Claim Type',
  rma_number: 'RMA Number',
  imei: 'IMEI',
  imeis: 'IMEIs',
  scanned_imei: 'Scanned IMEI',
  device_count: 'Devices',
  dispatched_count: 'Dispatched Units',
  discount: 'Discount',
  payment_methods: 'Payment Breakdown',
  from_branch: 'From Branch',
  to_branch: 'To Branch',
  email: 'Email',
  role: 'Role',
  branch_id: 'Branch ID',
  issue_category: 'Issue Category',
  return_reason: 'Return Reason',
  refund_amount: 'Refund Amount',
  release_to_stock: 'Released to Stock',
  variant_code: 'SKU Code',
  model: 'Model',
  name: 'Name',
  outcome: 'Outcome',
};

export function formatFieldLabel(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatFieldValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.join(', ');
  if (
    typeof val === 'number' &&
    ['amount', 'total', 'total_amount', 'discount', 'refund_amount'].includes(key)
  ) {
    return formatINR(val);
  }
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${formatFieldLabel(k)}: ${String(v)}`)
      .join(', ');
  }
  return String(val);
}

export function formatAuditDescription(log: any): string {
  const action = String(log.action || '').toUpperCase();
  const meta = (log.metadata && typeof log.metadata === 'object' ? log.metadata : {}) as Record<string, any>;
  const actor = log.user?.name || 'System';

  switch (action) {
    case 'USER_LOGIN':
      return `${actor} signed in to the ERP portal.`;
    case 'USER_LOGOUT':
      return `${actor} signed out of the ERP portal.`;
    case 'USER_CREATED':
      return `New ${String(meta.role || 'staff').toLowerCase()} account${meta.email ? ` (${meta.email})` : ''} created by ${actor}.`;
    case 'USER_UPDATED':
      return `Staff account${meta.name ? ` for ${meta.name}` : ''} updated by ${actor}.`;
    case 'USER_ACTIVATED':
      return `Staff account reactivated by ${actor}.`;
    case 'USER_DEACTIVATED':
      return `Staff account deactivated by ${actor}.`;
    case 'ROLE_CREATED':
      return `New role "${meta.name || ''}" created by ${actor}.`;
    case 'ROLE_UPDATED':
      return `Role permissions updated by ${actor}.`;
    case 'ROLE_DELETED':
      return `Custom role "${meta.name || ''}" deleted by ${actor}.`;
    case 'BRANCH_CREATED':
      return `New branch ${meta.name || ''} (${meta.code || ''}) created.`;
    case 'BRANCH_UPDATED':
      return `Branch details updated by ${actor}.`;
    case 'BRANCH_ACTIVATED':
      return `Branch reactivated by ${actor}.`;
    case 'BRANCH_DEACTIVATED':
      return `Branch deactivated by ${actor}.`;
    case 'SKU_CREATED':
      return `New product SKU ${meta.variant_code || ''} registered.`;
    case 'SKU_UPDATED':
      return `Product SKU ${meta.variant_code || ''} details updated.`;
    case 'SKU_DELETED':
      return `Product SKU ${meta.variant_code || ''} (${meta.model || ''}) deleted.`;
    case 'TRANSFER_SENT':
      return `1 device dispatched to another branch${meta.imei ? ` (IMEI: ${meta.imei})` : ''}.`;
    case 'TRANSFER_RECEIVED':
      return `1 device received into the branch${meta.scanned_imei ? ` (IMEI: ${meta.scanned_imei})` : ''}.`;
    case 'TRANSFER_MISSING':
      return `In-transit device reported missing.`;
    case 'RETAIL_SALE_COMPLETED': {
      const amt = meta.total !== undefined ? formatINR(Number(meta.total)) : '';
      const count = meta.device_count ? ` (${meta.device_count} device${Number(meta.device_count) > 1 ? 's' : ''})` : '';
      return `Retail sale completed${amt ? ` for ${amt}` : ''}${count}${meta.invoice_number ? ` • Invoice ${meta.invoice_number}` : ''}.`;
    }
    case 'PAYMENT_RECORDED': {
      const amt = meta.amount !== undefined ? formatINR(Number(meta.amount)) : '';
      const method = meta.method ? ` through ${meta.method}` : '';
      const ref = meta.external_ref ? ` (Ref: ${meta.external_ref})` : '';
      return `${amt || 'Payment'} received${method}${ref}.`;
    }
    case 'WHOLESALE_ORDER_CREATED':
      return `Wholesale order ${meta.order_number || ''} created${meta.total_amount ? ` for ${formatINR(Number(meta.total_amount))}` : ''}.`;
    case 'WHOLESALE_ORDER_APPROVED':
      return `Wholesale order approved${log.reason ? `: ${log.reason}` : '.'}`;
    case 'WHOLESALE_ORDER_DISPATCHED':
    case 'WHOLESALE_PARTIAL_DISPATCH':
      return `Wholesale order ${meta.order_number || ''} dispatched (${meta.dispatched_count || 1} unit(s), Invoice ${meta.invoice_number || ''}).`;
    case 'WHOLESALE_ORDER_CANCELLED':
      return `Wholesale order cancelled${meta.released_reservations ? `; ${meta.released_reservations} reservation(s) released` : ''}.`;
    case 'RETAIL_CLAIM_CREATED':
      return `Retail ${meta.claim_type || 'Warranty/Return'} claim ${meta.claim_number || ''} registered${meta.imei ? ` for IMEI ${meta.imei}` : ''}.`;
    case 'RETAIL_CLAIM_COMPLETED':
      return `Retail claim completed${log.reason ? `; ${log.reason}` : '.'}`;
    case 'WARRANTY_CLAIM_CREATED':
      return `Wholesale warranty claim ${meta.claim_number || ''} raised (${meta.issue_category || 'Issue'}).`;
    case 'RETURN_REQUEST_CREATED':
      return `Wholesale return request ${meta.rma_number || ''} created (${meta.return_reason || 'Return'}).`;
    case 'RETURN_CLAIM_CREATED':
      return `Return claim created${meta.invoice_number ? ` for invoice ${meta.invoice_number}` : ''}${meta.fault ? `: ${meta.fault}` : ''}.`;
    case 'PARTY_CREATED':
      return `New ${String(meta.type || 'party').toLowerCase()} "${meta.name || ''}" registered.`;
    case 'PARTY_UPDATED':
      return `Party account details updated by ${actor}.`;
    default: {
      if (action.startsWith('RETAIL_CLAIM_')) {
        const st = action.replace('RETAIL_CLAIM_', '').replace(/_/g, ' ').toLowerCase();
        return `Retail claim marked ${st}${log.reason ? `; ${log.reason}` : '.'}`;
      }
      if (action.startsWith('WARRANTY_STATUS_')) {
        const st = action.replace('WARRANTY_STATUS_', '').replace(/_/g, ' ').toLowerCase();
        return `Warranty claim updated to ${st}${log.reason ? `; ${log.reason}` : '.'}`;
      }
      if (action.startsWith('RETURN_STATUS_') || action.startsWith('RETURN_INSPECTED_')) {
        const st = action.replace(/^RETURN_(STATUS|INSPECTED)_/, '').replace(/_/g, ' ').toLowerCase();
        return `Return request updated to ${st}${log.reason ? `; ${log.reason}` : '.'}`;
      }
      if (log.reason) return log.reason;
      const readableAction = action.replace(/_/g, ' ').toLowerCase();
      return `${readableAction.charAt(0).toUpperCase() + readableAction.slice(1)} on ${log.entity_name || 'record'}.`;
    }
  }
}

export function getActionBadgeClass(action: string): string {
  const a = action.toUpperCase();
  if (a.includes('REJECT') || a.includes('CANCEL') || a.includes('DELETE') || a.includes('MISSING') || a.includes('DEACTIVAT')) {
    return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
  if (a.includes('SALE') || a.includes('PAYMENT') || a.includes('APPROVED') || a.includes('COMPLETED')) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }
  if (a.includes('TRANSFER') || a.includes('DISPATCH')) {
    return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
  }
  if (a.includes('RETURN') || a.includes('WARRANTY') || a.includes('CLAIM')) {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  }
  if (a.includes('USER') || a.includes('ROLE') || a.includes('LOGIN')) {
    return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
  }
  return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
}
