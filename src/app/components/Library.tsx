/**
 * Library.tsx
 * Shows saved songs + a "Recommended for You" section powered by useRecommendations.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Play, Heart, Trash2, Search, X, Music2,
  Sparkles, Eye, Clock, Loader2, Download,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { useRecommendations } from "../hooks/useRecommendations";
import DownloadModal from "./DownloadModal";

// ─── Types ────────────────────────────────────────────────────────────────────
interface SavedSong {
  id: string;
  video_id: string;
  title: string;
  channel: string | null;
  thumbnail: string | null;
  duration_label: string | null;
  added_at: string;
}

// ─── YouTube embed modal ──────────────────────────────────────────────────────
function YoutubeModal({ videoId, onClose }: { videoId: string; onClose: () => void }) {
  const [ready, setReady] = useState(false);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}>
      <motion.div initial={{ scale: 0.94 }} animate={{ scale: 1 }} exit={{ scale: 0.94 }}
        className="relative w-full max-w-4xl rounded-2xl overflow-hidden shadow-2xl bg-black"
        onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose}
          className="absolute top-3 right-3 z-10 p-2 bg-black/60 hover:bg-black/90 rounded-full text-white">
          <X className="w-5 h-5" />
        </button>
        <div style={{ paddingTop: "56.25%" }} className="relative">
          {!ready && (
            <div className="absolute inset-0 bg-black flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          )}
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
            title="YouTube player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen loading="lazy"
            onLoad={() => setReady(true)}
            style={{ opacity: ready ? 1 : 0, transition: "opacity 0.3s" }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Recommended video card ───────────────────────────────────────────────────
function RecoCard({
  video,
  onPlay,
  onSave,
}: {
  video: ReturnType<typeof useRecommendations>["recs"][number];
  onPlay: (id: string) => void;
  onSave: (v: typeof video) => void;
}) {
  const fmtViews = (n: number | null) => {
    if (!n) return null;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}K`;
    return String(n);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="group relative bg-card border border-border rounded-xl overflow-hidden hover:border-primary/60 hover:shadow-lg transition-all cursor-pointer"
      onClick={() => onPlay(video.videoId)}>
      <div className="relative aspect-video overflow-hidden bg-muted">
        <img src={video.thumbnail} alt={video.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-white/90 flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all shadow-xl">
            <Play className="w-4 h-4 text-black ml-0.5" fill="currentColor" />
          </div>
        </div>
        {video.durationLabel && (
          <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded font-mono">{video.durationLabel}</span>
        )}
        {/* Save button */}
        <button onClick={(e) => { e.stopPropagation(); onSave(video); }}
          className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-rose-500 rounded-full text-white transition-colors opacity-0 group-hover:opacity-100">
          <Heart className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="p-3">
        <p className="text-sm font-medium line-clamp-2 mb-1 leading-snug">{video.title}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate">{video.channel}</span>
          {video.views !== null && (
            <><span>·</span><span className="flex items-center gap-0.5"><Eye className="w-3 h-3" /> {fmtViews(video.views)}</span></>
          )}
        </div>
        <p className="text-[10px] text-primary/70 mt-1 truncate">{video.reason}</p>
      </div>
    </motion.div>
  );
}

