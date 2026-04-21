const { spawn } = require('child_process');

/**
 * Spawn yt-dlp with the given args.
 * Returns a promise resolving with { stdout, stderr } or rejects with a
 * structured error: { code: 'NOT_INSTALLED' | 'YTDLP_ERROR' | ..., message }
 */
function spawnYtDlp(args) {
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let proc;

    try {
      proc = spawn('yt-dlp', args, { shell: false });
    } catch (err) {
      return reject({ code: 'NOT_INSTALLED', message: 'yt-dlp is not installed or not in PATH' });
    }

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });

    proc.on('error', (err) => {
      if (err.code === 'ENOENT') {
        reject({ code: 'NOT_INSTALLED', message: 'yt-dlp is not installed or not in PATH' });
      } else {
        reject({ code: 'YTDLP_ERROR', message: err.message });
      }
    });

    proc.on('close', (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      const msg = stderr.toLowerCase();
      if (msg.includes('private video') || msg.includes('video unavailable')) {
        reject({ code: 'PRIVATE', message: 'This video is private or unavailable' });
      } else if (msg.includes('age') && msg.includes('restricted')) {
        reject({ code: 'AGE_RESTRICTED', message: 'Age-restricted content — cannot be processed' });
      } else if (msg.includes('geo') || msg.includes('not available in your country')) {
        reject({ code: 'GEO_BLOCKED', message: "This video isn't available in your region" });
      } else if (msg.includes('no formats')) {
        reject({ code: 'NO_FORMATS', message: 'No downloadable formats detected for this link' });
      } else {
        reject({ code: 'YTDLP_ERROR', message: stderr.trim() || 'yt-dlp exited with an error' });
      }
    });
  });
}

module.exports = { spawnYtDlp };
