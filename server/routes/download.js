const { Router } = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { supabaseAdmin } = require('../lib/supabase');
const downloadQueue = require('../lib/queue');
const { optionalAuth } = require('../middleware/auth');
const createLogger = require('../utils/logger');

const router = Router();
const logger = createLogger('download');
const jobs = new Map();

function scheduleCleanup(jobId) {
  setTimeout(() => {
    const job = jobs.get(jobId);
    if (job?.file && fs.existsSync(job.file)) {
      try { fs.unlinkSync(job.file); } catch (_) {}
    }
    jobs.delete(jobId);
  }, 10 * 60 * 1000); // 10 minutes
}

// ─── Store completed download in Supabase ─────────────────────────────────────
async function persistDownload(job, userId) {
  if (!userId) return; // guest — don't store
  try {
    const stats = job.file && fs.existsSync(job.file)
      ? fs.statSync(job.file)
      : null;

    await supabaseAdmin.from('downloads').insert({
      user_id:      userId,
      url:          job.url,
      title:        job.title,
      thumbnail:    job.thumbnail,
      format:       job.formatId,
      ext:          job.ext,
      file_size:    stats?.size ?? null,
      status:       job.status === 'complete' ? 'completed' : 'failed',
      error:        job.error ?? null,
      completed_at: new Date().toISOString(),
    });
    logger.info('Download persisted to Supabase', { jobId: job.id, userId });
  } catch (err) {
    logger.error('Failed to persist download', { jobId: job.id, error: err.message });
  }
}

// POST /api/download — enqueue and start a yt-dlp job
router.post('/', optionalAuth, (req, res) => {
  const { url, formatId, ext, title, thumbnail } = req.body;
  if (!url || !formatId || !ext) {
    return res.status(400).json({ error: 'url, formatId, and ext are required' });
  }

  const jobId = crypto.randomUUID();
  const outDir = path.join(os.tmpdir(), `vortex-${jobId}`);
  fs.mkdirSync(outDir, { recursive: true });
  // Use real title as filename — yt-dlp sanitises unsafe characters automatically
  const outTemplate = path.join(outDir, '%(title)s.%(ext)s');
  const userId = req.user?.id ?? null;

  const job = {
    id: jobId, url, formatId, ext,
    title:     title     || 'Unknown',
    thumbnail: thumbnail || null,
    status:    'queued',
    percent:   0,
    speed:     null,
    eta:       null,
    file:      null,
    filename:  null,
    error:     null,
    sseSubs:   [],
    userId,
  };
  jobs.set(jobId, job);

  // Respond immediately with jobId — download runs via queue
  res.json({ jobId });

  // Enqueue — respects concurrency=3
  downloadQueue.add(() => new Promise((resolve) => {
    const args = ['--format', formatId, '--output', outTemplate, '--no-playlist', '--newline', url];
    let proc;

    try {
      proc = spawn('yt-dlp', args, { shell: false });
    } catch (err) {
      job.status = 'failed';
      job.error = 'yt-dlp is not installed or not in PATH';
      broadcast(job, 'error', { error: job.error });
      endSubs(job);
      persistDownload(job, userId);
      scheduleCleanup(jobId);
      return resolve();
    }

    job.status = 'downloading';

    const progressRe = /\[download\]\s+([\d.]+)%.*?at\s+([\d.]+\s*\S+\/s).*?ETA\s+(\S+)/;
    const destRe     = /\[download\] Destination:\s+(.+)/;
    const mergeRe    = /Merging formats into "(.+)"/;

    proc.stdout.on('data', (chunk) => {
      chunk.toString().split('\n').forEach((line) => {
        const p = line.match(progressRe);
        if (p) {
          job.percent = parseFloat(p[1]);
          job.speed   = p[2];
          job.eta     = p[3];
          broadcast(job, 'progress', { percent: job.percent, speed: job.speed, eta: job.eta });
        }
        const d = line.match(destRe);
        if (d) job.file = d[1].trim();
        const m = line.match(mergeRe);
        if (m) job.file = m[1].trim();
      });
    });

    proc.on('error', (err) => {
      job.status = 'failed';
      job.error  = err.code === 'ENOENT' ? 'yt-dlp is not installed or not in PATH' : err.message;
      logger.error('yt-dlp spawn error', { jobId, error: job.error });
      broadcast(job, 'error', { error: job.error });
      endSubs(job);
      persistDownload(job, userId);
      scheduleCleanup(jobId);
      resolve();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        job.status   = 'complete';
        job.percent  = 100;
        job.filename = path.basename(job.file || `download.${ext}`);
        logger.info('Download complete', { jobId, file: job.filename });
        broadcast(job, 'complete', { filename: job.filename });
      } else {
        job.status = 'failed';
        job.error  = 'Download failed — yt-dlp exited with a non-zero code';
        logger.warn('Download failed', { jobId, code });
        broadcast(job, 'error', { error: job.error });
      }
      endSubs(job);
      persistDownload(job, userId);
      scheduleCleanup(jobId);
      resolve();
    });
  }));

  logger.info('Download queued', { jobId, url, formatId, queue: downloadQueue.size });
});

function broadcast(job, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  job.sseSubs.forEach((r) => { try { r.write(payload); } catch (_) {} });
}
function endSubs(job) {
  job.sseSubs.forEach((r) => { try { r.end(); } catch (_) {} });
  job.sseSubs = [];
}

// GET /api/download/status/:jobId — SSE progress stream
router.get('/status/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  if (job.status === 'complete') {
    res.write(`event: complete\ndata: ${JSON.stringify({ filename: job.filename })}\n\n`);
    return res.end();
  }
  if (job.status === 'failed') {
    res.write(`event: error\ndata: ${JSON.stringify({ error: job.error })}\n\n`);
    return res.end();
  }

  res.write(`event: progress\ndata: ${JSON.stringify({ percent: job.percent, speed: job.speed, eta: job.eta })}\n\n`);
  job.sseSubs.push(res);
  req.on('close', () => { job.sseSubs = job.sseSubs.filter((r) => r !== res); });
});

// GET /api/download/file/:jobId — one-time file download
router.get('/file/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job || job.status !== 'complete' || !job.file) {
    return res.status(404).json({ error: 'File not ready or not found' });
  }
  if (!fs.existsSync(job.file)) {
    return res.status(410).json({ error: 'File has expired' });
  }
  res.download(job.file, job.filename, (err) => {
    if (!err) { try { fs.unlinkSync(job.file); } catch (_) {} }
  });
});

// GET /api/download/history — user's download history from Supabase
const { requireAuth } = require('../middleware/auth');
router.get('/history', requireAuth, async (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, parseInt(req.query.limit) || 20);
  const offset = (page - 1) * limit;

  try {
    const { data, error, count } = await supabaseAdmin
      .from('downloads')
      .select('*', { count: 'exact' })
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      logger.error('History query failed', { error: error.message, userId: req.user.id });
      return res.status(500).json({ error: 'Failed to retrieve download history' });
    }

    return res.json({
      downloads: data || [],
      pagination: {
        page, limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    });
  } catch (err) {
    logger.error('History endpoint error', { error: err.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
