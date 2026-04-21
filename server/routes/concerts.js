/**
 * concerts.js — /api/concerts
 * Returns cached concert data from Supabase.
 * Scraping happens only via the weekly cron (server/index.js) — never here.
 */

const { Router } = require('express');
const { supabaseAdmin } = require('../lib/supabase');
const { scrapeAndStore } = require('../lib/concerts-scraper');
const createLogger = require('../utils/logger');

const router = Router();
const logger = createLogger('concerts');

// GET /api/concerts — return cached concerts from Supabase
router.get('/', async (req, res) => {
  const limit  = Math.min(100, parseInt(req.query.limit)  || 50);
  const offset = Math.max(0,   parseInt(req.query.offset) || 0);
  const source = req.query.source || null; // optional filter: ticketsasa | kenyabuzz | mookh

  try {
    let query = supabaseAdmin
      .from('concerts')
      .select('*', { count: 'exact' })
      .order('date', { ascending: true, nullsFirst: false })
      .range(offset, offset + limit - 1);

    if (source) query = query.eq('source', source);

    const { data, error, count } = await query;

    if (error) {
      logger.error('Concerts fetch failed', { error: error.message });
      return res.status(500).json({ error: 'Failed to fetch concerts' });
    }

    return res.json({
      concerts: data || [],
      total: count || 0,
      offset,
      limit,
    });
  } catch (err) {
    logger.error('Concerts endpoint error', { error: err.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/concerts/refresh — admin-triggered manual scrape (for testing)
// Protected: requires a simple server secret header
router.post('/refresh', async (req, res) => {
  const secret = process.env.SCRAPE_SECRET || 'vortex-scrape';
  if (req.headers['x-scrape-secret'] !== secret) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    const result = await scrapeAndStore();
    return res.json({ message: `Scrape complete — ${result.count} events upserted` });
  } catch (err) {
    logger.error('Manual scrape failed', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
