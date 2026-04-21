// Load .env from project root before any other require
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');
const { exec } = require('child_process');
const createLogger = require('./utils/logger');

const infoRouter     = require('./routes/info');
const downloadRouter = require('./routes/download');
const streamRouter   = require('./routes/stream');
const playlistRouter = require('./routes/playlist');
const authRouter     = require('./routes/auth');
const eventsRouter   = require('./routes/events');
const youtubeRouter  = require('./routes/youtube');

const { scrapeAndStore } = require('./lib/concerts-scraper');

const app = express();
const PORT = process.env.PORT || 3001;
const logger = createLogger('server');

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3000',
    'http://localhost:4173',
  ],
  credentials: true,
}));
app.use(express.json());

// Request logging
app.use((req, _res, next) => {
  logger.info('→ request', { method: req.method, path: req.path });
  next();
});

// ─── Rate limiters ────────────────────────────────────────────────────────────
const streamLimiter = rateLimit({
  windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false,
  message: { code: 'RATE_LIMITED', error: 'Too many stream requests — please wait before streaming again' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { code: 'RATE_LIMITED', error: 'Too many auth attempts — please try again later' },
});

const searchLimiter = rateLimit({
  windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { code: 'RATE_LIMITED', error: 'Too many search requests — please slow down' },
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',     authLimiter,   authRouter);
app.use('/api/info',     infoRouter);
app.use('/api/download', downloadRouter);
app.use('/api/stream',   streamLimiter, streamRouter);
app.use('/api/playlist', playlistRouter);
app.use('/api/events',   eventsRouter);
app.use('/api/youtube',  searchLimiter, youtubeRouter);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  exec('yt-dlp --version', (err, stdout) => {
    res.json({
      status:       err ? 'degraded' : 'ok',
      ytdlp:        !err,
      ytdlpVersion: err ? null : stdout.trim(),
      queueSize:    require('./lib/queue').size,
      queueRunning: require('./lib/queue').runningCount,
      timestamp:    new Date().toISOString(),
    });
  });
});

// ─── Global error handler ─────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  logger.error('Unhandled error', { path: req.path, error: err.message });
  res.status(500).json({ code: 'SERVER_ERROR', error: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  logger.info(`🌀 Vortex API server running on http://localhost:${PORT}`);

  exec('yt-dlp --version', (err, stdout) => {
    if (err) {
      logger.warn('yt-dlp not found in PATH — download/stream/search features will fail', {
        hint: 'Install: winget install yt-dlp.yt-dlp',
      });
    } else {
      logger.info(`yt-dlp ${stdout.trim()} detected`);
    }
  });

  // ─── Weekly concert scrape cron ─────────────────────────────────────────────
  // Runs every Monday at 03:00 AM local time
  cron.schedule('0 3 * * 1', async () => {
    logger.info('Weekly concert scrape triggered by cron');
    try {
      const result = await scrapeAndStore();
      logger.info(`Cron scrape done — ${result.count} events upserted`);
    } catch (err) {
      logger.error('Cron scrape failed', { error: err.message });
    }
  });

  // Run an initial scrape on first startup if Supabase is configured,
  // but only if the concerts table appears empty
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { supabaseAdmin } = require('./lib/supabase');
    supabaseAdmin.from('concerts').select('id', { count: 'exact', head: true }).then(({ count, error }) => {
      if (!error && count === 0) {
        logger.info('Concerts table empty — running initial scrape');
        scrapeAndStore().catch((e) => logger.error('Initial scrape failed', { error: e.message }));
      } else {
        logger.info(`Concerts table has ${count ?? '?'} cached events`);
      }
    });
  }
});
