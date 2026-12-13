const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

async function migrate(db = pool) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await db.query(sql);
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log('Database migration completed.');
      return pool.end();
    })
    .catch((err) => {
      console.error('Database migration failed:', err.message);
      process.exit(1);
    });
}

module.exports = { migrate };
