process.env.NODE_ENV = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const bcrypt = require('bcrypt');

const { createApp } = require('../server');
const { sanitizeCsvCell } = require('../utils/csv');

const catalogue = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'catalogue.json'), 'utf8')
);

function createMockDb() {
  const products = new Map();
  catalogue.products.forEach((p, idx) => {
    products.set(p.sku, { ...p, sort_order: idx + 1, updated_at: new Date().toISOString() });
  });

  const orders = [];
  const orderItems = [];
  const enquiries = [];
  const sessions = new Map();
  let nextOrderId = 1;
  let nextItemId = 1;
  let nextEnquiryId = 1;

  async function query(sql, params = []) {
    const s = sql.replace(/\s+/g, ' ').trim();

    if (s === 'SELECT 1' || s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }

    if (s.startsWith('SELECT sku, slug, name_en, name_hi, category, status, price_inr, stock, is_visible')) {
      if (s.includes('WHERE is_visible = TRUE AND (sku = $1 OR slug = $1)')) {
        const found = Array.from(products.values()).find(
          (p) => p.is_visible && (p.sku === params[0] || p.slug === params[0])
        );
        return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
      }
      const rows = Array.from(products.values())
        .filter((p) => p.is_visible)
        .sort((a, b) => a.sort_order - b.sort_order);
      return { rows, rowCount: rows.length };
    }

    if (s.startsWith('SELECT id, order_number, subtotal_inr, delivery_fee_inr, total_inr, order_status, payment_status, created_at FROM orders WHERE idempotency_key = $1')) {
      const found = orders.find((o) => o.idempotency_key === params[0]);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }

    if (s.startsWith('SELECT sku, name_en, status, price_inr, stock, is_visible FROM products WHERE sku = ANY($1::varchar[])')) {
      const skus = params[0];
      const rows = skus.map((sku) => products.get(sku)).filter(Boolean);
      return { rows, rowCount: rows.length };
    }

    if (s.startsWith('UPDATE products SET stock = stock - $1')) {
      const p = products.get(params[1]);
      p.stock -= params[0];
      return { rows: [], rowCount: 1 };
    }

    if (s.startsWith('UPDATE products SET stock = stock + $1')) {
      const p = products.get(params[1]);
      p.stock += params[0];
      return { rows: [], rowCount: 1 };
    }

    if (s.startsWith('INSERT INTO orders')) {
      const row = {
        id: nextOrderId++,
        order_number: params[0],
        idempotency_key: params[1],
        customer_name: params[2],
        mobile: params[3],
        email: params[4],
        address: params[5],
        city: params[6],
        state: params[7],
        pin: params[8],
        note: params[9],
        subtotal_inr: params[10],
        delivery_fee_inr: params[11],
        total_inr: params[12],
        order_status: 'received',
        payment_status: 'pending',
        stock_restored: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      orders.push(row);
      return { rows: [row], rowCount: 1 };
    }

    if (s.startsWith('INSERT INTO order_items')) {
      const row = {
        id: nextItemId++,
        order_id: params[0],
        product_sku: params[1],
        product_name_en: params[2],
        unit_price_inr: params[3],
        quantity: params[4],
        line_total_inr: params[5]
      };
      orderItems.push(row);
      return { rows: [row], rowCount: 1 };
    }

    if (s.startsWith('SELECT product_sku AS sku, product_name_en AS name_en, unit_price_inr, quantity, line_total_inr FROM order_items WHERE order_id = $1')) {
      const rows = orderItems
        .filter((i) => i.order_id === params[0])
        .map((i) => ({
          sku: i.product_sku,
          name_en: i.product_name_en,
          unit_price_inr: i.unit_price_inr,
          quantity: i.quantity,
          line_total_inr: i.line_total_inr
        }));
      return { rows, rowCount: rows.length };
    }

    if (s.startsWith('SELECT id, order_number, city, state, subtotal_inr')) {
      const found = orders.find((o) => o.order_number === params[0] && o.mobile === params[1]);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }

    if (s.startsWith('SELECT sku FROM products WHERE sku = $1')) {
      const p = products.get(params[0]);
      return { rows: p ? [{ sku: p.sku }] : [], rowCount: p ? 1 : 0 };
    }

    if (s.startsWith('INSERT INTO enquiries')) {
      const row = {
        id: nextEnquiryId++,
        product_sku: params[0],
        name: params[1],
        contact: params[2],
        city: params[3],
        message: params[4],
        enquiry_type: params[5],
        created_at: new Date().toISOString()
      };
      enquiries.push(row);
      return { rows: [row], rowCount: 1 };
    }

    if (s.startsWith('INSERT INTO admin_sessions')) {
      sessions.set(params[0], {
        id: params[0],
        username: params[1],
        revoked: false,
        expires_at: new Date(Date.now() + 12 * 3600 * 1000).toISOString()
      });
      return { rows: [], rowCount: 1 };
    }

    if (s.startsWith('SELECT id, username, expires_at FROM admin_sessions')) {
      const sess = sessions.get(params[0]);
      const valid = sess && !sess.revoked && new Date(sess.expires_at).getTime() > Date.now();
      return { rows: valid ? [sess] : [], rowCount: valid ? 1 : 0 };
    }

    if (s.startsWith('UPDATE admin_sessions SET revoked = TRUE')) {
      const sess = sessions.get(params[0]);
      if (sess) sess.revoked = true;
      return { rows: [], rowCount: 1 };
    }

    if (s.startsWith('SELECT id, order_status, payment_status, stock_restored FROM orders WHERE id = $1')) {
      const found = orders.find((o) => o.id === params[0]);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }

    if (s.startsWith('SELECT product_sku, quantity FROM order_items WHERE order_id = $1')) {
      const rows = orderItems.filter((i) => i.order_id === params[0]);
      return { rows, rowCount: rows.length };
    }

    if (s.startsWith('UPDATE orders SET order_status = $1')) {
      const found = orders.find((o) => o.id === params[3]);
      found.order_status = params[0];
      found.payment_status = params[1];
      found.stock_restored = params[2];
      found.updated_at = new Date().toISOString();
      return { rows: [found], rowCount: 1 };
    }

    if (s.startsWith('SELECT o.order_number, o.created_at')) {
      const rows = orders.map((o) => ({
        ...o,
        items_summary: orderItems
          .filter((i) => i.order_id === o.id)
          .map((i) => `${i.product_sku} x${i.quantity}`)
          .join('; ')
      }));
      return { rows, rowCount: rows.length };
    }

    if (s.startsWith('SELECT sku, price_inr, stock, is_visible, status FROM products WHERE sku = $1')) {
      const p = products.get(params[0]);
      return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
    }

    if (s.startsWith('UPDATE products SET price_inr = $1')) {
      const p = products.get(params[4]);
      p.price_inr = params[0];
      p.stock = params[1];
      p.is_visible = params[2];
      p.status = params[3];
      return { rows: [p], rowCount: 1 };
    }

    throw new Error(`Unhandled mock SQL: ${s}`);
  }

  return {
    query,
    connect: async () => ({
      query,
      release: () => {}
    }),
    _products: products,
    _orders: orders
  };
}

async function startTestServer() {
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync('TestPass123!', 6);

  const db = createMockDb();
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    db,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test('Pavitra Pitara API suite', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  await t.test('GET /api/products returns 4 active and 11 coming_soon kits with CSP header', async () => {
    const res = await fetch(`${srv.baseUrl}/api/products`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('content-security-policy'), 'Helmet CSP header must be present');
    const data = await res.json();
    assert.equal(data.products.length, 15);
    assert.equal(data.products.filter((p) => p.status === 'active').length, 4);
    assert.equal(data.products.filter((p) => p.status === 'coming_soon').length, 11);
  });

  await t.test('POST /api/orders calculates ₹60 delivery under ₹699 and free at ₹699+', async () => {
    // 1x PP-DAILY (399) => +60 delivery = 459
    const res1 = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: 'idem-key-0001',
        customerName: 'Ramesh Sharma',
        mobile: '9876543210',
        address: '12 Mandir Marg',
        city: 'Jaipur',
        state: 'Rajasthan',
        pin: '302001',
        items: [{ sku: 'PP-DAILY', quantity: 1 }]
      })
    });
    assert.equal(res1.status, 201);
    const body1 = await res1.json();
    assert.equal(body1.order.subtotalInr, 399);
    assert.equal(body1.order.deliveryFeeInr, 60);
    assert.equal(body1.order.totalInr, 459);

    // 1x PP-SAT (899) => free delivery = 899
    const res2 = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: 'idem-key-0002',
        customerName: 'Sita Devi',
        mobile: '9876543211',
        address: '45 Civil Lines',
        city: 'Lucknow',
        state: 'UP',
        pin: '226001',
        items: [{ sku: 'PP-SAT', quantity: 1 }]
      })
    });
    assert.equal(res2.status, 201);
    const body2 = await res2.json();
    assert.equal(body2.order.subtotalInr, 899);
    assert.equal(body2.order.deliveryFeeInr, 0);
    assert.equal(body2.order.totalInr, 899);
  });

  await t.test('POST /api/orders deduplicates retried submission without double-decrementing stock', async () => {
    const stockBefore = srv.db._products.get('PP-SHIV').stock;
    const payload = {
      idempotencyKey: 'idem-key-retry-0003',
      customerName: 'Amit Verma',
      mobile: '9876543212',
      address: '88 Station Road',
      city: 'Patna',
      state: 'Bihar',
      pin: '800001',
      items: [{ sku: 'PP-SHIV', quantity: 2 }]
    };

    const r1 = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.equal(r1.status, 201);
    const d1 = await r1.json();

    const r2 = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.deduplicated, true);
    assert.equal(d2.order.orderNumber, d1.order.orderNumber);
    assert.equal(srv.db._products.get('PP-SHIV').stock, stockBefore - 2);
  });

  await t.test('POST /api/orders rejects coming-soon kit, insufficient stock, and bad PIN', async () => {
    const badPin = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: 'idem-bad-pin-0004',
        customerName: 'Test User',
        mobile: '9876543210',
        address: '12 Road',
        city: 'Delhi',
        state: 'Delhi',
        pin: '1234',
        items: [{ sku: 'PP-DAILY', quantity: 1 }]
      })
    });
    assert.equal(badPin.status, 400);

    const comingSoon = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: 'idem-soon-0005',
        customerName: 'Test User',
        mobile: '9876543210',
        address: '12 Road',
        city: 'Delhi',
        state: 'Delhi',
        pin: '110001',
        items: [{ sku: 'PP-GAN', quantity: 1 }]
      })
    });
    assert.equal(comingSoon.status, 400);

    // Order more than stock (stock for PP-NAV is 25, max qty per item is 20 so set stock to 1)
    srv.db._products.get('PP-NAV').stock = 1;
    const overStock = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: 'idem-stock-0006',
        customerName: 'Test User',
        mobile: '9876543210',
        address: '12 Road',
        city: 'Delhi',
        state: 'Delhi',
        pin: '110001',
        items: [{ sku: 'PP-NAV', quantity: 2 }]
      })
    });
    assert.equal(overStock.status, 409);
  });

  await t.test('Admin auth, order cancellation stock return, and CSV formula protection', async () => {
    const unauth = await fetch(`${srv.baseUrl}/api/admin/orders`);
    assert.equal(unauth.status, 401);

    const loginRes = await fetch(`${srv.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'TestPass123!' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie').split(';')[0];

    // Cancel order #1 (PP-DAILY x1) and verify stock is restored
    const stockBeforeCancel = srv.db._products.get('PP-DAILY').stock;
    const cancelRes = await fetch(`${srv.baseUrl}/api/admin/orders/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ orderStatus: 'cancelled' })
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(srv.db._products.get('PP-DAILY').stock, stockBeforeCancel + 1);

    // Cancelling again must NOT double-restore stock
    const cancelAgain = await fetch(`${srv.baseUrl}/api/admin/orders/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ orderStatus: 'cancelled' })
    });
    assert.equal(cancelAgain.status, 200);
    assert.equal(srv.db._products.get('PP-DAILY').stock, stockBeforeCancel + 1);

    // CSV formula injection protection
    assert.equal(sanitizeCsvCell('=CMD("calc")'), "'=CMD(\"calc\")".includes('"') ? "\"'=CMD(\"\"calc\"\")\"" : "'=CMD(\"calc\")");
    assert.equal(sanitizeCsvCell('+12345'), "'+12345");
    assert.equal(sanitizeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  });
});
