require('dotenv').config();
const { Pool } = require('pg');

const useSsl = process.env.PGSSL === 'true' || process.env.NODE_ENV === 'production';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params)
};
