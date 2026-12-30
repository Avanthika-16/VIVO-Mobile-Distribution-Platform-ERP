/**
 * End-to-End PostgreSQL Test for Manual Barcode Generation + Scan-to-Cart (Wholesale & Retail)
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

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function main() {
  console.log('Running Barcode + Scan-to-Cart E2E Tests against', BASE_URL);

  const adminToken = await login('admin@vivoerp.local');
  const warehouseToken = await login('warehouse@vivoerp.local');
  const wholesaleToken = await login('wholesale@vivoerp.local');
  const cashierToken = await login('cashier1@vivoerp.local');

  const branches = (await apiReq('/branches', {}, adminToken)).data;
  const wh = branches.find((b: any) => b.code === 'WH-HQ') || branches[0];
  const store1 = branches.find((b: any) => b.code === 'ST-BLR1') || branches[1] || branches[0];

  const dealers = (await apiReq('/parties?type=DEALER', {}, adminToken)).data;
  const dealer = dealers.find((d: any) => Number(d.available_credit || 0) >= 60000) || dealers[0];
  const checkoutToken = Number(dealer.available_credit || 0) >= 60000 ? wholesaleToken : adminToken;
  const skus = (await apiReq('/skus', {}, adminToken)).data.filter((s: any) => !s.is_accessory);
  const sku1 = skus[0];
  const sku2 = skus[1] || skus[0];

  const stamp = Date.now().toString().slice(-7);
  const imeiW1 = `861001${stamp}11`;
  const imeiW2 = `861002${stamp}22`;
  const imeiR1 = `861003${stamp}33`;

  // 1. Manual Barcode Generation
  const gen1 = await apiReq(
    '/barcodes/generate',
    {
      method: 'POST',
      body: JSON.stringify({
        sku_id: sku1.sku_id,
        branch_id: wh.branch_id,
        imei: imeiW1,
        serial_number: `SN-${stamp}-1`,
      }),
    },
    warehouseToken
  );
  assert(gen1.status === 201, `Expected 201 on barcode generate, got ${gen1.status}: ${JSON.stringify(gen1.data)}`);
  assert(gen1.data.device.barcode === imeiW1, 'Barcode should equal IMEI');
  console.log('✓ 1. Manual Code 128 barcode generated for', imeiW1);

  // 2. Prevent duplicate IMEI / active barcode
  const dupGen = await apiReq(
    '/barcodes/generate',
    {
      method: 'POST',
      body: JSON.stringify({ sku_id: sku1.sku_id, branch_id: wh.branch_id, imei: imeiW1 }),
    },
    warehouseToken
  );
  assert(dupGen.status === 409, `Expected 409 on duplicate barcode generation, got ${dupGen.status}`);
  console.log('✓ 2. Duplicate IMEI / active barcode prevented (409)');

  // 3. Log Barcode Print & check summary
  const printRes = await apiReq(
    '/barcodes/print-log',
    {
      method: 'POST',
      body: JSON.stringify({ device_id: gen1.data.device.device_id, action: 'PRINT', copies: 1 }),
    },
    warehouseToken
  );
  assert(printRes.status === 201, `Expected 201 on print-log, got ${printRes.status}`);
  const summary = await apiReq('/barcodes/summary', {}, warehouseToken);
  assert(summary.status === 200 && summary.data.with_barcode >= 1, 'Barcode summary should reflect generated barcode');
  console.log('✓ 3. Barcode print logged and summary verified');

  // Generate second device (different SKU) for multi-model wholesale cart
  const gen2 = await apiReq(
    '/barcodes/generate',
    {
      method: 'POST',
      body: JSON.stringify({
        sku_id: sku2.sku_id,
        branch_id: wh.branch_id,
        imei: imeiW2,
        serial_number: `SN-${stamp}-2`,
      }),
    },
    warehouseToken
  );
  assert(gen2.status === 201, 'Second wholesale device generation failed');

  // 4. Lookup in Wholesale
  const lookW = await apiReq(
    `/devices/lookup?code=${imeiW1}&channel=WHOLESALE&branch_id=${wh.branch_id}&party_id=${dealer.party_id}`,
    {},
    wholesaleToken
  );
  assert(lookW.status === 200 && lookW.data.availability.available === true, 'Lookup should be available in wholesale');
  console.log('✓ 4. Wholesale barcode lookup verified');

  // 5. Complete Wholesale Scan-to-Cart Checkout
  const whlCheckout = await apiReq(
    '/wholesale/checkout',
    {
      method: 'POST',
      body: JSON.stringify({
        party_id: dealer.party_id,
        branch_id: wh.branch_id,
        imeis: [imeiW1, imeiW2],
        discount: 0,
        notes: 'E2E Scan-to-Cart Wholesale Test',
      }),
    },
    checkoutToken
  );
  assert(whlCheckout.status === 201, `Wholesale checkout failed: ${whlCheckout.status} ${JSON.stringify(whlCheckout.data)}`);
  assert(whlCheckout.data.invoice.invoice_number.startsWith('WHL-'), 'Expected WHL invoice');
  console.log('✓ 5. Wholesale Scan-to-Cart checkout completed:', whlCheckout.data.invoice.invoice_number);

  // 6. Verify device is AT_DEALER & unavailable for re-sale
  const lookAfterWhl = await apiReq(`/devices/lookup?code=${imeiW1}&channel=WHOLESALE`, {}, wholesaleToken);
  assert(lookAfterWhl.data.device.state === 'AT_DEALER', `Expected AT_DEALER, got ${lookAfterWhl.data.device.state}`);
  assert(lookAfterWhl.data.availability.available === false, 'AT_DEALER device should not be available for warehouse sale');
  console.log('✓ 6. Device state verified as AT_DEALER & blocked from re-allocation');

  // 7. Retail Scan-to-Cart Workflow
  const genR = await apiReq(
    '/barcodes/generate',
    {
      method: 'POST',
      body: JSON.stringify({
        sku_id: sku1.sku_id,
        branch_id: store1.branch_id,
        imei: imeiR1,
        serial_number: `SN-${stamp}-R1`,
      }),
    },
    warehouseToken
  );
  assert(genR.status === 201, 'Retail device generation failed');

  // Wrong branch check
  const wrongBranch = await apiReq(
    `/devices/lookup?code=${imeiR1}&channel=RETAIL&branch_id=${wh.branch_id}`,
    {},
    cashierToken
  );
  assert(
    wrongBranch.data.availability.available === false &&
    wrongBranch.data.availability.message === 'This device does not belong to the selected inventory.',
    'Wrong branch message mismatch'
  );

  const lookR = await apiReq(
    `/devices/lookup?code=${imeiR1}&channel=RETAIL&branch_id=${store1.branch_id}`,
    {},
    cashierToken
  );
  assert(lookR.status === 200 && lookR.data.availability.available === true, 'Retail lookup should be available');

  const retailCheckout = await apiReq(
    '/pos/checkout',
    {
      method: 'POST',
      body: JSON.stringify({
        imeis: [imeiR1],
        customer_name: 'E2E Retail Customer',
        customer_phone: `98${stamp}1`,
        payments: [{ method: 'CASH', amount: lookR.data.retail_price, external_ref: `E2E-CASH-${stamp}` }],
      }),
    },
    cashierToken
  );
  assert(retailCheckout.status === 201, `Retail checkout failed: ${retailCheckout.status} ${JSON.stringify(retailCheckout.data)}`);
  assert(retailCheckout.data.invoice.invoice_number.startsWith('RET-'), 'Expected RET invoice');
  console.log('✓ 7. Retail Scan-to-Cart checkout completed:', retailCheckout.data.invoice.invoice_number);

  // 8. Verify SOLD device message
  const lookSold = await apiReq(`/devices/lookup?code=${imeiR1}&channel=RETAIL`, {}, cashierToken);
  assert(lookSold.data.device.state === 'SOLD', 'Expected SOLD state');
  assert(
    lookSold.data.availability.available === false &&
    lookSold.data.availability.message === 'This device has already been sold.',
    'Expected already sold message'
  );
  console.log('✓ 8. Sold device blocked with exact validation message');

  // 9. Verify Wholesale Analytics & Dealer Profile
  const [anaRes, profRes] = await Promise.all([
    apiReq('/wholesale/analytics', {}, wholesaleToken),
    apiReq(`/dealers/${dealer.party_id}/profile`, {}, wholesaleToken),
  ]);
  assert(anaRes.status === 200 && anaRes.data.kpis.devices_distributed >= 2, 'Analytics should reflect distributed devices');
  assert(profRes.status === 200 && profRes.data.metrics.allocated_device_count >= 2, 'Dealer profile should reflect allocated devices');
  console.log('✓ 9. Wholesale analytics & dealer profile verified against PostgreSQL');

  console.log('\nALL BARCODE + SCAN-TO-CART E2E TESTS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