// ─── Main Library component ───────────────────────────────────────────────────
export default function Library() {
  const { user } = useAuth();
  const [songs,   setSongs]   = useState<SavedSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [search,  setSearch]  = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [dlUrl,   setDlUrl]   = useState("");
  const [dlOpen,  setDlOpen]  = useState(false);

  const openDownload = useCallback((videoId: string) => {
    setDlUrl(`https://www.youtube.com/watch?v=${videoId}`);
    setDlOpen(true);
  }, []);

  const { recs, loading: recoLoading, queries } = useRecommendations(18);

  const fetchSongs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("saved_songs")
        .select("id, video_id, title, channel, thumbnail, duration_label, added_at")
        .eq("user_id", user.id)
        .order("added_at", { ascending: false });
      if (error) throw error;
      setSongs(data ?? []);
    } catch (err: any) {
      toast.error("Failed to load library: " + (err?.message ?? "unknown error"));
      console.error("[library] fetchSongs:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchSongs(); }, [fetchSongs]);

  const removeSong = async (id: string) => {
    // Optimistic
    setSongs((prev) => prev.filter((s) => s.id !== id));
    const { error } = await supabase.from("saved_songs").delete().eq("id", id);
    if (error) {
      toast.error("Remove failed: " + error.message);
      fetchSongs(); // revert
    } else {
      toast.success("Removed from library");
    }
  };

  // Save a recommended video to library
  const saveReco = async (v: ReturnType<typeof useRecommendations>["recs"][number]) => {
    if (!user) { toast.error("Sign in to save songs"); return; }
    const { error } = await supabase.from("saved_songs").upsert({
      user_id:        user.id,
      video_id:       v.videoId,
      title:          v.title,
      channel:        v.channel,
      thumbnail:      v.thumbnail,
      duration_label: v.durationLabel,
    }, { onConflict: "user_id,video_id" });
    if (error) {
      toast.error("Could not save: " + error.message);
      console.error("[library] saveReco:", error);
    } else {
      toast.success("Saved to library ♥");
      fetchSongs();
    }
  };

  const filtered = songs.filter((s) =>
    !search ||
    s.title.toLowerCase().includes(search.toLowerCase()) ||
    (s.channel ?? "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">

      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10 px-6 py-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="font-[family-name:var(--font-display)] mb-0.5">Library</h1>
            <p className="text-sm text-muted-foreground">
              {loading ? "Loading…" : `${songs.length} saved song${songs.length !== 1 ? "s" : ""}`}
            </p>
          </div>
        </div>
        {/* Search filter */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            id="library-search" type="search" value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter songs…"
            className="w-full pl-10 pr-4 py-2.5 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-4">

        {/* ── Saved songs ── */}
        {loading ? (
          <div className="space-y-3 mb-8">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 p-4 bg-card border border-border rounded-xl animate-pulse">
                <div className="w-16 h-12 rounded-lg bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-muted rounded w-2/3" />
                  <div className="h-3 bg-muted rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : songs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <Heart className="w-8 h-8 text-muted-foreground" />
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-xl mb-2">Your library is empty</h2>
            <p className="text-muted-foreground text-sm max-w-xs">
              Heart any song from Explore to save it here. It syncs across all your devices.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-muted-foreground text-sm mt-4 mb-8">No songs match "{search}"</p>
        ) : (
          <div className="space-y-2 mb-10">
            <AnimatePresence mode="popLayout">
              {filtered.map((song, idx) => (
                <motion.div key={song.id} layout
                  initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}
                  transition={{ delay: Math.min(idx * 0.02, 0.3) }}
                  className="group flex items-center gap-4 p-4 bg-card border border-border rounded-xl hover:border-primary/50 transition-all">

                  {/* Thumbnail */}
                  <div className="relative w-16 h-12 rounded-lg overflow-hidden bg-muted shrink-0">
                    {song.thumbnail
                      ? <img src={song.thumbnail} alt={song.title} className="w-full h-full object-cover" loading="lazy"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      : <Music2 className="w-6 h-6 text-muted-foreground absolute inset-0 m-auto" />}
                    <button onClick={() => setPlaying(song.video_id)}
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-5 h-5 text-white" fill="currentColor" />
                    </button>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <button onClick={() => setPlaying(song.video_id)} className="text-left w-full">
                      <p className="text-sm font-medium truncate hover:text-primary transition-colors">{song.title}</p>
                      {song.channel && <p className="text-xs text-muted-foreground truncate">{song.channel}</p>}
                    </button>
                  </div>

                  {/* Duration */}
                  {song.duration_label && (
                    <span className="text-xs text-muted-foreground shrink-0 font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {song.duration_label}
                    </span>
                  )}

                  {/* Controls */}
                  <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-all">
                    <button onClick={() => setPlaying(song.video_id)}
                      className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground" title="Play">
                      <Play className="w-4 h-4" />
                    </button>
                    <button onClick={() => openDownload(song.video_id)}
                      className="p-2 hover:bg-primary/10 text-muted-foreground hover:text-primary rounded-lg" title="Download">
                      <Download className="w-4 h-4" />
                    </button>
                    <button onClick={() => removeSong(song.id)}
                      className="p-2 hover:bg-destructive/10 text-muted-foreground hover:text-destructive rounded-lg" title="Remove">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* ── Recommended for You ── */}
        {!loading && (
          <section className="pb-6">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-5 h-5 text-primary" />
              <h2 className="font-[family-name:var(--font-display)] text-lg">Recommended for You</h2>
              {queries.length > 0 && (
                <span className="text-xs text-muted-foreground ml-1">
                  · based on{" "}
                  {queries.slice(0, 2).map((q, i) => (
                    <span key={i} className="text-primary">{q}{i < Math.min(queries.length, 2) - 1 ? ", " : ""}</span>
                  ))}
                </span>
              )}
            </div>

            {recoLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div key={i} className="rounded-xl overflow-hidden bg-card border border-border animate-pulse">
                    <div className="aspect-video bg-muted" />
                    <div className="p-3 space-y-2">
                      <div className="h-3.5 bg-muted rounded" />
                      <div className="h-3 bg-muted rounded w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recs.length === 0 ? (
              <div className="rounded-xl border border-border bg-card/40 p-8 text-center">
                <Sparkles className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  {user
                    ? "Play or save some songs — recommendations will appear here."
                    : "Sign in to get personalized recommendations."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {recs.map((v) => (
                  <RecoCard key={v.videoId} video={v}
                    onPlay={(id) => setPlaying(id)}
                    onSave={saveReco} />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* YouTube modal */}
      <AnimatePresence>
        {playing && <YoutubeModal key={playing} videoId={playing} onClose={() => setPlaying(null)} />}
      </AnimatePresence>

      {/* Download format modal */}
      <DownloadModal url={dlUrl} isOpen={dlOpen} onClose={() => setDlOpen(false)} />
    </div>
  );
}
