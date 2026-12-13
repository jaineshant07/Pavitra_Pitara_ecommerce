const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const {
  createOrderSchema,
  trackOrderSchema,
  createEnquirySchema
} = require('../utils/validation');
const { orderLimiter, trackLimiter, enquiryLimiter } = require('../middleware/rateLimits');

const catalogueMetaPath = path.join(__dirname, '..', 'data', 'catalogue.json');
const catalogueMeta = JSON.parse(fs.readFileSync(catalogueMetaPath, 'utf8'));

function generateOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PP-${y}${m}${d}-${suffix}`;
}

function getUpiInfo() {
  return {
    upiId: process.env.UPI_ID || null,
    payeeName: process.env.UPI_PAYEE_NAME || 'Pavitra Pitara'
  };
}

function createPublicRouter(db) {
  const router = express.Router();

  router.get('/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      return res.json({ ok: true });
    } catch {
      return res.status(503).json({ ok: false });
    }
  });

  router.get('/catalogue-meta', (_req, res) => {
    return res.json({
      festivals: catalogueMeta.festivals || [],
      deliveryFeeInr: 60,
      freeDeliveryThresholdInr: 699,
      cutoffs: {
        outstationDays: 8,
        localDays: 2
      }
    });
  });

  router.get('/products', async (_req, res, next) => {
    try {
      const result = await db.query(
        `SELECT sku, slug, name_en, name_hi, category, status, price_inr, stock,
                is_visible, short_desc, tradition_note, contents, buy_fresh
         FROM products
         WHERE is_visible = TRUE
         ORDER BY sort_order ASC, sku ASC`
      );
      return res.json({ products: result.rows });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/products/:identifier', async (req, res, next) => {
    try {
      const identifier = String(req.params.identifier || '').trim();
      const result = await db.query(
        `SELECT sku, slug, name_en, name_hi, category, status, price_inr, stock,
                is_visible, short_desc, tradition_note, contents, buy_fresh
         FROM products
         WHERE is_visible = TRUE AND (sku = $1 OR slug = $1)
         LIMIT 1`,
        [identifier]
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Kit not found' });
      }
      return res.json({ product: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/orders', orderLimiter, async (req, res, next) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid order data',
        details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
      });
    }

    const input = parsed.data;

    // Aggregate quantities by SKU
    const qtyBySku = new Map();
    for (const item of input.items) {
      const prev = qtyBySku.get(item.sku) || 0;
      const nextQty = prev + item.quantity;
      if (nextQty > 20) {
        return res.status(400).json({ error: `Maximum 20 units allowed per kit (${item.sku})` });
      }
      qtyBySku.set(item.sku, nextQty);
    }

    const skus = Array.from(qtyBySku.keys()).sort();
    const client = await db.connect();

    try {
      await client.query('BEGIN');

      // Idempotency check inside transaction
      const existingRes = await client.query(
        `SELECT id, order_number, subtotal_inr, delivery_fee_inr, total_inr,
                order_status, payment_status, created_at
         FROM orders
         WHERE idempotency_key = $1`,
        [input.idempotencyKey]
      );

      if (existingRes.rowCount > 0) {
        const existing = existingRes.rows[0];
        const existingItems = await client.query(
          `SELECT product_sku AS sku, product_name_en AS name_en,
                  unit_price_inr, quantity, line_total_inr
           FROM order_items
           WHERE order_id = $1
           ORDER BY id ASC`,
          [existing.id]
        );
        await client.query('COMMIT');
        return res.status(200).json({
          deduplicated: true,
          order: {
            orderNumber: existing.order_number,
            subtotalInr: existing.subtotal_inr,
            deliveryFeeInr: existing.delivery_fee_inr,
            totalInr: existing.total_inr,
            orderStatus: existing.order_status,
            paymentStatus: existing.payment_status,
            createdAt: existing.created_at,
            items: existingItems.rows
          },
          upi: getUpiInfo()
        });
      }

      // Lock products in deterministic SKU order
      const prodRes = await client.query(
        `SELECT sku, name_en, status, price_inr, stock, is_visible
         FROM products
         WHERE sku = ANY($1::varchar[])
         ORDER BY sku ASC
         FOR UPDATE`,
        [skus]
      );

      const prodMap = new Map(prodRes.rows.map((r) => [r.sku, r]));

      let subtotalInr = 0;
      const lineItems = [];

      for (const sku of skus) {
        const qty = qtyBySku.get(sku);
        const prod = prodMap.get(sku);
        if (!prod || !prod.is_visible) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: `Kit ${sku} is not available` });
        }
        if (prod.status !== 'active' || prod.price_inr === null) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: `${prod.name_en} is coming soon and cannot be ordered yet` });
        }
        if (prod.stock < qty) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error:
              prod.stock === 0
                ? `${prod.name_en} is currently out of stock`
                : `Only ${prod.stock} unit(s) of ${prod.name_en} available in stock`
          });
        }

        const lineTotal = prod.price_inr * qty;
        subtotalInr += lineTotal;
        lineItems.push({
          sku: prod.sku,
          name_en: prod.name_en,
          unit_price_inr: prod.price_inr,
          quantity: qty,
          line_total_inr: lineTotal
        });
      }

      const deliveryFeeInr = subtotalInr < 699 ? 60 : 0;
      const totalInr = subtotalInr + deliveryFeeInr;
      const orderNumber = generateOrderNumber();

      // Decrement stock
      for (const item of lineItems) {
        await client.query(
          `UPDATE products
           SET stock = stock - $1, updated_at = NOW()
           WHERE sku = $2`,
          [item.quantity, item.sku]
        );
      }

      const orderInsert = await client.query(
        `INSERT INTO orders (
          order_number, idempotency_key, customer_name, mobile, email,
          address, city, state, pin, note,
          subtotal_inr, delivery_fee_inr, total_inr,
          order_status, payment_status, payment_method
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'received','pending','upi_manual')
        RETURNING id, order_number, subtotal_inr, delivery_fee_inr, total_inr,
                  order_status, payment_status, created_at`,
        [
          orderNumber,
          input.idempotencyKey,
          input.customerName,
          input.mobile,
          input.email,
          input.address,
          input.city,
          input.state,
          input.pin,
          input.note,
          subtotalInr,
          deliveryFeeInr,
          totalInr
        ]
      );

      const createdOrder = orderInsert.rows[0];

      for (const item of lineItems) {
        await client.query(
          `INSERT INTO order_items (
            order_id, product_sku, product_name_en, unit_price_inr, quantity, line_total_inr
          ) VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            createdOrder.id,
            item.sku,
            item.name_en,
            item.unit_price_inr,
            item.quantity,
            item.line_total_inr
          ]
        );
      }

      await client.query('COMMIT');

      return res.status(201).json({
        deduplicated: false,
        order: {
          orderNumber: createdOrder.order_number,
          subtotalInr: createdOrder.subtotal_inr,
          deliveryFeeInr: createdOrder.delivery_fee_inr,
          totalInr: createdOrder.total_inr,
          orderStatus: createdOrder.order_status,
          paymentStatus: createdOrder.payment_status,
          createdAt: createdOrder.created_at,
          items: lineItems
        },
        upi: getUpiInfo()
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return next(err);
    } finally {
      client.release();
    }
  });

  router.post('/track', trackLimiter, async (req, res, next) => {
    const parsed = trackOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Enter a valid order number and mobile number'
      });
    }

    const { orderNumber, mobile } = parsed.data;
    try {
      const orderRes = await db.query(
        `SELECT id, order_number, city, state, subtotal_inr, delivery_fee_inr, total_inr,
                order_status, payment_status, created_at, updated_at
         FROM orders
         WHERE order_number = $1 AND mobile = $2
         LIMIT 1`,
        [orderNumber, mobile]
      );

      if (orderRes.rowCount === 0) {
        return res.status(404).json({ error: 'No matching order found. Please check your order number and mobile number.' });
      }

      const order = orderRes.rows[0];
      const itemsRes = await db.query(
        `SELECT product_sku AS sku, product_name_en AS name_en, unit_price_inr, quantity, line_total_inr
         FROM order_items
         WHERE order_id = $1
         ORDER BY id ASC`,
        [order.id]
      );

      return res.json({
        order: {
          orderNumber: order.order_number,
          city: order.city,
          state: order.state,
          subtotalInr: order.subtotal_inr,
          deliveryFeeInr: order.delivery_fee_inr,
          totalInr: order.total_inr,
          orderStatus: order.order_status,
          paymentStatus: order.payment_status,
          createdAt: order.created_at,
          updatedAt: order.updated_at,
          items: itemsRes.rows
        },
        upi: getUpiInfo()
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/enquiries', enquiryLimiter, async (req, res, next) => {
    const parsed = createEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid enquiry details'
      });
    }

    const { productSku, name, contact, city, message, enquiryType } = parsed.data;
    try {
      if (productSku) {
        const prodCheck = await db.query('SELECT sku FROM products WHERE sku = $1 LIMIT 1', [productSku]);
        if (prodCheck.rowCount === 0) {
          return res.status(400).json({ error: 'Invalid kit selected' });
        }
      }

      const result = await db.query(
        `INSERT INTO enquiries (product_sku, name, contact, city, message, enquiry_type)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, created_at`,
        [productSku, name, contact, city, message, enquiryType]
      );

      return res.status(201).json({
        enquiry: {
          id: result.rows[0].id,
          createdAt: result.rows[0].created_at
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createPublicRouter };
