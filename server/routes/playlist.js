const { Router } = require('express');
const { spawnYtDlp } = require('../utils/ytdlp');

const router = Router();

// GET /api/playlist?url=<encoded_url>&page=0
router.get('/', async (req, res) => {
  const { url, page = '0' } = req.query;
  if (!url) return res.status(400).json({ error: 'url query param required' });

  const pageNum = parseInt(page, 10) || 0;
  const pageSize = 50;

  try {
    const { stdout } = await spawnYtDlp([
      '--dump-json',
      '--flat-playlist',
      '--no-warnings',
      url,
    ]);

    // yt-dlp --dump-json --flat-playlist outputs one JSON object per line
    const lines = stdout.trim().split('\n').filter(Boolean);
    const entries = lines.map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean);

    const totalCount = entries.length;
    const sliced = entries.slice(pageNum * pageSize, (pageNum + 1) * pageSize);

    // Compute total duration from entries that have it
    let totalDuration = 0;
    entries.forEach((e) => { if (e.duration) totalDuration += e.duration; });

    const formatDuration = (secs) => {
      if (!secs) return '';
      const h = Math.floor(secs / 3600);
      const m = Math.floor((secs % 3600) / 60);
      const s = Math.floor(secs % 60);
      if (h > 0) return `${h}h ${m}m`;
      return `${m}m ${s}s`;
    };

    // Attempt to pick the playlist title and thumbnail from entries
    // yt-dlp flat-playlist entries don't always have playlist_title at the top-level;
    // we parse what's available.
    const first = entries[0] || {};
    const playlistTitle = first.playlist_title || first.playlist || 'Playlist';
    const playlistThumbnail = first.thumbnail || null;

    const tracks = sliced.map((e, i) => ({
      index: pageNum * pageSize + i + 1,
      id: e.id,
      title: e.title || 'Unknown',
      thumbnail: e.thumbnail || null,
      duration: e.duration || null,
      durationLabel: formatDuration(e.duration),
      url: e.url || `https://www.youtube.com/watch?v=${e.id}`,
      channel: e.uploader || e.channel || '',
    }));

    res.json({
      title: playlistTitle,
      thumbnail: playlistThumbnail,
      totalCount,
      totalDuration: formatDuration(totalDuration),
      page: pageNum,
      pageSize,
      hasMore: (pageNum + 1) * pageSize < totalCount,
      tracks,
    });
  } catch (err) {
    const status = err.code === 'NOT_INSTALLED' ? 503 : 422;
    res.status(status).json({ code: err.code || 'YTDLP_ERROR', error: err.message });
  }
});

module.exports = router;
