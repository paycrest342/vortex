const { Router } = require('express');
const { supabaseAnon } = require('../lib/supabase');
const { requireAuth } = require('../middleware/auth');
const createLogger = require('../utils/logger');

const router = Router();
const logger = createLogger('auth');

// ─── Input validation helpers ─────────────────────────────────────────────────
function validateEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
function validatePassword(password) {
  return typeof password === 'string' && password.length >= 6;
}

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  const { email, password } = req.body || {};

  if (!validateEmail(email)) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }
  if (!validatePassword(password)) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    const { data, error } = await supabaseAnon.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      logger.warn('Signup failed', { email, supabaseError: error.message });
      return res.status(400).json({ error: error.message });
    }

    logger.info('User signed up', { userId: data.user?.id });
    return res.status(201).json({
      user: {
        id: data.user?.id,
        email: data.user?.email,
        created_at: data.user?.created_at,
      },
      session: data.session,
      message: data.session
        ? 'Account created successfully'
        : 'Account created — check your email to confirm your address',
    });
  } catch (err) {
    logger.error('Signup error', { error: err.message });
    return res.status(500).json({ error: 'Internal server error during signup' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (!validateEmail(email)) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }
  if (!validatePassword(password)) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    const { data, error } = await supabaseAnon.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      logger.warn('Login failed', { email, supabaseError: error.message });
      // Don't reveal whether the email exists
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    logger.info('User logged in', { userId: data.user?.id });
    return res.json({
      user: {
        id: data.user?.id,
        email: data.user?.email,
      },
      session: data.session,
    });
  } catch (err) {
    logger.error('Login error', { error: err.message });
    return res.status(500).json({ error: 'Internal server error during login' });
  }
});

// POST /api/auth/logout
router.post('/logout', requireAuth, async (req, res) => {
  try {
    const token = req.headers['authorization'].slice(7);
    await supabaseAnon.auth.admin?.signOut(token).catch(() => {});
    logger.info('User logged out', { userId: req.user?.id });
    return res.json({ message: 'Logged out successfully' });
  } catch (err) {
    logger.error('Logout error', { error: err.message });
    return res.status(500).json({ error: 'Logout failed' });
  }
});

// GET /api/auth/me — returns the authenticated user's profile
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    id: req.user.id,
    email: req.user.email,
    created_at: req.user.created_at,
    metadata: req.user.user_metadata || {},
  });
});

module.exports = router;
