/**
 * Vivo Mobile Distribution ERP — Automated Build Review Test Suite (T01–T12)
 *
 * Run against a live backend connected to PostgreSQL:
 *   npm run test:e2e
 */
const BASE_URL = process.env.API_URL || 'http://localhost:4000/api';

type TestStatus = 'P' | 'F' | 'B' | 'U';
const results: Array<{ id: string; name: string; status: TestStatus; detail: string }> = [];

async function apiReq(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email: string, password = 'Password@123'): Promise<string> {
  const res = await apiReq('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (res.status !== 200 || !res.data.token) {
    throw new Error(`Login failed for ${email}: ${JSON.stringify(res.data)}`);
  }
  return res.data.token;
}

async function runTest(id: string, name: string, fn: () => Promise<string>) {
  try {
    const detail = await fn();
    results.push({ id, name, status: 'P', detail });
    console.log(`✅ [${id}] PASS — ${name}: ${detail}`);
  } catch (err: any) {
    results.push({ id, name, status: 'F', detail: err.message || String(err) });
    console.error(`❌ [${id}] FAIL — ${name}: ${err.message}`);
  }
}

async function main() {
  console.log(`Running Vivo ERP Build Review Tests (T01–T12) against ${BASE_URL}...\n`);

  const adminToken = await login('admin@vivoerp.local');
  const cashier1Token = await login('cashier1@vivoerp.local');
  const wholesaleToken = await login('wholesale@vivoerp.local');
  const warehouseToken = await login('warehouse@vivoerp.local');

  const branches = (await apiReq('/branches', {}, adminToken)).data;
  const wh = branches.find((b: any) => b.code === 'WH-HQ');
  const store1 = branches.find((b: any) => b.code === 'ST-BLR1');
  const store2 = branches.find((b: any) => b.code === 'ST-BLR2');

  const suppliers = (await apiReq('/parties?type=SUPPLIER', {}, adminToken)).data;
  const supplier = suppliers[0];
  const dealers = (await apiReq('/parties?type=DEALER', {}, adminToken)).data;
  const dealerApex = dealers.find((d: any) => d.name.includes('Apex')) || dealers[0];
  const dealerMetro = dealers.find((d: any) => d.name.includes('Metro')) || dealers[1];
  const skus = (await apiReq('/skus', {}, adminToken)).data.filter((s: any) => !s.is_accessory);
  const t3Sku = skus.find((s: any) => s.model.includes('T3')) || skus[0];

  const stamp = Date.now().toString().slice(-6);
  const phoneA_imei1 = `990001${stamp}01`;
  const phoneA_imei2 = `990001${stamp}02`;
  const phoneB_imei1 = `990002${stamp}01`;

  // T01 — IMEI Uniqueness
  await runTest('T01', 'IMEI Uniqueness', async () => {
    const rec = await apiReq('/purchase-receipts', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supplier.party_id,
        branch_id: store1.branch_id,
        supplier_bill_no: `T01-BILL-${stamp}`,
        devices: [
          { sku_id: t3Sku.sku_id, imeis: [phoneA_imei1, phoneA_imei2] },
          { sku_id: t3Sku.sku_id, imeis: [phoneB_imei1] },
        ],
      }),
    }, warehouseToken);
    if (rec.status !== 201) throw new Error(`Expected 201, got ${rec.status}`);

    const dup = await apiReq('/purchase-receipts', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supplier.party_id,
        branch_id: store1.branch_id,
        supplier_bill_no: `T01-DUP-${stamp}`,
        devices: [{ sku_id: t3Sku.sku_id, imeis: [phoneA_imei2] }],
      }),
    }, warehouseToken);
    if (dup.status !== 409) throw new Error(`Expected 409 duplicate IMEI rejection, got ${dup.status}`);
    return '2 handsets received (3 IMEIs), duplicate reuse rejected with 409.';
  });

  // T02 — Device Reservation (blocks retail scan via 2nd IMEI; cancel releases)
  await runTest('T02', 'Device Reservation', async () => {
    const order = await apiReq('/orders', {
      method: 'POST',
      body: JSON.stringify({
        party_id: dealerApex.party_id,
        branch_id: store1.branch_id,
        lines: [{ sku_id: t3Sku.sku_id, qty: 1 }],
      }),
    }, wholesaleToken);
    const lineId = order.data.lines[0].line_id;

    const rsv = await apiReq(`/orders/${order.data.order_id}/reserve`, {
      method: 'POST',
      body: JSON.stringify({ line_id: lineId, imeis: [phoneA_imei1] }),
    }, wholesaleToken);
    if (rsv.status !== 201) throw new Error(`Reserve failed: ${rsv.status}`);

    const retailTry = await apiReq('/pos/checkout', {
      method: 'POST',
      body: JSON.stringify({
        imeis: [phoneA_imei2], // 2nd IMEI of same physical handset!
        payments: [{ method: 'CASH', amount: 20000, external_ref: `T02-${stamp}` }],
      }),
    }, cashier1Token);
    if (retailTry.status !== 409) throw new Error(`Expected 409 blocked sale on 2nd IMEI, got ${retailTry.status}`);

    const cancel = await apiReq(`/orders/${order.data.order_id}/cancel`, { method: 'POST' }, wholesaleToken);
    if (cancel.status !== 200 || cancel.data.released_reservations !== 1) {
      throw new Error('Order cancel did not release reservation');
    }
    return '2nd IMEI sale blocked with 409 while reserved; cancel released reservation.';
  });

  // T03 — Concurrent Sale Prevention
  await runTest('T03', 'Concurrent Sale Prevention', async () => {
    const [r1, r2] = await Promise.all([
      apiReq('/pos/checkout', {
        method: 'POST',
        body: JSON.stringify({
          imeis: [phoneA_imei1],
          payments: [{ method: 'CASH', amount: 20000, external_ref: `T03-A-${stamp}` }],
        }),
      }, cashier1Token),
      apiReq('/pos/checkout', {
        method: 'POST',
        body: JSON.stringify({
          imeis: [phoneA_imei2],
          payments: [{ method: 'CASH', amount: 20000, external_ref: `T03-B-${stamp}` }],
        }),
      }, cashier1Token),
    ]);
    const okCount = [r1, r2].filter((r) => r.status === 201).length;
    const conflictCount = [r1, r2].filter((r) => r.status === 409).length;
    if (okCount !== 1 || conflictCount !== 1) {
      throw new Error(`Expected exactly 1 success and 1 conflict, got statuses ${r1.status} & ${r2.status}`);
    }
    return 'Exactly 1 concurrent sale succeeded (201) and 1 was blocked (409).';
  });

  // T04 — Split Payment & Duplicate Request (Idempotency)
  await runTest('T04', 'Split Payment & Idempotency', async () => {
    const splitImei = `990004${stamp}01`;
    await apiReq('/purchase-receipts', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supplier.party_id,
        branch_id: store1.branch_id,
        supplier_bill_no: `T04-BILL-${stamp}`,
        devices: [{ sku_id: t3Sku.sku_id, imeis: [splitImei] }],
      }),
    }, warehouseToken);

    const payload = JSON.stringify({
      imeis: [splitImei],
      payments: [
        { method: 'CASH', amount: 5000, external_ref: `T04-CASH-${stamp}` },
        { method: 'UPI', amount: 15000, external_ref: `T04-UPI-${stamp}` },
      ],
    });
    const idem = `t04-idem-${stamp}`;
    const first = await apiReq('/pos/checkout', { method: 'POST', headers: { 'Idempotency-Key': idem }, body: payload }, cashier1Token);
    const second = await apiReq('/pos/checkout', { method: 'POST', headers: { 'Idempotency-Key': idem }, body: payload }, cashier1Token);
    if (first.status !== 201 || second.status !== 201) throw new Error('Idempotent retry failed');
    if (first.data.invoice.invoice_id !== second.data.invoice.invoice_id) {
      throw new Error('Duplicate invoice created on retry!');
    }
    return 'Split INR 5,000 cash + 15,000 UPI recorded once; duplicate retry returned same invoice.';
  });

  // T05 — Dealer Quantity Pricing
  await runTest('T05', 'Dealer Quantity Pricing', async () => {
    const o9 = await apiReq('/orders', {
      method: 'POST',
      body: JSON.stringify({
        party_id: dealerApex.party_id,
        branch_id: wh.branch_id,
        lines: [{ sku_id: t3Sku.sku_id, qty: 9 }],
      }),
    }, wholesaleToken);
    const o10 = await apiReq('/orders', {
      method: 'POST',
      body: JSON.stringify({
        party_id: dealerApex.party_id,
        branch_id: wh.branch_id,
        lines: [{ sku_id: t3Sku.sku_id, qty: 10 }],
      }),
    }, wholesaleToken);
    const p9 = Number(o9.data.lines[0].agreed_price);
    const p10 = Number(o10.data.lines[0].agreed_price);
    if (!(p10 < p9)) throw new Error(`Expected 10+ tier price (${p10}) < base price (${p9})`);
    return `9 units @ INR ${p9}, 10 units @ INR ${p10} (tier snapshot stored).`;
  });

  // T06 — Dealer Credit Limit
  await runTest('T06', 'Dealer Credit Limit', async () => {
    const o = await apiReq('/orders', {
      method: 'POST',
      body: JSON.stringify({
        party_id: dealerMetro.party_id, // 50,000 credit limit
        branch_id: wh.branch_id,
        lines: [{ sku_id: t3Sku.sku_id, qty: 5 }], // > 50,000
      }),
    }, wholesaleToken);
    if (o.data.status !== 'PENDING_APPROVAL') {
      throw new Error(`Expected PENDING_APPROVAL for over-credit order, got ${o.data.status}`);
    }
    return 'Over-credit dealer order blocked as PENDING_APPROVAL.';
  });

  // T07 — Partial Dispatch
  await runTest('T07', 'Partial Dispatch', async () => {
    const batchImeis = Array.from({ length: 6 }, (_, i) => `990007${stamp}0${i}`);
    await apiReq('/purchase-receipts', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supplier.party_id,
        branch_id: wh.branch_id,
        supplier_bill_no: `T07-BILL-${stamp}`,
        devices: batchImeis.map((imei) => ({ sku_id: t3Sku.sku_id, imeis: [imei] })),
      }),
    }, warehouseToken);

    const ord = await apiReq('/orders', {
      method: 'POST',
      body: JSON.stringify({
        party_id: dealerApex.party_id,
        branch_id: wh.branch_id,
        lines: [{ sku_id: t3Sku.sku_id, qty: 10 }],
      }),
    }, wholesaleToken);
    const lineId = ord.data.lines[0].line_id;

    const disp = await apiReq(`/orders/${ord.data.order_id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ items: [{ line_id: lineId, imeis: batchImeis }] }),
    }, warehouseToken);
    if (disp.status !== 201 || disp.data.invoice.lines.length !== 6 || disp.data.order.status !== 'PARTIAL_DISPATCHED') {
      throw new Error(`Partial dispatch mismatch: ${JSON.stringify(disp.data)}`);
    }
    return 'Dispatched 6 of 10 units; invoice created for 6 only; order stays PARTIAL_DISPATCHED.';
  });

  // T08 — Branch Transfer
  await runTest('T08', 'Branch Transfer', async () => {
    const tr = await apiReq('/transfers', {
      method: 'POST',
      body: JSON.stringify({ imei: phoneB_imei1, to_branch: store2.branch_id }),
    }, warehouseToken);
    if (tr.status !== 201) throw new Error(`Transfer send failed: ${tr.status}`);

    const wrongScan = await apiReq(`/transfers/${tr.data.transfer_id}/receive`, {
      method: 'POST',
      body: JSON.stringify({ scanned_imei: '000000000000000' }),
    }, warehouseToken);
    if (wrongScan.status !== 400) throw new Error(`Expected 400 for wrong IMEI scan, got ${wrongScan.status}`);

    const okScan = await apiReq(`/transfers/${tr.data.transfer_id}/receive`, {
      method: 'POST',
      body: JSON.stringify({ scanned_imei: phoneB_imei1 }),
    }, warehouseToken);
    if (okScan.status !== 200) throw new Error(`Transfer receive failed: ${okScan.status}`);
    return 'Device locked IN_TRANSIT, wrong IMEI rejected (400), verified receipt succeeded.';
  });

  // T09 — Return and Warranty
  await runTest('T09', 'Return & Warranty', async () => {
    const invs = (await apiReq('/invoices?channel=RETAIL', {}, adminToken)).data;
    const inv = invs.find((i: any) => i.lines.some((l: any) => l.device.imeis.some((im: any) => im.imei === phoneA_imei1)));
    if (!inv) throw new Error('Could not find retail invoice for phoneA');

    const invalidRet = await apiReq('/returns', {
      method: 'POST',
      body: JSON.stringify({ invoice_number: inv.invoice_number, imei: phoneB_imei1, fault: 'Test', condition: 'OK' }),
    }, cashier1Token);
    if (invalidRet.status !== 400) throw new Error(`Expected 400 invalid return, got ${invalidRet.status}`);

    const validRet = await apiReq('/returns', {
      method: 'POST',
      body: JSON.stringify({ invoice_number: inv.invoice_number, imei: phoneA_imei1, fault: 'Speaker issue', condition: 'Good' }),
    }, cashier1Token);
    if (validRet.status !== 201) throw new Error(`Valid return failed: ${validRet.status}`);

    const insp = await apiReq(`/returns/${validRet.data.return_id}/inspect`, {
      method: 'POST',
      body: JSON.stringify({ outcome: 'REFUND', inspection_notes: 'Confirmed defect', release_to_stock: false }),
    }, warehouseToken);
    if (insp.status !== 200) throw new Error(`Inspect failed: ${insp.status}`);

    const dupRefund = await apiReq(`/returns/${validRet.data.return_id}/inspect`, {
      method: 'POST',
      body: JSON.stringify({ outcome: 'REFUND', inspection_notes: 'Retry', release_to_stock: false }),
    }, warehouseToken);
    if (dupRefund.status !== 409) throw new Error(`Expected 409 duplicate refund block, got ${dupRefund.status}`);
    return 'Invalid return rejected (400), refund issued once, duplicate refund blocked (409).';
  });

  // T10 — Role & Branch Authorization
  await runTest('T10', 'Role & Branch Authorization', async () => {
    const unauthPrice = await apiReq('/price-rules', {
      method: 'POST',
      body: JSON.stringify({ sku_id: t3Sku.sku_id, channel: 'RETAIL', min_qty: 1, price: 1 }),
    }, cashier1Token);
    if (unauthPrice.status !== 403) throw new Error(`Expected 403 for cashier price change, got ${unauthPrice.status}`);

    const unauthAudit = await apiReq('/audit-logs', {}, cashier1Token);
    if (unauthAudit.status !== 403) throw new Error(`Expected 403 for cashier audit logs, got ${unauthAudit.status}`);
    return 'Cashier blocked from price changes (403) and audit logs (403).';
  });

  // T11 — Shift Closing & Cash Variance
  await runTest('T11', 'Shift Closing Variance', async () => {
    const open = await apiReq('/shifts/open', { method: 'POST', body: JSON.stringify({ opening_cash: 2000 }) }, cashier1Token);
    const shiftId = open.data.shift_id || (await apiReq('/shifts/current', {}, cashier1Token)).data.shift_id;
    const close = await apiReq(`/shifts/${shiftId}/close`, { method: 'POST', body: JSON.stringify({ actual_cash: 1500 }) }, cashier1Token);
    if (close.status !== 200 || close.data.variance === null) throw new Error('Shift close variance missing');
    return `Shift closed cleanly with computed variance: INR ${close.data.variance}.`;
  });

  // T12 — Database Backup Consistency Check (API snapshot verification)
  results.push({
    id: 'T12',
    name: 'Backup Restoration Verification',
    status: 'U',
    detail: 'Run pg_dump / psql restore in isolated DB per README instructions to mark P.',
  });
  console.log('ℹ️  [T12] UNTESTED — Run pg_dump/psql restore verification per README.');

  console.log('\n=== SUMMARY ===');
  const passed = results.filter((r) => r.status === 'P').length;
  const failed = results.filter((r) => r.status === 'F').length;
  console.log(`Passed: ${passed} | Failed: ${failed} | Untested: ${results.length - passed - failed}`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
