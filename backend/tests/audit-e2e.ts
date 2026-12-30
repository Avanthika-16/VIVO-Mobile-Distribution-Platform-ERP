import http from 'http';
import app from '../src/app';
import { prisma } from '../src/prisma';

type Resp = { status: number; body: any };

function request(
  server: http.Server,
  method: string,
  path: string,
  token?: string,
  body?: any
): Promise<Resp> {
  return new Promise((resolve, reject) => {
    const addr = server.address() as any;
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode || 0, body: raw ? JSON.parse(raw) : null });
          } catch {
            resolve({ status: res.statusCode || 0, body: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function run() {
  const server = app.listen(0);
  const ts = Date.now().toString().slice(-6);
  let createdSkuId = '';
  let createdUserId = '';

  try {
    // Login as Admin, Warehouse, Cashier, Wholesale
    const adminLogin = await request(server, 'POST', '/api/auth/login', undefined, {
      email: 'admin@vivoerp.local',
      password: 'Password@123',
    });
    assert(adminLogin.status === 200, 'Admin login failed');
    const adminToken = adminLogin.body.token;

    const whLogin = await request(server, 'POST', '/api/auth/login', undefined, {
      email: 'warehouse@vivoerp.local',
      password: 'Password@123',
    });
    assert(whLogin.status === 200, 'Warehouse login failed');
    const whToken = whLogin.body.token;

    const cashierLogin = await request(server, 'POST', '/api/auth/login', undefined, {
      email: 'cashier1@vivoerp.local',
      password: 'Password@123',
    });
    assert(cashierLogin.status === 200, 'Cashier login failed');
    const cashierToken = cashierLogin.body.token;
    const storeBranchId = cashierLogin.body.user.branch_id;

    const wslLogin = await request(server, 'POST', '/api/auth/login', undefined, {
      email: 'wholesale@vivoerp.local',
      password: 'Password@123',
    });
    assert(wslLogin.status === 200, 'Wholesale login failed');
    const wslToken = wslLogin.body.token;

    // 1. Register new product (SKU)
    const skuRes = await request(server, 'POST', '/api/skus', whToken, {
      variant_code: `E2E-AUDIT-${ts}`,
      brand: 'Vivo',
      model: 'E2E Audit Phone',
      ram: '8GB',
      storage: '128GB',
      colour: 'Midnight',
      cost_price: 15000,
      retail_price: 18999,
      dealer_price: 16500,
    });
    assert(skuRes.status === 201, `Create SKU failed: ${JSON.stringify(skuRes.body)}`);
    createdSkuId = skuRes.body.sku_id;
    console.log('1. Product SKU registered:', createdSkuId);

    // 2. Register devices with unique IMEIs + test invalid IMEI rejection
    const badImei = await request(server, 'POST', `/api/skus/${createdSkuId}/register-devices`, whToken, {
      qty: 1,
      mode: 'MANUAL',
      imeis: ['INVALID_IMEI'],
    });
    assert(badImei.status === 400, 'Invalid IMEI should be rejected with 400');

    const imei1 = `86990000${ts}1`;
    const imei2 = `86990000${ts}2`;
    const regRes = await request(server, 'POST', `/api/skus/${createdSkuId}/register-devices`, whToken, {
      qty: 2,
      mode: 'MANUAL',
      imeis: [imei1, imei2],
    });
    assert(regRes.status === 201, `Register devices failed: ${JSON.stringify(regRes.body)}`);
    const devsRes = await request(server, 'GET', `/api/devices?sku_id=${createdSkuId}`, whToken);
    assert(devsRes.status === 200 && devsRes.body.length === 2, 'Expected 2 registered devices');
    const dev1Id = devsRes.body.find((d: any) => d.imeis[0]?.imei === imei1).device_id;
    const dev2Id = devsRes.body.find((d: any) => d.imeis[0]?.imei === imei2).device_id;

    // Duplicate IMEI rejection
    const dupImei = await request(server, 'POST', `/api/skus/${createdSkuId}/register-devices`, whToken, {
      qty: 1,
      mode: 'MANUAL',
      imeis: [imei1],
    });
    assert(dupImei.status === 409, 'Duplicate IMEI should be rejected with 409');
    console.log('2. Devices registered & invalid/duplicate IMEI validation passed');

    // 3. Allocate/transfer device 1 from Warehouse -> Retail (department transfer)
    const dtrRes = await request(server, 'POST', '/api/distribution/transfers', whToken, {
      to_department: 'RETAIL',
      device_ids: [dev1Id],
      notes: 'E2E audit transfer',
    });
    assert(dtrRes.status === 201, `Dept transfer failed: ${JSON.stringify(dtrRes.body)}`);
    const dtrRecv = await request(server, 'POST', `/api/distribution/transfers/${dtrRes.body.transfer_id}/receive`, cashierToken, {});
    assert(dtrRecv.status === 200, `Dept transfer receive failed: ${JSON.stringify(dtrRecv.body)}`);

    // Move dev1 to storeBranchId for cashier1 checkout test
    await prisma.device.update({ where: { device_id: dev1Id }, data: { branch_id: storeBranchId } });
    console.log('3. Warehouse -> Retail allocation & receipt passed');

    // 4. Branch transfer test on dev2 (WH-HQ -> ST-BLR1)
    const brTr = await request(server, 'POST', '/api/transfers', whToken, {
      imei: imei2,
      to_branch: storeBranchId,
      notes: 'E2E branch transfer',
    });
    assert(brTr.status === 201, `Branch transfer failed: ${JSON.stringify(brTr.body)}`);
    const brRecv = await request(server, 'POST', `/api/transfers/${brTr.body.transfer_id}/receive`, whToken, {
      scanned_imei: imei2,
    });
    assert(brRecv.status === 200, `Branch transfer receive failed: ${JSON.stringify(brRecv.body)}`);
    console.log('4. Branch-to-branch transfer & IMEI verification passed');

    // 5. Retail POS sale on imei1 + duplicate sale rejection
    const saleRes = await request(server, 'POST', '/api/pos/checkout', cashierToken, {
      imeis: [imei1],
      customer_name: 'Audit Test Customer',
      customer_phone: '9988776655',
      discount: 0,
      payments: [{ method: 'CASH', amount: 18999, external_ref: `CASH-AUDIT-${ts}` }],
    });
    assert(saleRes.status === 201, `POS checkout failed: ${JSON.stringify(saleRes.body)}`);
    const invId = saleRes.body.invoice.invoice_id;
    const invNo = saleRes.body.invoice.invoice_number;

    const dupSale = await request(server, 'POST', '/api/pos/checkout', cashierToken, {
      imeis: [imei1],
      customer_name: 'Audit Test Customer',
      customer_phone: '9988776655',
      discount: 0,
      payments: [{ method: 'CASH', amount: 18999, external_ref: `CASH-AUDIT-DUP-${ts}` }],
    });
    assert(dupSale.status === 409, 'Duplicate sale of sold IMEI must return 409');
    console.log('5. Retail POS sale & duplicate IMEI sale guard passed');

    // 6 & 7. Retrieve invoice & check inventory after sale
    const getInv = await request(server, 'GET', `/api/invoices/${invId}`, cashierToken);
    assert(getInv.status === 200 && getInv.body.invoice_number === invNo, 'Retrieve invoice failed');
    const devCheck = await request(server, 'GET', `/api/devices?department=RETAIL&search=${imei1}`, cashierToken);
    assert(devCheck.status === 200 && devCheck.body[0]?.state === 'SOLD', 'Device state should be SOLD');
    console.log('6 & 7. Invoice retrieval & post-sale inventory check passed');

    // 8 & 9. Register retail warranty claim + duplicate guard + process return
    const clmRes = await request(server, 'POST', '/api/retail/returns', cashierToken, {
      invoice_number: invNo,
      imei: imei1,
      claim_type: 'Warranty',
      fault: 'Display flicker',
      condition: 'Intact',
    });
    assert(clmRes.status === 201, `Register claim failed: ${JSON.stringify(clmRes.body)}`);
    const claimId = clmRes.body.return_id;

    const dupClm = await request(server, 'POST', '/api/retail/returns', cashierToken, {
      invoice_number: invNo,
      imei: imei1,
      claim_type: 'Warranty',
      fault: 'Display flicker',
      condition: 'Intact',
    });
    assert(dupClm.status === 409, 'Duplicate active claim must return 409');

    const updClm = await request(server, 'PATCH', `/api/retail/returns/${claimId}/status`, adminToken, {
      status: 'Completed',
      outcome: 'WARRANTY_REPAIR',
      remarks: 'Repaired and verified in E2E test',
      release_to_stock: false,
    });
    assert(updClm.status === 200, `Update claim failed: ${JSON.stringify(updClm.body)}`);
    console.log('8 & 9. Retail warranty claim, duplicate guard, and status update passed');

    // 10 & 11. Wholesale order & payment
    const dealers = await request(server, 'GET', '/api/parties?type=DEALER', wslToken);
    assert(dealers.status === 200 && dealers.body.length > 0, 'No dealer found');
    const dealerId = dealers.body[0].party_id;

    const payRes = await request(server, 'POST', '/api/payments', wslToken, {
      party_id: dealerId,
      method: 'UPI',
      amount: 100,
      external_ref: `E2E-PAY-${ts}`,
      notes: 'Audit test advance payment',
    });
    assert(payRes.status === 201, `Wholesale payment failed: ${JSON.stringify(payRes.body)}`);
    console.log('10 & 11. Wholesale dealer & payment flow passed');

    // 12. Create new staff account & verify RBAC
    const staffRes = await request(server, 'POST', '/api/users', adminToken, {
      name: `Audit Staff ${ts}`,
      email: `audit.staff.${ts}@vivoerp.local`,
      password: 'Password@123',
      role: 'CASHIER',
      branch_id: storeBranchId,
    });
    assert(staffRes.status === 201, `Create staff failed: ${JSON.stringify(staffRes.body)}`);
    createdUserId = staffRes.body.user_id;
    console.log('12. Staff account created:', createdUserId);

    // 13. Verify RBAC restrictions
    const rbac1 = await request(server, 'GET', '/api/users', cashierToken);
    assert(rbac1.status === 403, `Cashier accessing /api/users should be 403, got ${rbac1.status}`);
    const rbac2 = await request(server, 'GET', '/api/warranty/claims', cashierToken);
    assert(rbac2.status === 403, `Cashier accessing wholesale /api/warranty/claims should be 403, got ${rbac2.status}`);
    const rbac3 = await request(server, 'GET', '/api/retail/returns', wslToken);
    assert(rbac3.status === 403, `Wholesale accessing /api/retail/returns should be 403, got ${rbac3.status}`);
    const rbac4 = await request(server, 'GET', '/api/reports/stock-by-branch', cashierToken);
    assert(rbac4.status === 403, `Cashier accessing /api/reports/stock-by-branch should be 403, got ${rbac4.status}`);
    console.log('13. Role-based access control (403) checks passed');

    console.log('\nALL 13 AUDIT & E2E TESTS PASSED SUCCESSFULLY!');
  } finally {
    // Cleanup test user if created
    if (createdUserId) {
      await prisma.auditLog.deleteMany({ where: { user_id: createdUserId } }).catch(() => {});
      await prisma.user.delete({ where: { user_id: createdUserId } }).catch(() => {});
    }
    server.close();
    await prisma.$disconnect();
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
