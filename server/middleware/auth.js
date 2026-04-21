const { supabaseAnon } = require('../lib/supabase');

/**
 * requireAuth — Express middleware that enforces a valid Supabase JWT.
 * Attaches `req.user` on success; returns 401 on failure.
 *
 * Usage: router.get('/protected', requireAuth, handler)
 */
async function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authorization header missing or malformed' });
  }

  const token = authHeader.slice(7);
  try {
    const { data, error } = await supabaseAnon.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user = data.user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token verification failed' });
  }
}

/**
 * optionalAuth — same as requireAuth but does NOT block unauthenticated requests.
 * Attaches `req.user` if a valid token is present; otherwise sets `req.user = null`.
 */
async function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  req.user = null;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice(7);
  try {
    const { data } = await supabaseAnon.auth.getUser(token);
    if (data?.user) req.user = data.user;
  } catch (_) {}

  next();
}

module.exports = { requireAuth, optionalAuth };
