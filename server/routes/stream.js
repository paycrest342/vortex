const { Router } = require('express');
const { spawnYtDlp } = require('../utils/ytdlp');
const https = require('https');
const http = require('http');
const { URL } = require('url');

const router = Router();

/**
 * Pipe a remote URL to the client, supporting Range headers for seeking.
 */
function proxyUrl(remoteUrl, req, res) {
  const parsed = new URL(remoteUrl);
  const lib = parsed.protocol === 'https:' ? https : http;

  const headers = { 'User-Agent': 'Mozilla/5.0' };
  if (req.headers.range) headers['Range'] = req.headers.range;

  const proxyReq = lib.request(remoteUrl, { headers }, (proxyRes) => {
    res.status(req.headers.range ? proxyRes.statusCode : 200);
    // Forward relevant headers
    ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach((h) => {
      if (proxyRes.headers[h]) res.setHeader(h, proxyRes.headers[h]);
    });
    res.setHeader('Cache-Control', 'no-store');
    proxyRes.pipe(res);
  });

  proxyReq.on('error', () => res.status(502).json({ error: 'Upstream stream error' }));
  proxyReq.end();
}

/**
 * Fallback: use Piped public API
 * GET https://pipedapi.kavin.rocks/streams/<videoId>
 */
async function tryPipedFallback(videoId) {
  return new Promise((resolve, reject) => {
    const url = `https://pipedapi.kavin.rocks/streams/${videoId}`;
    https.get(url, { headers: { 'Accept': 'application/json' } }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const streams = (json.audioStreams || []).sort((a, b) => b.bitrate - a.bitrate);
          if (streams.length === 0) return reject(new Error('No audio streams from Piped'));
          resolve(streams[0].url);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

function extractVideoId(url) {
  try {
    const u = new URL(url);
    return u.searchParams.get('v') || u.pathname.split('/').pop();
  } catch {
    return null;
  }
}

// GET /api/stream?url=<encoded_youtube_url>&type=audio
router.get('/', async (req, res) => {
  const { url, type = 'audio' } = req.query;
  if (!url) return res.status(400).json({ error: 'url query param required' });

  const format = type === 'video' ? 'bestvideo+bestaudio/best' : 'bestaudio';

  try {
    // Primary: yt-dlp --get-url
    const { stdout } = await spawnYtDlp(['--get-url', '-f', format, '--no-playlist', url]);
    const cdnUrl = stdout.trim().split('\n')[0];
    if (!cdnUrl || !cdnUrl.startsWith('http')) throw new Error('No CDN URL returned');
    return proxyUrl(cdnUrl, req, res);
  } catch (primaryErr) {
    // Fallback: Piped API
    try {
      const videoId = extractVideoId(url);
      if (!videoId) throw new Error('Could not extract video ID');
      const pipedUrl = await tryPipedFallback(videoId);
      return proxyUrl(pipedUrl, req, res);
    } catch (fallbackErr) {
      return res.status(503).json({
        code: primaryErr.code || 'STREAM_UNAVAILABLE',
        error: 'Stream unavailable — try downloading instead',
      });
    }
  }
});

module.exports = router;
