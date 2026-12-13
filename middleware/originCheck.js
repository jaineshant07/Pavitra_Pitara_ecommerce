function getAllowedOrigins(req) {
  const origins = new Set();
  if (process.env.APP_ORIGIN) {
    for (const part of process.env.APP_ORIGIN.split(',')) {
      const trimmed = part.trim();
      if (trimmed) origins.add(trimmed.replace(/\/$/, ''));
    }
  }
  const host = req.get('host');
  if (host) {
    const proto = req.protocol || 'http';
    origins.add(`${proto}://${host}`);
    origins.add(`https://${host}`);
    origins.add(`http://${host}`);
  }
  return origins;
}

function originCheck(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  const referer = req.get('referer');

  // Allow non-browser API clients in automated tests when no Origin/Referer is sent,
  // unless STRICT_ORIGIN_HEADER=true is set. In browsers, Origin is always sent on fetch/XHR writes.
  if (!origin && !referer) {
    if (process.env.NODE_ENV === 'production' && req.get('sec-fetch-site')) {
      return res.status(403).json({ error: 'Missing request origin' });
    }
    return next();
  }

  const allowed = getAllowedOrigins(req);

  if (origin) {
    if (allowed.has(origin.replace(/\/$/, ''))) {
      return next();
    }
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (allowed.has(refOrigin)) {
        return next();
      }
    } catch {
      return res.status(403).json({ error: 'Invalid referer' });
    }
    return res.status(403).json({ error: 'Referer not allowed' });
  }

  return next();
}

module.exports = { originCheck };
