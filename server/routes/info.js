const { Router } = require('express');
const { spawnYtDlp } = require('../utils/ytdlp');

const router = Router();

function audioTooltip(ext, abr) {
  if (ext === 'mp3' && abr >= 300) return 'Best quality audio';
  if (ext === 'mp3' && abr >= 180) return 'Good balance of size and quality';
  if (ext === 'mp3') return 'Smaller file, lower quality';
  if (ext === 'm4a') return 'Compatible with Apple devices';
  if (ext === 'ogg' || ext === 'opus') return 'Open format, great for desktop';
  if (ext === 'webm') return 'Web-optimised audio format';
  return 'Audio download';
}

function videoTooltip(height) {
  if (height >= 2160) return '4K Ultra HD · Best available';
  if (height >= 1080) return 'Full HD · Best for large screens';
  if (height >= 720) return 'HD · Good for most screens';
  if (height >= 480) return 'Standard quality · Smaller file';
  if (height >= 360) return 'Low quality · Fastest download';
  return 'Video download';
}

function estimateSize(fmt, duration) {
  if (fmt.filesize) return fmt.filesize;
  if (fmt.filesize_approx) return fmt.filesize_approx;
  const tbr = fmt.tbr || fmt.abr || fmt.vbr;
  if (tbr && duration) return Math.round((tbr * 1000 * duration) / 8);
  return null;
}

function formatBytes(bytes) {
  if (!bytes) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

router.get('/', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'url query param required' });

  try {
    const { stdout } = await spawnYtDlp(['--dump-json', '--no-playlist', url]);
    const data = JSON.parse(stdout.trim());
    const duration = data.duration || 0;
    const formats = data.formats || [];

    const audioFormats = formats
      .filter((f) => f.vcodec === 'none' && f.acodec !== 'none' && f.abr)
      .map((f) => ({
        formatId: f.format_id,
        ext: f.ext,
        abr: f.abr,
        sizeEstimate: estimateSize(f, duration),
        sizeLabel: formatBytes(estimateSize(f, duration)),
        tooltip: audioTooltip(f.ext, f.abr),
      }))
      .sort((a, b) => b.abr - a.abr);

    const seenAudio = new Set();
    const uniqueAudio = audioFormats.filter((f) => {
      const key = `${f.ext}-${Math.round(f.abr / 32) * 32}`;
      if (seenAudio.has(key)) return false;
      seenAudio.add(key);
      return true;
    });

    const videoFormats = formats
      .filter((f) => f.vcodec !== 'none' && f.height)
      .map((f) => ({
        formatId: f.format_id,
        ext: f.ext,
        height: f.height,
        fps: f.fps,
        sizeEstimate: estimateSize(f, duration),
        sizeLabel: formatBytes(estimateSize(f, duration)),
        tooltip: videoTooltip(f.height),
      }))
      .sort((a, b) => b.height - a.height);

    const seenVideo = new Set();
    const uniqueVideo = videoFormats.filter((f) => {
      const key = `${f.ext}-${f.height}`;
      if (seenVideo.has(key)) return false;
      seenVideo.add(key);
      return true;
    });

    res.json({
      title: data.title,
      thumbnail: data.thumbnail,
      channel: data.uploader || data.channel || '',
      duration,
      durationLabel: new Date(duration * 1000).toISOString().substr(11, 8).replace(/^00:/, ''),
      audio: uniqueAudio,
      video: uniqueVideo,
    });
  } catch (err) {
    const status = err.code === 'NOT_INSTALLED' ? 503 : 422;
    res.status(status).json({ code: err.code || 'YTDLP_ERROR', error: err.message });
  }
});

module.exports = router;
