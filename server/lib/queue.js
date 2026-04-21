/**
 * Simple concurrent download queue.
 * Limits parallel yt-dlp jobs to `concurrency` to prevent system overload.
 * No external dependencies — pure Node.js.
 */
class DownloadQueue {
  constructor({ concurrency = 3 } = {}) {
    this.concurrency = concurrency;
    this._running = 0;
    this._pending = [];
  }

  /**
   * Enqueue a function that returns a Promise.
   * Resolves/rejects with the result of `fn()`.
   */
  add(fn) {
    return new Promise((resolve, reject) => {
      this._pending.push({ fn, resolve, reject });
      this._tick();
    });
  }

  _tick() {
    while (this._running < this.concurrency && this._pending.length > 0) {
      const task = this._pending.shift();
      this._running++;
      Promise.resolve()
        .then(() => task.fn())
        .then(task.resolve, task.reject)
        .finally(() => {
          this._running--;
          this._tick();
        });
    }
  }

  /** Number of jobs waiting to start */
  get size() { return this._pending.length; }

  /** Number of jobs currently executing */
  get runningCount() { return this._running; }
}

module.exports = new DownloadQueue({ concurrency: 3 });
