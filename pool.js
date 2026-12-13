require('dotenv').config();
const { Pool } = require('pg');

const useSsl = process.env.PGSSL === 'true' || process.env.NODE_ENV === 'production';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000
});

// Without this handler, a dropped idle connection (e.g. the database suspending) crashes the process.
pool.on('error', (err) => {
  console.error('Idle database connection error:', err.message);
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params)
};
