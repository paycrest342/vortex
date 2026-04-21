import { useState, useEffect, useCallback } from "react";
import {
  X, Music, Video, Download, CheckCircle, XCircle, RefreshCw, Play,
  AlertTriangle, Loader2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { usePlayer } from "../context/PlayerContext";
import { useHistory } from "../hooks/useHistory";

// ─── Types ────────────────────────────────────────────────────────────────────
interface AudioFormat {
  formatId: string;
  ext: string;
  abr: number;
  sizeLabel: string | null;
  tooltip: string;
}

interface VideoFormat {
  formatId: string;
  ext: string;
  height: number;
  fps: number | null;
  sizeEstimate: number | null;
  sizeLabel: string | null;
  tooltip: string;
}

interface MediaInfo {
  title: string;
  thumbnail: string;
  channel: string;
  duration: number;
  durationLabel: string;
  audio: AudioFormat[];
  video: VideoFormat[];
}

interface DownloadRowState {
  status: "idle" | "downloading" | "done" | "failed";
  percent: number;
  speed: string | null;
  eta: string | null;
  error: string | null;
}

interface Props {
  url: string;
  isOpen: boolean;
  onClose: () => void;
}

// ─── Error code → human message ───────────────────────────────────────────────
const ERROR_MESSAGES: Record<string, string> = {
  PRIVATE: "This video is private or unavailable",
  AGE_RESTRICTED: "Age-restricted content — cannot be processed",
  GEO_BLOCKED: "This video isn't available in your region",
  NOT_INSTALLED: "Downloader service unavailable — try again shortly",
  NO_FORMATS: "No downloadable formats detected for this link",
  YTDLP_ERROR: "Could not fetch media info — check the link and try again",
};

// ─── Skeleton shimmer ─────────────────────────────────────────────────────────
function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded ${className}`}
      style={{
        background:
          "linear-gradient(90deg, var(--color-muted) 25%, color-mix(in srgb, var(--color-muted) 60%, transparent) 50%, var(--color-muted) 75%)",
        backgroundSize: "200% 100%",
        animation: "vortex-shimmer 1.4s ease-in-out infinite",
      }}
    />
  );
}

// ─── Controlled format row (state injected from parent) ───────────────────────
function FormatRowControlled({
  label,
  sizeLabel,
  tooltip,
  rowState,
  onDownload,
  onPlay,
}: {
  label: string;
  sizeLabel: string | null;
  tooltip: string;
  rowState: DownloadRowState;
  onDownload: () => void;
  onPlay?: () => void;
}) {
  return (
    <div
      className="flex items-center gap-3 py-3 px-1 border-b border-border last:border-0"
      title={tooltip}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-mono text-sm bg-muted px-2 py-0.5 rounded text-foreground">
            {label}
          </span>
          {sizeLabel && (
            <span className="text-xs text-muted-foreground">{sizeLabel}</span>
          )}
        </div>

        {rowState.status === "downloading" && (
          <div className="space-y-1">
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-primary to-primary/70 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${rowState.percent}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {rowState.percent.toFixed(0)}%
              {rowState.speed && ` · ${rowState.speed}`}
              {rowState.eta && rowState.eta !== "Unknown" && ` · ~${rowState.eta}`}
            </p>
          </div>
        )}

        {rowState.status === "failed" && (
          <p className="text-xs text-destructive mt-1 flex items-center gap-1">
            <XCircle className="w-3 h-3" /> {rowState.error}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onPlay && rowState.status === "idle" && (
          <button
            onClick={onPlay}
            title="Play in app"
            className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary/50"
          >
            <Play className="w-4 h-4" />
          </button>
        )}

        {rowState.status === "idle" && (
          <button
            onClick={onDownload}
            title={tooltip}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm transition-all hover:scale-[1.02] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-primary/50"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
        )}

        {rowState.status === "downloading" && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-muted text-muted-foreground rounded-lg text-sm">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {rowState.percent.toFixed(0)}%
          </div>
        )}

        {rowState.status === "done" && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500/10 text-green-500 rounded-lg text-sm">
            <CheckCircle className="w-3.5 h-3.5" />
            Done
          </div>
        )}

        {rowState.status === "failed" && (
          <button
            onClick={onDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-destructive/10 text-destructive hover:bg-destructive/20 rounded-lg text-sm transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Main DownloadModal ───────────────────────────────────────────────────────
export default function DownloadModal({ url, isOpen, onClose }: Props) {
  const [tab, setTab] = useState<"audio" | "video">("audio");
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [rowStates, setRowStates] = useState<Record<string, DownloadRowState>>({});
  const { playTrack } = usePlayer();
  const { record } = useHistory();

  // Fetch media info when URL + isOpen change
  useEffect(() => {
    if (!isOpen || !url) return;
    setInfo(null);
    setError(null);
    setRowStates({});
    setLoading(true);

    fetch(`/api/info?url=${encodeURIComponent(url)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw data;
        setInfo(data);
      })
      .catch((err) => {
        const code = err.code || "YTDLP_ERROR";
        setError({ code, message: ERROR_MESSAGES[code] || err.error || "Failed to fetch media info" });
      })
      .finally(() => setLoading(false));
  }, [url, isOpen]);

  // Escape key → close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  const updateRow = useCallback((formatId: string, update: Partial<DownloadRowState>) => {
    setRowStates((prev) => ({
      ...prev,
      [formatId]: { ...(prev[formatId] ?? { status: "idle", percent: 0, speed: null, eta: null, error: null }), ...update },
    }));
  }, []);

  const startDownload = useCallback(async (formatId: string, ext: string, title: string) => {
    updateRow(formatId, { status: "downloading", percent: 0, speed: null, eta: null, error: null });

    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, formatId, ext }),
      });
      const { jobId, error: err } = await res.json();
      if (!res.ok || !jobId) {
        updateRow(formatId, { status: "failed", error: err || "Failed to start download" });
        return;
      }

      // Subscribe to SSE progress stream
      const sse = new EventSource(`/api/download/status/${jobId}`);

      sse.addEventListener("progress", (e) => {
        const d = JSON.parse(e.data);
        updateRow(formatId, { percent: d.percent ?? 0, speed: d.speed, eta: d.eta });
      });

      sse.addEventListener("complete", (e) => {
        const d = JSON.parse(e.data);
        sse.close();
        updateRow(formatId, { status: "done", percent: 100 });
        // Record to history (fire-and-forget)
        if (info) {
          record({
            video_id:      url,
            title:         info.title,
            thumbnail:     info.thumbnail,
            channel:       info.channel,
            duration_label: info.durationLabel,
            action:        "download",
          });
        }
        // Trigger browser file download
        const a = document.createElement("a");
        a.href = `/api/download/file/${jobId}`;
        a.download = d.filename || `${title}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      });

      sse.addEventListener("error", (e) => {
        sse.close();
        const d = (e as MessageEvent).data ? JSON.parse((e as MessageEvent).data) : {};
        updateRow(formatId, { status: "failed", error: d.error || "Download failed" });
      });

      sse.onerror = () => {
        sse.close();
        updateRow(formatId, { status: "failed", error: "Connection lost — check your network" });
      };
    } catch {
      updateRow(formatId, { status: "failed", error: "Network error — check your connection" });
    }
  }, [url, updateRow]);

  const handlePlay = useCallback((fmt: AudioFormat | VideoFormat) => {
    if (!info) return;
    playTrack({
      url,
      title: info.title,
      channel: info.channel,
      thumbnail: info.thumbnail,
      type: "audio",
      duration: info.duration,
    });
    onClose();
  }, [url, info, playTrack, onClose]);

  return (
    <>
      {/* Shimmer keyframe — injected once inline */}
      <style>{`
        @keyframes vortex-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>

      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
              onClick={onClose}
            />

            {/* Modal panel */}
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg max-h-[90vh] flex flex-col"
            >
              <div className="bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">

                {/* ── Header ── */}
                <div className="flex items-start gap-4 p-5 border-b border-border shrink-0">
                  {loading ? (
                    <>
                      <Skeleton className="w-20 h-14 shrink-0 rounded-lg" />
                      <div className="flex-1 space-y-2 pt-1">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </>
                  ) : info ? (
                    <>
                      <img
                        src={info.thumbnail}
                        alt={info.title}
                        className="w-20 h-14 object-cover rounded-lg shrink-0 bg-muted"
                      />
                      <div className="flex-1 min-w-0">
                        <h3 className="truncate mb-1 leading-snug">{info.title}</h3>
                        <p className="text-sm text-muted-foreground">
                          {info.channel}{info.durationLabel ? ` · ${info.durationLabel}` : ""}
                        </p>
                      </div>
                    </>
                  ) : error ? (
                    <div className="flex-1 flex items-center gap-3 py-1">
                      <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />
                      <p className="text-sm text-destructive">{error.message}</p>
                    </div>
                  ) : null}

                  <button
                    onClick={onClose}
                    aria-label="Close modal"
                    className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* ── Tabs ── */}
                {!error && (
                  <div className="flex border-b border-border shrink-0">
                    {(["audio", "video"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
                          tab === t
                            ? "text-primary border-b-2 border-primary"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t === "audio" ? <Music className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </button>
                    ))}
                  </div>
                )}

                {/* ── Format list ── */}
                <div className="flex-1 overflow-y-auto px-5 py-2">
                  {loading && (
                    <div className="space-y-3 py-3">
                      {[...Array(4)].map((_, i) => (
                        <div key={i} className="flex items-center gap-3 py-2">
                          <div className="flex-1 space-y-1.5">
                            <Skeleton className="h-6 w-28" />
                            <Skeleton className="h-2 w-full" />
                          </div>
                          <Skeleton className="h-8 w-24 shrink-0" />
                        </div>
                      ))}
                    </div>
                  )}

                  {!loading && !error && info && (
                    <>
                      {/* ── AUDIO TAB ── */}
                      {tab === "audio" && (
                        info.audio.length === 0 ? (
                          <p className="text-sm text-muted-foreground py-6 text-center">No audio formats available</p>
                        ) : (
                          <div className="py-2 space-y-1">
                            {/* Best Audio quick option */}
                            {(() => {
                              const best = info.audio[0];
                              const rs   = rowStates["bestaudio"] ?? { status: "idle", percent: 0, speed: null, eta: null, error: null };
                              return (
                                <FormatRowControlled
                                  key="bestaudio"
                                  label="⚡ Best Audio"
                                  sizeLabel={best?.sizeLabel ?? null}
                                  tooltip="Highest quality audio available — recommended"
                                  rowState={rs}
                                  onDownload={() => startDownload("bestaudio", "m4a", info.title)}
                                  onPlay={() => handlePlay(best)}
                                />
                              );
                            })()}

                            <div className="my-2 border-t border-border" />
                            <p className="text-xs text-muted-foreground px-1 pb-1 font-medium uppercase tracking-wide">All Formats</p>

                            {info.audio.map((fmt) => {
                              const rs = rowStates[fmt.formatId] ?? { status: "idle", percent: 0, speed: null, eta: null, error: null };
                              const extLabel = fmt.ext === "webm" ? "OPUS/WEBM" : fmt.ext.toUpperCase();
                              return (
                                <FormatRowControlled
                                  key={fmt.formatId}
                                  label={`${extLabel} · ${Math.round(fmt.abr)}kbps`}
                                  sizeLabel={fmt.sizeLabel}
                                  tooltip={fmt.tooltip}
                                  rowState={rs}
                                  onDownload={() => startDownload(fmt.formatId, fmt.ext, info.title)}
                                  onPlay={() => handlePlay(fmt)}
                                />
                              );
                            })}
                          </div>
                        )
                      )}

                      {/* ── VIDEO TAB ── */}
                      {tab === "video" && (
                        info.video.length === 0 ? (
                          <p className="text-sm text-muted-foreground py-6 text-center">No video formats available</p>
                        ) : (
                          <div className="py-2 space-y-1">
                            {/* Resolution quick-select grid */}
                            {(() => {
                              const TARGETS = [
                                { h: 360,  label: "360p",  badge: "" },
                                { h: 480,  label: "480p",  badge: "" },
                                { h: 720,  label: "720p",  badge: "HD" },
                                { h: 1080, label: "1080p", badge: "FHD" },
                                { h: 1440, label: "1440p", badge: "2K" },
                                { h: 2160, label: "4K",    badge: "UHD" },
                              ];

                              const byHeight = new Map<number, typeof info.video[number]>();
                              for (const f of info.video) {
                                const existing = byHeight.get(f.height);
                                if (!existing || (f.sizeEstimate ?? 0) > (existing.sizeEstimate ?? 0)) {
                                  byHeight.set(f.height, f);
                                }
                              }

                              return (
                                <>
                                  <p className="text-xs text-muted-foreground px-1 pb-2 font-medium uppercase tracking-wide">Select Resolution</p>
                                  <div className="grid grid-cols-3 gap-2 mb-3">
                                    {TARGETS.map(({ h, label, badge }) => {
                                      const fmt = byHeight.get(h);
                                      const available = !!fmt;
                                      if (!available) return (
                                        <div key={h} className="flex flex-col items-center py-3 rounded-xl border border-border bg-muted/20 opacity-35 cursor-not-allowed">
                                          <span className="text-sm font-bold text-muted-foreground">{label}</span>
                                          {badge && <span className="text-[10px] text-muted-foreground">{badge}</span>}
                                          <span className="text-[10px] text-muted-foreground mt-1">N/A</span>
                                        </div>
                                      );
                                      const rs = rowStates[fmt.formatId] ?? { status: "idle", percent: 0, speed: null, eta: null, error: null };
                                      return (
                                        <button key={h}
                                          onClick={() => startDownload(fmt.formatId, fmt.ext, info.title)}
                                          disabled={rs.status === "downloading"}
                                          className={`flex flex-col items-center py-3 rounded-xl border transition-all hover:border-primary hover:bg-primary/5 ${
                                            rs.status === "done" ? "border-green-500/50 bg-green-500/5"
                                            : rs.status === "failed" ? "border-destructive/40 bg-destructive/5"
                                            : "border-border bg-card"
                                          }`}>
                                          <span className="text-sm font-bold">{label}</span>
                                          {badge && <span className={`text-[10px] font-semibold ${h >= 2160 ? "text-amber-400" : h >= 1080 ? "text-primary" : "text-muted-foreground"}`}>{badge}</span>}
                                          <span className="text-[10px] text-muted-foreground mt-1">{fmt.sizeLabel ?? fmt.ext.toUpperCase()}</span>
                                          {rs.status === "downloading" && (
                                            <div className="w-10 mt-1.5 h-1 bg-muted rounded-full overflow-hidden">
                                              <div className="h-full bg-primary rounded-full" style={{ width: `${rs.percent}%` }} />
                                            </div>
                                          )}
                                          {rs.status === "done" && <span className="text-[10px] text-green-500 mt-1">✓ Done</span>}
                                          {rs.status === "failed" && <span className="text-[10px] text-destructive mt-1">✕ Retry</span>}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  {/* All available video formats list */}
                                  <div className="border-t border-border pt-2 mt-1">
                                    <p className="text-xs text-muted-foreground px-1 pb-1 font-medium uppercase tracking-wide">All Available</p>
                                    {info.video.map((fmt) => {
                                      const rs = rowStates[fmt.formatId] ?? { status: "idle", percent: 0, speed: null, eta: null, error: null };
                                      return (
                                        <FormatRowControlled
                                          key={fmt.formatId}
                                          label={`${fmt.ext.toUpperCase()} · ${fmt.height}p${fmt.fps ? ` ${fmt.fps}fps` : ""}`}
                                          sizeLabel={fmt.sizeLabel}
                                          tooltip={fmt.tooltip}
                                          rowState={rs}
                                          onDownload={() => startDownload(fmt.formatId, fmt.ext, info.title)}
                                        />
                                      );
                                    })}
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        )
                      )}
                    </>
                  )}

                  {!loading && !error && !info && (
                    <p className="text-sm text-muted-foreground py-6 text-center">No downloadable formats detected for this link</p>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
