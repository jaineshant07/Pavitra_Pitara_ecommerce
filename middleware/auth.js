const SESSION_COOKIE_NAME = 'pp_admin_session';

function createRequireAdmin(db) {
  return async function requireAdmin(req, res, next) {
    try {
      const sessionId = req.cookies && req.cookies[SESSION_COOKIE_NAME];
      if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 32) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const result = await db.query(
        `SELECT id, username, expires_at
         FROM admin_sessions
         WHERE id = $1 AND revoked = FALSE AND expires_at > NOW()`,
        [sessionId]
      );

      if (result.rowCount === 0) {
        return res.status(401).json({ error: 'Session expired or invalid' });
      }

      req.admin = {
        sessionId: result.rows[0].id,
        username: result.rows[0].username
      };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  SESSION_COOKIE_NAME,
  createRequireAdmin
};
