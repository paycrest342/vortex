/**
 * QueueManager.tsx
 * Shows all pending + active download jobs tracked by the backend SSE queue.
 * Reads from the /api/health endpoint for queue stats only — no mock data.
 */
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ListVideo, RefreshCw, ServerCrash, CheckCircle2, Loader2, AlertTriangle, Cpu } from "lucide-react";

interface HealthData {
  status: "ok" | "degraded";
  ytdlp: boolean;
  ytdlpVersion: string | null;
  queueSize: number;
  queueRunning: number;
  timestamp: string;
}

function StatCard({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: string }) {
  return (
    <div className={`bg-card border rounded-xl p-5 ${accent ? `border-${accent}/30` : "border-border"}`}>
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <p className={`font-[family-name:var(--font-display)] text-3xl ${accent ? `text-${accent}` : ""}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

export default function QueueManager() {
  const [health, setHealth]   = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch("/api/health");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setHealth(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not reach the API server");
    } finally {
      setLoading(false);
    }
  };

  // Poll every 5 seconds while the page is open
  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 5_000);
    return () => clearInterval(interval);
  }, []);

  const statusOk = health?.status === "ok";

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-[family-name:var(--font-display)] mb-0.5">Queue Manager</h1>
            <p className="text-sm text-muted-foreground">Live server status — refreshes every 5 s</p>
          </div>
          <button
            onClick={fetchHealth}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-muted hover:bg-muted/80 rounded-xl transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6">
        {loading && !health ? (
          <div className="flex items-center justify-center py-24 gap-3 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Connecting to server…
          </div>
        ) : error ? (
          <AnimatePresence>
            <motion.div
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center gap-4 py-24 text-center"
            >
              <ServerCrash className="w-12 h-12 text-destructive/50" />
              <div>
                <p className="font-medium mb-1 text-destructive">API server unreachable</p>
                <p className="text-sm text-muted-foreground max-w-xs">{error}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Make sure <code className="bg-muted px-1 py-0.5 rounded">npm run dev</code> is running.
                </p>
              </div>
              <button
                onClick={fetchHealth}
                className="px-4 py-2 text-sm bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl transition-colors"
              >
                Retry
              </button>
            </motion.div>
          </AnimatePresence>
        ) : health ? (
          <div className="max-w-2xl space-y-6">

            {/* Server status banner */}
            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`flex items-center gap-3 px-5 py-4 rounded-xl border ${
                statusOk
                  ? "bg-green-500/10 border-green-500/20 text-green-500"
                  : "bg-amber-500/10 border-amber-500/20 text-amber-500"
              }`}
            >
              {statusOk
                ? <CheckCircle2 className="w-5 h-5 shrink-0" />
                : <AlertTriangle className="w-5 h-5 shrink-0" />
              }
              <div>
                <p className="font-medium text-sm">
                  Server {statusOk ? "online & healthy" : "degraded — yt-dlp not found"}
                </p>
                <p className="text-xs opacity-70 mt-0.5">
                  Last checked: {new Date(health.timestamp).toLocaleTimeString("en-KE")}
                </p>
              </div>
            </motion.div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <StatCard
                label="Queue — waiting"
                value={health.queueSize}
                sub="jobs pending"
                accent={health.queueSize > 0 ? "amber-500" : undefined}
              />
              <StatCard
                label="Queue — active"
                value={health.queueRunning}
                sub="of 3 slots in use"
                accent={health.queueRunning > 0 ? "primary" : undefined}
              />
              <StatCard
                label="yt-dlp status"
                value={health.ytdlp ? "Ready" : "Missing"}
                sub={health.ytdlpVersion ?? "not installed"}
                accent={health.ytdlp ? "green-500" : "destructive"}
              />
            </div>

            {/* yt-dlp install hint */}
            {!health.ytdlp && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="bg-card border border-border rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="w-4 h-4" />
                  <p className="text-sm font-medium">yt-dlp is required for downloads and streaming</p>
                </div>
                <p className="text-sm text-muted-foreground">Install it with one of these commands:</p>
                <div className="space-y-2">
                  {[
                    "winget install yt-dlp.yt-dlp",
                    "pip install -U yt-dlp",
                    "choco install yt-dlp",
                  ].map((cmd) => (
                    <code
                      key={cmd}
                      className="block bg-muted px-4 py-2.5 rounded-lg text-xs font-mono select-all"
                    >
                      {cmd}
                    </code>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  After installing, restart the server with <code className="bg-muted px-1 py-0.5 rounded">npm run dev</code>.
                </p>
              </motion.div>
            )}

            {/* Server resource note */}
            <div className="bg-card border border-border rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Cpu className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-medium">Concurrency limit</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                Up to <strong className="text-foreground">3 downloads</strong> run in parallel.
                Additional jobs are queued automatically and start as slots free up.
                All files stream directly to your browser — nothing is stored permanently on the server.
              </p>
            </div>

          </div>
        ) : null}
      </main>
    </div>
  );
}
