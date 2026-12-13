const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcrypt');
const {
  adminLoginSchema,
  adminOrderUpdateSchema,
  adminProductUpdateSchema
} = require('../utils/validation');
const { toCsv } = require('../utils/csv');
const { SESSION_COOKIE_NAME, createRequireAdmin } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimits');

function createAdminRouter(db) {
  const router = express.Router();
  const requireAdmin = createRequireAdmin(db);
  const isProd = process.env.NODE_ENV === 'production';

  function cookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'strict',
      secure: isProd,
      path: '/',
      maxAge: 12 * 60 * 60 * 1000
    };
  }

  router.post('/login', loginLimiter, async (req, res, next) => {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const expectedUser = process.env.ADMIN_USERNAME || 'admin';
    const passwordHash = process.env.ADMIN_PASSWORD_HASH;
    if (!passwordHash) {
      return res.status(503).json({ error: 'Admin login is not configured on the server' });
    }

    try {
      const { username, password } = parsed.data;
      const userMatches = username === expectedUser;
      const passMatches = await bcrypt.compare(password, passwordHash);

      if (!userMatches || !passMatches) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }

      const sessionId = crypto.randomBytes(48).toString('hex');
      await db.query(
        `INSERT INTO admin_sessions (id, username, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '12 hours')`,
        [sessionId, username]
      );

      res.cookie(SESSION_COOKIE_NAME, sessionId, cookieOptions());
      return res.json({ username });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const sessionId = req.cookies && req.cookies[SESSION_COOKIE_NAME];
      if (sessionId) {
        await db.query('UPDATE admin_sessions SET revoked = TRUE WHERE id = $1', [sessionId]);
      }
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: 'strict',
        secure: isProd,
        path: '/'
      });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireAdmin, (req, res) => {
    return res.json({ username: req.admin.username });
  });

  router.get('/orders', requireAdmin, async (_req, res, next) => {
    try {
      const ordersRes = await db.query(
        `SELECT id, order_number, customer_name, mobile, email, address, city, state, pin, note,
                subtotal_inr, delivery_fee_inr, total_inr, order_status, payment_status,
                stock_restored, created_at, updated_at
         FROM orders
         ORDER BY created_at DESC
         LIMIT 200`
      );

      const orderIds = ordersRes.rows.map((o) => o.id);
      let itemsByOrder = new Map();
      if (orderIds.length > 0) {
        const itemsRes = await db.query(
          `SELECT order_id, product_sku AS sku, product_name_en AS name_en,
                  unit_price_inr, quantity, line_total_inr
           FROM order_items
           WHERE order_id = ANY($1::int[])
           ORDER BY id ASC`,
          [orderIds]
        );
        for (const item of itemsRes.rows) {
          if (!itemsByOrder.has(item.order_id)) {
            itemsByOrder.set(item.order_id, []);
          }
          itemsByOrder.get(item.order_id).push(item);
        }
      }

      const orders = ordersRes.rows.map((o) => ({
        ...o,
        items: itemsByOrder.get(o.id) || []
      }));

      return res.json({ orders });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/orders/:id', requireAdmin, async (req, res, next) => {
    const orderId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'Invalid order ID' });
    }

    const parsed = adminOrderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid update payload'
      });
    }

    const { orderStatus, paymentStatus } = parsed.data;
    const client = await db.connect();

    try {
      await client.query('BEGIN');

      const existingRes = await client.query(
        `SELECT id, order_status, payment_status, stock_restored
         FROM orders
         WHERE id = $1
         FOR UPDATE`,
        [orderId]
      );

      if (existingRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Order not found' });
      }

      const existing = existingRes.rows[0];
      const nextOrderStatus = orderStatus ?? existing.order_status;
      const nextPaymentStatus = paymentStatus ?? existing.payment_status;
      let stockRestored = existing.stock_restored;

      // Return stock once if transitioning to cancelled
      if (nextOrderStatus === 'cancelled' && existing.order_status !== 'cancelled' && !existing.stock_restored) {
        const itemsRes = await client.query(
          `SELECT product_sku, quantity
           FROM order_items
           WHERE order_id = $1`,
          [orderId]
        );
        for (const item of itemsRes.rows) {
          await client.query(
            `UPDATE products
             SET stock = stock + $1, updated_at = NOW()
             WHERE sku = $2`,
            [item.quantity, item.product_sku]
          );
        }
        stockRestored = true;
      }

      const updateRes = await client.query(
        `UPDATE orders
         SET order_status = $1,
             payment_status = $2,
             stock_restored = $3,
             updated_at = NOW()
         WHERE id = $4
         RETURNING id, order_number, order_status, payment_status, stock_restored, updated_at`,
        [nextOrderStatus, nextPaymentStatus, stockRestored, orderId]
      );

      await client.query('COMMIT');
      return res.json({ order: updateRes.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return next(err);
    } finally {
      client.release();
    }
  });

  router.get('/orders/export.csv', requireAdmin, async (_req, res, next) => {
    try {
      const ordersRes = await db.query(
        `SELECT o.order_number, o.created_at, o.customer_name, o.mobile, o.email,
                o.address, o.city, o.state, o.pin, o.note,
                o.subtotal_inr, o.delivery_fee_inr, o.total_inr,
                o.order_status, o.payment_status,
                COALESCE(
                  STRING_AGG(oi.product_sku || ' x' || oi.quantity, '; ' ORDER BY oi.id),
                  ''
                ) AS items_summary
         FROM orders o
         LEFT JOIN order_items oi ON oi.order_id = o.id
         GROUP BY o.id
         ORDER BY o.created_at DESC`
      );

      const headers = [
        'Order Number',
        'Created At',
        'Customer Name',
        'Mobile',
        'Email',
        'Address',
        'City',
        'State',
        'PIN',
        'Note',
        'Items',
        'Subtotal (INR)',
        'Delivery Fee (INR)',
        'Total (INR)',
        'Order Status',
        'Payment Status'
      ];

      const rows = ordersRes.rows.map((r) => [
        r.order_number,
        new Date(r.created_at).toISOString(),
        r.customer_name,
        r.mobile,
        r.email || '',
        r.address,
        r.city,
        r.state,
        r.pin,
        r.note || '',
        r.items_summary,
        r.subtotal_inr,
        r.delivery_fee_inr,
        r.total_inr,
        r.order_status,
        r.payment_status
      ]);

      const csv = toCsv(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="pavitra-pitara-orders.csv"');
      return res.send(csv);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/enquiries', requireAdmin, async (_req, res, next) => {
    try {
      const result = await db.query(
        `SELECT e.id, e.product_sku, p.name_en AS product_name_en,
                e.name, e.contact, e.city, e.message, e.enquiry_type, e.created_at
         FROM enquiries e
         LEFT JOIN products p ON p.sku = e.product_sku
         ORDER BY e.created_at DESC
         LIMIT 300`
      );
      return res.json({ enquiries: result.rows });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/products', requireAdmin, async (_req, res, next) => {
    try {
      const result = await db.query(
        `SELECT sku, slug, name_en, name_hi, category, status, price_inr, stock, is_visible, updated_at
         FROM products
         ORDER BY sort_order ASC, sku ASC`
      );
      return res.json({ products: result.rows });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/products/:sku', requireAdmin, async (req, res, next) => {
    const sku = String(req.params.sku || '').trim();
    const parsed = adminProductUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid product update'
      });
    }

    const { priceInr, stock, isVisible, status } = parsed.data;
    try {
      const existingRes = await db.query(
        'SELECT sku, price_inr, stock, is_visible, status FROM products WHERE sku = $1 LIMIT 1',
        [sku]
      );
      if (existingRes.rowCount === 0) {
        return res.status(404).json({ error: 'Product not found' });
      }
      const cur = existingRes.rows[0];
      const nextPrice = priceInr !== undefined ? priceInr : cur.price_inr;
      const nextStock = stock !== undefined ? stock : cur.stock;
      const nextVisible = isVisible !== undefined ? isVisible : cur.is_visible;
      const nextStatus = status !== undefined ? status : cur.status;

      const updated = await db.query(
        `UPDATE products
         SET price_inr = $1,
             stock = $2,
             is_visible = $3,
             status = $4,
             updated_at = NOW()
         WHERE sku = $5
         RETURNING sku, name_en, status, price_inr, stock, is_visible, updated_at`,
        [nextPrice, nextStock, nextVisible, nextStatus, sku]
      );

      return res.json({ product: updated.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createAdminRouter };
