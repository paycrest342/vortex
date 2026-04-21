/**
 * youtube.js — /api/youtube
 * YouTube search powered by yt-dlp (no API key required).
 * Returns video IDs + metadata for the frontend to embed via IFrame API.
 */

const { Router } = require('express');
const { spawnYtDlp } = require('../utils/ytdlp');
const createLogger = require('../utils/logger');

const router = Router();
const logger = createLogger('youtube');

// Simple in-memory cache — TTL 15 minutes
const cache = new Map();
const CACHE_TTL = 15 * 60 * 1000;

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL) { cache.delete(key); return null; }
  return entry.data;
}
function cacheSet(key, data) {
  cache.set(key, { ts: Date.now(), data });
  // Prune cache if > 200 entries
  if (cache.size > 200) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].ts - b[1].ts)[0];
    cache.delete(oldest[0]);
  }
}

function parseDuration(secs) {
  if (!secs) return '';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * GET /api/youtube/search?q=<query>&n=10
 * Uses `ytsearch:N:query` — yt-dlp's built-in YouTube search.
 */
router.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  const n = Math.min(20, Math.max(1, parseInt(req.query.n) || 10));

  if (!q) return res.status(400).json({ error: 'q query param required' });

  const cacheKey = `search:${q}:${n}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);

  try {
    logger.info('YouTube search', { q, n });
    const { stdout } = await spawnYtDlp([
      '--dump-json',
      '--flat-playlist',
      '--no-warnings',
      `ytsearch${n}:${q}`,
    ]);

    const results = stdout
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => { try { return JSON.parse(line); } catch { return null; } })
      .filter(Boolean)
      .map((v) => ({
        videoId:   v.id,
        title:     v.title || v.fulltitle || 'Unknown',
        channel:   v.uploader || v.channel || '',
        duration:  v.duration || null,
        durationLabel: parseDuration(v.duration),
        thumbnail: v.thumbnail
          || (v.thumbnails?.length ? v.thumbnails[v.thumbnails.length - 1].url : null)
          || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        views:     v.view_count || null,
        url:       `https://www.youtube.com/watch?v=${v.id}`,
      }));

    const payload = { results };
    cacheSet(cacheKey, payload);
    return res.json(payload);
  } catch (err) {
    logger.error('YouTube search failed', { q, error: err.message });
    const status = err.code === 'NOT_INSTALLED' ? 503 : 500;
    return res.status(status).json({ code: err.code || 'YT_SEARCH_ERROR', error: err.message });
  }
});

/**
 * GET /api/youtube/trending?genre=<genre>&n=12
 * Fetches trending / genre feed via yt-dlp flat playlist.
 */
const GENRE_URLS = {
  'hip-hop':   'https://www.youtube.com/playlist?list=PLDcnymzs18LWrtnUbLFqtTYMk9bnrkfcJ', // Hip-Hop mix
  'afrobeats': 'https://www.youtube.com/playlist?list=PLhR-uBRzsLSHD0_9iBQfVlV6R0ixHv_IH',
  'podcasts':  'https://www.youtube.com/playlist?list=PLMtBSiOdVA0vhM3xFEiKzYP7AX06g0Euw',
  'trending':  'https://www.youtube.com/feed/trending?bp=4gINGgt5dG1hX2NoYXJ0cw%3D%3D', // Music trending
  'rnb':       'https://www.youtube.com/playlist?list=PLhR-uBRzsLSHrnzqWbgMz-1zy1nVLJcOi',
  'reggae':    'https://www.youtube.com/playlist?list=PLM0fCZ3vVk9HxSWJQWV7f8ftnCjzDhCNx',
  'gospel':    'https://www.youtube.com/playlist?list=PLEEByDhfzC19rU6gWdAOSX9KrBGbDQFkj',
  'bongo':     'ytsearch12:bongo flava 2024 mix',
  'gengetone': 'ytsearch12:gengetone 2024 Kenya hits',
};

router.get('/trending', async (req, res) => {
  const genre = (req.query.genre || 'trending').toLowerCase().replace(/\s+/g, '-');
  const n = Math.min(20, Math.max(1, parseInt(req.query.n) || 12));

  const cacheKey = `trending:${genre}:${n}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const source = GENRE_URLS[genre] || `ytsearch${n}:${genre} music 2024`;

  try {
    logger.info('YouTube trending/genre fetch', { genre });
    const args = source.startsWith('ytsearch')
      ? ['--dump-json', '--flat-playlist', '--no-warnings', source]
      : ['--dump-json', '--flat-playlist', '--no-warnings', '--playlist-items', `1-${n}`, source];

    const { stdout } = await spawnYtDlp(args);

    const results = stdout
      .trim()
      .split('\n')
      .filter(Boolean)
      .slice(0, n)
      .map((line) => { try { return JSON.parse(line); } catch { return null; } })
      .filter(Boolean)
      .map((v) => ({
        videoId:   v.id,
        title:     v.title || 'Unknown',
        channel:   v.uploader || v.channel || '',
        duration:  v.duration || null,
        durationLabel: parseDuration(v.duration),
        thumbnail: v.thumbnail
          || (v.thumbnails?.length ? v.thumbnails[v.thumbnails.length - 1].url : null)
          || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        views:     v.view_count || null,
        url:       `https://www.youtube.com/watch?v=${v.id}`,
      }));

    const payload = { genre, results };
    cacheSet(cacheKey, payload);
    return res.json(payload);
  } catch (err) {
    logger.error('YouTube trending fetch failed', { genre, error: err.message });
    const status = err.code === 'NOT_INSTALLED' ? 503 : 500;
    return res.status(status).json({ code: err.code || 'YT_FETCH_ERROR', error: err.message });
  }
});

module.exports = router;
