const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

async function seed(db = pool) {
  const cataloguePath = path.join(__dirname, '..', 'data', 'catalogue.json');
  const raw = fs.readFileSync(cataloguePath, 'utf8');
  const catalogue = JSON.parse(raw);

  let inserted = 0;
  for (let i = 0; i < catalogue.products.length; i++) {
    const p = catalogue.products[i];
    const res = await db.query(
      `INSERT INTO products (
        sku, slug, name_en, name_hi, category, status, price_inr, stock,
        is_visible, short_desc, tradition_note, contents, buy_fresh, sort_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14)
      ON CONFLICT (sku) DO NOTHING`,
      [
        p.sku,
        p.slug,
        p.name_en,
        p.name_hi,
        p.category,
        p.status,
        p.price_inr,
        p.stock,
        p.is_visible,
        p.short_desc,
        p.tradition_note,
        JSON.stringify(p.contents),
        JSON.stringify(p.buy_fresh),
        i + 1
      ]
    );
    inserted += res.rowCount || 0;
  }
  return inserted;
}

if (require.main === module) {
  seed()
    .then((count) => {
      console.log(`Catalogue seed completed (${count} new products added).`);
      return pool.end();
    })
    .catch((err) => {
      console.error('Catalogue seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seed };
