require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { pool } = require('./db/pool');
const { originCheck } = require('./middleware/originCheck');
const { createPublicRouter } = require('./routes/public');
const { createAdminRouter } = require('./routes/admin');

function createApp(db = pool) {
  const app = express();

  if (process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"]
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());
  app.use(originCheck);

  // API routes
  app.use('/api', createPublicRouter(db));
  app.use('/api/admin', createAdminRouter(db));

  // Static pages
  const publicDir = path.join(__dirname, 'public');
  app.use(express.static(publicDir, { extensions: ['html'] }));

  app.get('/kits/:slug', (_req, res) => {
    res.sendFile(path.join(publicDir, 'kit.html'));
  });

  // 404 for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  // Error handler (never log request body or personal data)
  app.use((err, _req, res, _next) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return app;
}

if (require.main === module) {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const app = createApp(pool);
  app.listen(port, () => {
    console.log(`Pavitra Pitara server running on http://localhost:${port}`);
  });
}

module.exports = { createApp };
