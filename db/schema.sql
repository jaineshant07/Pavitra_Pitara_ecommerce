CREATE TABLE IF NOT EXISTS products (
  sku VARCHAR(32) PRIMARY KEY,
  slug VARCHAR(64) UNIQUE NOT NULL,
  name_en VARCHAR(160) NOT NULL,
  name_hi VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('active', 'coming_soon')),
  price_inr INTEGER NULL CHECK (price_inr IS NULL OR price_inr >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  short_desc TEXT NOT NULL,
  tradition_note TEXT NOT NULL,
  contents JSONB NOT NULL DEFAULT '[]'::jsonb,
  buy_fresh JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(32) UNIQUE NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(160) NULL,
  address TEXT NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  pin VARCHAR(10) NOT NULL,
  note TEXT NULL,
  subtotal_inr INTEGER NOT NULL CHECK (subtotal_inr >= 0),
  delivery_fee_inr INTEGER NOT NULL CHECK (delivery_fee_inr >= 0),
  total_inr INTEGER NOT NULL CHECK (total_inr >= 0),
  order_status VARCHAR(24) NOT NULL DEFAULT 'received'
    CHECK (order_status IN ('received', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled')),
  payment_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  payment_method VARCHAR(24) NOT NULL DEFAULT 'upi_manual',
  stock_restored BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_lookup ON orders (order_number, mobile);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_sku VARCHAR(32) NOT NULL REFERENCES products(sku),
  product_name_en VARCHAR(160) NOT NULL,
  unit_price_inr INTEGER NOT NULL CHECK (unit_price_inr >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_inr INTEGER NOT NULL CHECK (line_total_inr >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);

CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  product_sku VARCHAR(32) NULL REFERENCES products(sku),
  name VARCHAR(120) NOT NULL,
  contact VARCHAR(160) NOT NULL,
  city VARCHAR(80) NULL,
  message TEXT NULL,
  enquiry_type VARCHAR(32) NOT NULL DEFAULT 'notify_ready'
    CHECK (enquiry_type IN ('notify_ready', 'help', 'bulk')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enquiries_created_at ON enquiries (created_at DESC);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id VARCHAR(128) PRIMARY KEY,
  username VARCHAR(80) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions (expires_at);
