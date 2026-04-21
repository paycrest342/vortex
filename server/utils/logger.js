/**
 * Structured JSON logger — no external dependencies.
 * Outputs one JSON object per line (compatible with log aggregators like Datadog, CloudWatch).
 *
 * Usage:
 *   const logger = require('./logger')('my-module');
 *   logger.info('Server started', { port: 3001 });
 */
function createLogger(module) {
  const write = (level, msg, data = {}) => {
    const entry = {
      time: new Date().toISOString(),
      level,
      module,
      msg,
      ...data,
    };
    const line = JSON.stringify(entry);
    if (level === 'error' || level === 'warn') {
      process.stderr.write(line + '\n');
    } else {
      process.stdout.write(line + '\n');
    }
  };

  return {
    info:  (msg, data) => write('info',  msg, data),
    warn:  (msg, data) => write('warn',  msg, data),
    error: (msg, data) => write('error', msg, data),
    debug: (msg, data) => write('debug', msg, data),
  };
}

module.exports = createLogger;
