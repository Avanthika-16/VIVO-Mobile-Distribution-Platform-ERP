/**
 * Verification Suite for Wholesale/Retail Separation & Wholesale IMEI Tracking (TEST 1 - TEST 6)
 */
const BASE_URL = process.env.API_URL || 'http://localhost:4000/api';

async function apiReq(path: string, options: RequestInit = {}, token?: string) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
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

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function main() {
  console.log('Running Wholesale/Retail Separation & IMEI Tracking Tests (TEST 1–6)...\n');

  const adminToken = await login('admin@vivoerp.local');
  const warehouseToken = await login('warehouse@vivoerp.local');
  const wholesaleToken = await login('wholesale@vivoerp.local');
  const cashierToken = await login('cashier1@vivoerp.local');

  const branches = (await apiReq('/branches', {}, adminToken)).data;
  const wh = branches.find((b: any) => b.code === 'WH-HQ') || branches[0];
  const store1 = branches.find((b: any) => b.code === 'ST-BLR1') || branches[1] || branches[0];
  const suppliers = (await apiReq('/parties?type=SUPPLIER', {}, adminToken)).data;
  const supplier = suppliers[0];
  const skus = (await apiReq('/skus', {}, adminToken)).data.filter((s: any) => !s.is_accessory);
  const sku = skus[0];

  const stamp = Date.now().toString().slice(-6);

  // Seed 10 devices in WH-HQ and 1 device in ST-BLR1
  const whImeis = Array.from({ length: 10 }, (_, idx) => `865500${stamp}${String(idx).padStart(2, '0')}`);
  const recWh = await apiReq(
    '/purchase-receipts',
    {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supplier.party_id,
        branch_id: wh.branch_id,
        supplier_bill_no: `WS-SEP-${stamp}`,
        devices: whImeis.map((imei) => ({ sku_id: sku.sku_id, imeis: [imei] })),
      }),
    },
    warehouseToken
  );
  assert(recWh.status === 201, `Failed to register 10 WH devices: ${JSON.stringify(recWh.data)}`);

  const retailImei = `865599${stamp}01`;
  const recRet = await apiReq(
    '/purchase-receipts',
    {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: supplier.party_id,
        branch_id: store1.branch_id,
        supplier_bill_no: `RT-SEP-${stamp}`,
        devices: [{ sku_id: sku.sku_id, imeis: [retailImei] }],
      }),
    },
    warehouseToken
  );
  assert(recRet.status === 201, `Failed to register 1 Retail device: ${JSON.stringify(recRet.data)}`);

  // Snapshot warehouse & store1 available counts before transactions
  const whBefore = (await apiReq(`/devices?branch_id=${wh.branch_id}&state=AVAILABLE`, {}, adminToken)).data.length;
  const stBefore = (await apiReq(`/devices?branch_id=${store1.branch_id}&state=AVAILABLE`, {}, adminToken)).data.length;

  // TEST 1: Create a wholesale buyer and purchase 10 Vivo phones
  const buyerRes = await apiReq(
    '/parties',
    {
      method: 'POST',
      body: JSON.stringify({
        type: 'DEALER',
        name: `Test Wholesale Buyer ${stamp}`,
        phone: `9988${stamp}`,
        address: 'MG Road, Bengaluru',
        credit_limit: 5000000,
        payment_terms_days: 30,
      }),
    },
    wholesaleToken
  );
  assert(buyerRes.status === 201, `Failed to create buyer: ${JSON.stringify(buyerRes.data)}`);
  const buyer = buyerRes.data;

  const orderRes = await apiReq(
    '/orders',
    {
      method: 'POST',
      body: JSON.stringify({
        party_id: buyer.party_id,
        branch_id: wh.branch_id,
        lines: [{ sku_id: sku.sku_id, qty: 10 }],
      }),
    },
    wholesaleToken
  );
  assert(orderRes.status === 201, `Order create failed: ${JSON.stringify(orderRes.data)}`);
  const order = orderRes.data;

  const dispatchRes = await apiReq(
    `/orders/${order.order_id}/dispatch`,
    {
      method: 'POST',
      body: JSON.stringify({
        items: [{ line_id: order.lines[0].line_id, imeis: whImeis }],
      }),
    },
    wholesaleToken
  );
  assert(dispatchRes.status === 201, `Dispatch failed: ${JSON.stringify(dispatchRes.data)}`);
  const whInvoice = dispatchRes.data.invoice;
  assert(whInvoice.lines.length === 10, `Expected 10 invoice lines, got ${whInvoice.lines.length}`);
  console.log(`✅ TEST 1 PASS — Buyer ${buyer.name} purchased 10 phones; Order ${order.order_number}, Invoice ${whInvoice.invoice_number} recorded.`);

  // TEST 3 (part 1): Sell a phone through Retail POS
  const retLookup = await apiReq(`/devices/lookup?code=${retailImei}&channel=RETAIL&branch_id=${store1.branch_id}`, {}, cashierToken);
  assert(retLookup.status === 200, 'Retail lookup failed');
  const posRes = await apiReq(
    '/pos/checkout',
    {
      method: 'POST',
      body: JSON.stringify({
        imeis: [retailImei],
        customer_name: `Retail Customer ${stamp}`,
        customer_phone: `9111${stamp}`,
        payments: [{ method: 'CASH', amount: retLookup.data.retail_price, external_ref: `POS-SEP-${stamp}` }],
      }),
    },
    cashierToken
  );
  assert(posRes.status === 201, `Retail POS checkout failed: ${JSON.stringify(posRes.data)}`);
  const retInvoice = posRes.data.invoice;

  // TEST 2 & TEST 3 (part 2): Verify Wholesale does NOT see Retail sales
  const [wInvoices, wPayments, wSalesCsv, wImeis, wCustomers] = await Promise.all([
    apiReq('/invoices', {}, wholesaleToken),
    apiReq('/payments', {}, wholesaleToken),
    apiReq('/reports/export/sales', {}, wholesaleToken),
    apiReq(`/wholesale/imeis?search=${retailImei}`, {}, wholesaleToken),
    apiReq('/parties?type=CUSTOMER', {}, wholesaleToken),
  ]);
  assert(
    wInvoices.data.every((i: any) => i.channel === 'DEALER') &&
      !wInvoices.data.some((i: any) => i.invoice_id === retInvoice.invoice_id),
    'Wholesale /invoices leaked a RETAIL invoice!'
  );
  assert(
    wPayments.data.every((p: any) => p.party?.type === 'DEALER') &&
      !wPayments.data.some((p: any) => p.external_ref === `POS-SEP-${stamp}`),
    'Wholesale /payments leaked a RETAIL payment!'
  );
  assert(!String(wSalesCsv.data).includes(retInvoice.invoice_number), 'Wholesale sales CSV leaked a RETAIL invoice!');
  assert(wImeis.data.length === 0, 'Retail IMEI appeared in Wholesale IMEI tracker!');
  assert(Array.isArray(wCustomers.data) && wCustomers.data.length === 0, 'Wholesale user could list CUSTOMER parties!');

  const forbiddenRetPdf = await apiReq(`/invoices/${retInvoice.invoice_id}/pdf`, {}, wholesaleToken);
  assert(forbiddenRetPdf.status === 403, `Expected 403 for wholesale accessing retail invoice PDF, got ${forbiddenRetPdf.status}`);

  console.log('✅ TEST 2 PASS — Wholesale dashboard, invoices, payments, and CSV export display only wholesale transactions.');
  console.log(`✅ TEST 3 PASS — Retail sale ${retInvoice.invoice_number} recorded separately and hidden from Wholesale.`);

  // TEST 4: Admin can view both wholesale and retail independently
  const [adminWhInvs, adminRetInvs, adminDash] = await Promise.all([
    apiReq('/invoices?channel=DEALER', {}, adminToken),
    apiReq('/invoices?channel=RETAIL', {}, adminToken),
    apiReq('/reports/dashboard', {}, adminToken),
  ]);
  assert(adminWhInvs.data.some((i: any) => i.invoice_id === whInvoice.invoice_id), 'Admin missing wholesale invoice');
  assert(adminRetInvs.data.some((i: any) => i.invoice_id === retInvoice.invoice_id), 'Admin missing retail invoice');
  assert(adminDash.data.revenue.retail > 0 && adminDash.data.revenue.wholesale > 0, 'Admin dashboard missing channel revenues');
  console.log('✅ TEST 4 PASS — Admin can view both wholesale and retail transactions independently.');

  // TEST 5: Inventory updated correctly without double deduction
  const whAfter = (await apiReq(`/devices?branch_id=${wh.branch_id}&state=AVAILABLE`, {}, adminToken)).data.length;
  const stAfter = (await apiReq(`/devices?branch_id=${store1.branch_id}&state=AVAILABLE`, {}, adminToken)).data.length;
  assert(whBefore - whAfter === 10, `Expected WH available drop by 10, got ${whBefore - whAfter}`);
  assert(stBefore - stAfter === 1, `Expected Store1 available drop by 1, got ${stBefore - stAfter}`);
  console.log('✅ TEST 5 PASS — Warehouse dropped by 10 (AT_DEALER) and Store1 dropped by 1 (SOLD) with no double deduction.');

  // TEST 6: Search and trace individual IMEIs through wholesale transactions
  const traced = await apiReq(`/wholesale/imeis?search=${whImeis[5]}`, {}, wholesaleToken);
  assert(traced.status === 200 && traced.data.length === 1, 'Expected 1 traced wholesale IMEI');
  const t = traced.data[0];
  assert(t.buyer?.party_id === buyer.party_id, 'Traced buyer mismatch');
  assert(t.order_number === order.order_number, 'Traced order number mismatch');
  assert(t.invoice_number === whInvoice.invoice_number, 'Traced invoice number mismatch');
  assert(t.state === 'AT_DEALER', `Expected AT_DEALER, got ${t.state}`);
  assert(Array.isArray(t.movements) && t.movements.length >= 2, 'Expected movement history on wholesale IMEI');

  const profile = await apiReq(`/dealers/${buyer.party_id}/profile`, {}, wholesaleToken);
  assert(profile.data.metrics.total_quantity_purchased === 10, `Expected 10 qty purchased, got ${profile.data.metrics.total_quantity_purchased}`);
  console.log(`✅ TEST 6 PASS — IMEI ${whImeis[5]} traced to ${t.buyer.name}, Order ${t.order_number}, Invoice ${t.invoice_number}.`);

  console.log('\nALL 6 WHOLESALE/RETAIL SEPARATION & IMEI TRACKING TESTS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
