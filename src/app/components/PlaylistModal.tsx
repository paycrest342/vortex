import { useState, useEffect, useCallback, useRef } from "react";
import {
  X, Download, Play, AlertTriangle, Loader2, CheckCircle, XCircle,
  RefreshCw, Music, Video
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { usePlayer, Track } from "../context/PlayerContext";

interface PlaylistTrack {
  index: number;
  id: string;
  title: string;
  thumbnail: string | null;
  duration: number | null;
  durationLabel: string;
  url: string;
  channel: string;
}

interface PlaylistInfo {
  title: string;
  thumbnail: string | null;
  totalCount: number;
  totalDuration: string;
  page: number;
  hasMore: boolean;
  tracks: PlaylistTrack[];
}

interface DownloadAllState {
  active: boolean;
  tab: "audio" | "video";
  showFormatPicker: boolean;
  current: number;
  total: number;
  errors: string[];
}

interface Props {
  url: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function PlaylistModal({ url, isOpen, onClose }: Props) {
  const [info, setInfo] = useState<PlaylistInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [trackDownloads, setTrackDownloads] = useState<Record<string, "idle" | "downloading" | "done" | "failed">>({});
  const [dlAll, setDlAll] = useState<DownloadAllState>({
    active: false, tab: "audio", showFormatPicker: false, current: 0, total: 0, errors: []
  });
  const { playTrack, enqueueAll } = usePlayer();
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchPage = useCallback(async (page: number, append = false) => {
    try {
      const res = await fetch(`/api/playlist?url=${encodeURIComponent(url)}&page=${page}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load playlist");
      if (append) {
        setInfo((prev) => prev ? { ...data, tracks: [...prev.tracks, ...data.tracks] } : data);
      } else {
        setInfo(data);
      }
    } catch (err: any) {
      setError(err.message || "Couldn't load this playlist — check the link and try again");
    }
  }, [url]);

  // Initial load
  useEffect(() => {
    if (!isOpen || !url) return;
    setInfo(null);
    setError(null);
    setLoading(true);
    fetchPage(0).finally(() => setLoading(false));
  }, [url, isOpen, fetchPage]);

  // Lazy-load on scroll
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !info?.hasMore || loadingMore) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80) {
      setLoadingMore(true);
      const nextPage = info.page + 1;
      fetchPage(nextPage, true).finally(() => {
        setInfo((prev) => prev ? { ...prev, page: nextPage } : prev);
        setLoadingMore(false);
      });
    }
  };

  // Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (isOpen) document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  const handlePlayAll = () => {
    if (!info) return;
    const tracks: Track[] = info.tracks.map((t) => ({
      url: t.url,
      title: t.title,
      channel: t.channel,
      thumbnail: t.thumbnail || "",
      type: "audio",
      duration: t.duration || undefined,
    }));
    enqueueAll(tracks);
    onClose();
  };

  const handlePlayTrack = (t: PlaylistTrack) => {
    playTrack({
      url: t.url,
      title: t.title,
      channel: t.channel,
      thumbnail: t.thumbnail || "",
      type: "audio",
      duration: t.duration || undefined,
    });
  };

  const handleDownloadTrack = async (t: PlaylistTrack, formatId: string, ext: string) => {
    setTrackDownloads((prev) => ({ ...prev, [t.id]: "downloading" }));
    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: t.url, formatId, ext }),
      });
      const { jobId, error: err } = await res.json();
      if (!res.ok || !jobId) throw new Error(err || "Failed to start download");

      const sse = new EventSource(`/api/download/status/${jobId}`);
      sse.addEventListener("complete", (e) => {
        sse.close();
        setTrackDownloads((prev) => ({ ...prev, [t.id]: "done" }));
        const d = JSON.parse(e.data);
        const a = document.createElement("a");
        a.href = `/api/download/file/${jobId}`;
        a.download = d.filename || `${t.title}.${ext}`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      });
      sse.addEventListener("error", () => {
        sse.close();
        setTrackDownloads((prev) => ({ ...prev, [t.id]: "failed" }));
      });
      sse.onerror = () => {
        sse.close();
        setTrackDownloads((prev) => ({ ...prev, [t.id]: "failed" }));
      };
    } catch {
      setTrackDownloads((prev) => ({ ...prev, [t.id]: "failed" }));
    }
  };

  // Download All — sequential with default format (bestaudio mp3)
  const handleDownloadAll = async () => {
    if (!info) return;
    setDlAll((prev) => ({ ...prev, active: true, current: 0, total: info.totalCount, errors: [], showFormatPicker: false }));
    let done = 0;
    const errors: string[] = [];
    for (const track of info.tracks) {
      setDlAll((prev) => ({ ...prev, current: done + 1 }));
      try {
        const res = await fetch("/api/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: track.url, formatId: "bestaudio", ext: "mp3" }),
        });
        const { jobId, error: err } = await res.json();
        if (!res.ok || !jobId) throw new Error(err || "Failed");
        await new Promise<void>((resolve) => {
          const sse = new EventSource(`/api/download/status/${jobId}`);
          sse.addEventListener("complete", (e) => {
            sse.close();
            const d = JSON.parse(e.data);
            const a = document.createElement("a");
            a.href = `/api/download/file/${jobId}`;
            a.download = d.filename || `${track.title}.mp3`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            resolve();
          });
          sse.addEventListener("error", () => { sse.close(); resolve(); });
          sse.onerror = () => { sse.close(); resolve(); };
        });
      } catch (e: any) {
        errors.push(track.title);
      }
      done++;
    }
    setDlAll((prev) => ({ ...prev, active: false, errors }));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-xl max-h-[90vh] flex flex-col"
          >
            <div className="bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">

              {/* Header */}
              <div className="flex items-start gap-4 p-5 border-b border-border shrink-0">
                {loading ? (
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-muted rounded animate-pulse w-2/3" />
                    <div className="h-3 bg-muted rounded animate-pulse w-1/3" />
                  </div>
                ) : info ? (
                  <>
                    {info.thumbnail && (
                      <img src={info.thumbnail} alt={info.title}
                        className="w-16 h-16 object-cover rounded-lg shrink-0 bg-muted" />
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="truncate mb-1">{info.title}</h3>
                      <p className="text-sm text-muted-foreground">
                        {info.totalCount} tracks{info.totalDuration ? ` · ${info.totalDuration}` : ""}
                      </p>
                      <div className="flex gap-2 mt-3">
                        <button
                          onClick={handleDownloadAll}
                          disabled={dlAll.active}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-sm transition-all disabled:opacity-60"
                        >
                          {dlAll.active ? (
                            <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Downloading {dlAll.current} of {dlAll.total}…</>
                          ) : (
                            <><Download className="w-3.5 h-3.5" /> Download All</>
                          )}
                        </button>
                        <button
                          onClick={handlePlayAll}
                          className="flex items-center gap-1.5 px-3 py-1.5 border border-border hover:bg-muted rounded-lg text-sm transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" /> Play All
                        </button>
                      </div>
                      {dlAll.errors.length > 0 && (
                        <p className="text-xs text-destructive mt-1">{dlAll.errors.length} track(s) failed to download</p>
                      )}
                    </div>
                  </>
                ) : error ? (
                  <div className="flex-1 flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />
                    <p className="text-sm text-destructive">{error}</p>
                  </div>
                ) : null}

                <button
                  onClick={onClose}
                  className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Track list */}
              <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto"
                style={{ maxHeight: "400px" }}
              >
                {loading && (
                  <div className="p-4 space-y-3">
                    {[...Array(5)].map((_, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="w-10 h-8 bg-muted rounded animate-pulse shrink-0" />
                        <div className="flex-1 space-y-1">
                          <div className="h-3 bg-muted rounded animate-pulse w-3/4" />
                          <div className="h-2 bg-muted rounded animate-pulse w-1/2" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {!loading && info && (
                  <div className="divide-y divide-border">
                    {info.tracks.map((track) => {
                      const ds = trackDownloads[track.id] || "idle";
                      return (
                        <div key={track.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors">
                          <span className="text-xs text-muted-foreground w-6 text-right shrink-0">{track.index}</span>
                          {track.thumbnail ? (
                            <img src={track.thumbnail} alt={track.title}
                              className="w-10 h-8 object-cover rounded shrink-0 bg-muted" />
                          ) : (
                            <div className="w-10 h-8 bg-muted rounded shrink-0 flex items-center justify-center">
                              <Music className="w-4 h-4 text-muted-foreground" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm truncate">{track.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {track.channel}{track.durationLabel ? ` · ${track.durationLabel}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleDownloadTrack(track, "bestaudio", "mp3")}
                              disabled={ds === "downloading" || ds === "done"}
                              title="Download this track"
                              className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-primary disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-primary/50"
                            >
                              {ds === "downloading" && <Loader2 className="w-4 h-4 animate-spin" />}
                              {ds === "done" && <CheckCircle className="w-4 h-4 text-green-500" />}
                              {ds === "failed" && <XCircle className="w-4 h-4 text-destructive" />}
                              {ds === "idle" && <Download className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => handlePlayTrack(track)}
                              title="Play this track"
                              className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary/50"
                            >
                              <Play className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {loadingMore && (
                      <div className="flex justify-center py-4">
                        <Loader2 className="w-5 h-5 animate-spin text-primary" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
