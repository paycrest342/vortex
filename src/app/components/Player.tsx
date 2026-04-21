import { useState, useCallback, useEffect } from "react";
import {
  Play, Pause, SkipBack, SkipForward, Volume2, VolumeX,
  RotateCcw, RotateCw, Heart, ThumbsUp, ThumbsDown,
  WifiOff, Loader2, Download, ListMusic, Repeat,
  MicVocal, X, ChevronDown,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { usePlayer } from "../context/PlayerContext";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { useHistory } from "../hooks/useHistory";
import { useLyrics } from "../hooks/useLyrics";

function formatTime(s: number) {
  if (!s || isNaN(s)) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function extractVideoId(url: string): string | null {
  try {
    const raw = url.includes("url=") ? decodeURIComponent(url.split("url=")[1].split("&")[0]) : url;
    const m = raw.match(/(?:v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/);
    return m?.[1] ?? null;
  } catch { return null; }
}

// ─── Lyrics Panel ─────────────────────────────────────────────────────────────
function LyricsPanel({
  artist, title, onClose,
}: { artist: string; title: string; onClose: () => void }) {
  const { lyrics, status } = useLyrics(artist, title);

  return (
    <motion.div
      initial={{ opacity: 0, y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: "100%" }}
      transition={{ type: "spring", stiffness: 280, damping: 28 }}
      className="fixed inset-x-0 bottom-[76px] z-40 bg-card/97 backdrop-blur-2xl border-t border-border shadow-2xl"
      style={{ maxHeight: "65vh", overflowY: "auto" }}
    >
      <div className="sticky top-0 bg-card/95 backdrop-blur-sm border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MicVocal className="w-4 h-4 text-primary" />
          <span className="font-semibold text-sm">Lyrics</span>
          {artist && <span className="text-xs text-muted-foreground">· {artist}</span>}
        </div>
        <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground">
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      <div className="px-6 py-5 min-h-[200px] flex items-start">
        {status === "loading" && (
          <div className="flex items-center gap-2 text-muted-foreground text-sm w-full justify-center mt-8">
            <Loader2 className="w-4 h-4 animate-spin" />
            Fetching lyrics…
          </div>
        )}
        {status === "not_found" && (
          <div className="flex flex-col items-center justify-center w-full mt-8 text-muted-foreground">
            <MicVocal className="w-10 h-10 opacity-20 mb-3" />
            <p className="text-sm font-medium">Lyrics not available</p>
            <p className="text-xs mt-1 opacity-60">Could not find lyrics for this track</p>
          </div>
        )}
        {status === "found" && lyrics && (
          <pre className="text-sm leading-7 whitespace-pre-wrap font-sans text-foreground/90 w-full">
            {lyrics}
          </pre>
        )}
      </div>
    </motion.div>
  );
}

// ─── Main Player Bar ──────────────────────────────────────────────────────────
export default function Player() {
  const {
    queue, currentIndex, isPlaying, isVisible,
    currentTime, duration, volume, isMuted, streamError,
    autoPlay,
    togglePlay, seek, seekTo, setVolume, toggleMute,
    skipNext, skipPrev, dismissError, toggleAutoPlay,
  } = usePlayer();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { record } = useHistory();

  const [liked,       setLiked]      = useState(false);
  const [disliked,    setDisliked]   = useState(false);
  const [favorited,   setFavorited]  = useState(false);
  const [favLoading,  setFavLoading] = useState(false);
  const [showLyrics,  setShowLyrics] = useState(false);

  const currentTrack = queue[currentIndex] ?? null;
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const volPct   = Math.round((isMuted ? 0 : volume) * 100);

  // Record history + reset controls when track changes
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    const videoId = extractVideoId(currentTrack.url) ?? currentTrack.url;
    record({
      video_id:       videoId,
      title:          currentTrack.title,
      thumbnail:      currentTrack.thumbnail,
      channel:        currentTrack.channel,
      duration_label: formatTime(currentTrack.duration ?? 0),
      action:         "play",
    });
    setLiked(false);
    setDisliked(false);
    setFavorited(false);
    setShowLyrics(false);
  }, [currentTrack?.url, isPlaying]); // eslint-disable-line

  // Favorites toggle
  const toggleFavorite = useCallback(async () => {
    if (!user || !currentTrack) { toast.error("Sign in to save favorites"); return; }
    setFavLoading(true);
    try {
      const videoId = extractVideoId(currentTrack.url) ?? currentTrack.url;
      if (favorited) {
        await supabase.from("saved_songs").delete().match({ user_id: user.id, video_id: videoId });
        setFavorited(false);
        toast.success("Removed from library");
      } else {
        const { error } = await supabase.from("saved_songs").upsert({
          user_id:        user.id,
          video_id:       videoId,
          title:          currentTrack.title,
          channel:        currentTrack.channel ?? null,
          thumbnail:      currentTrack.thumbnail ?? null,
          duration_label: formatTime(currentTrack.duration ?? 0),
        }, { onConflict: "user_id,video_id" });
        if (error) {
          console.error("[Player] favorite error:", error.message);
          toast.error("Save failed: " + error.message);
          return;
        }
        setFavorited(true);
        toast.success("Saved to library ♥");
      }
    } catch (e: any) { toast.error(e?.message ?? "Failed to update library"); }
    finally { setFavLoading(false); }
  }, [user, currentTrack, favorited]);

  const handleLike    = () => { setLiked((v) => !v); if (disliked) setDisliked(false); };
  const handleDislike = () => { setDisliked((v) => !v); if (liked) setLiked(false); };

  const handleDownloadInstead = () => {
    if (!currentTrack) return;
    let ytUrl = currentTrack.url;
    if (ytUrl.includes("url=")) {
      try { ytUrl = decodeURIComponent(ytUrl.split("url=")[1].split("&")[0]); } catch (_) {}
    }
    dismissError();
    navigate(`/dashboard?url=${encodeURIComponent(ytUrl)}`);
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <>
          {/* Lyrics panel — slides up from bar */}
          <AnimatePresence>
            {showLyrics && currentTrack && (
              <LyricsPanel
                artist={currentTrack.channel}
                title={currentTrack.title}
                onClose={() => setShowLyrics(false)}
              />
            )}
          </AnimatePresence>

          <motion.div
            initial={{ y: 100 }} animate={{ y: 0 }} exit={{ y: 110 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-xl border-t border-border z-50"
          >
            {/* Stream error banner */}
            <AnimatePresence>
              {streamError && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  className="bg-destructive/10 border-b border-destructive/20 px-4 py-2 flex items-center justify-between overflow-hidden">
                  <div className="flex items-center gap-2 text-sm text-destructive">
                    <WifiOff className="w-4 h-4 shrink-0" />
                    <span>{streamError}</span>
                  </div>
                  <div className="flex items-center gap-2 ml-4 shrink-0">
                    <button onClick={handleDownloadInstead}
                      className="flex items-center gap-1.5 px-3 py-1 bg-destructive/10 hover:bg-destructive/20 text-destructive rounded-lg text-xs font-medium">
                      <Download className="w-3.5 h-3.5" /> Download instead
                    </button>
                    <button onClick={dismissError} className="text-destructive/70 hover:text-destructive text-xs">✕</button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Seek bar */}
            <div className="relative h-1 bg-muted group">
              {!duration && isPlaying ? (
                <motion.div className="absolute inset-y-0 left-0 w-1/3 bg-primary/50 rounded-full"
                  animate={{ x: ["0%", "300%"] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }} />
              ) : (
                <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary to-primary/80 pointer-events-none"
                  style={{ width: `${progress}%` }} />
              )}
              <input type="range" min="0" max={duration || 100} step="0.5" value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="absolute inset-0 w-full opacity-0 cursor-pointer" aria-label="Seek" />
              <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-primary rounded-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                style={{ left: `calc(${progress}% - 6px)` }} />
            </div>

            {/* Main player row */}
            <div className="h-[72px] px-4 flex items-center gap-3">

              {/* LEFT: track info + actions */}
              <div className="flex items-center gap-3 flex-1 min-w-0">
                {currentTrack ? (
                  <>
                    <div className="relative w-11 h-11 shrink-0">
                      <img src={currentTrack.thumbnail} alt={currentTrack.title}
                        className="w-11 h-11 object-cover rounded-lg bg-muted"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      {isPlaying && !streamError && (
                        <div className="absolute inset-0 rounded-lg flex items-end justify-center pb-1 overflow-hidden">
                          <motion.div className="flex items-end gap-0.5 h-4">
                            {[0, 1, 2].map((i) => (
                              <motion.div key={i} className="w-0.5 bg-primary rounded-full"
                                animate={{ height: ["4px", "12px", "4px"] }}
                                transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }} />
                            ))}
                          </motion.div>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{currentTrack.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{currentTrack.channel}</p>
                    </div>
                    {/* Like / Dislike / Favorite */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button onClick={handleLike} title="Like"
                        className={`p-1.5 rounded-lg transition-all hover:scale-110 ${liked ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"}`}>
                        <ThumbsUp className="w-4 h-4" fill={liked ? "currentColor" : "none"} />
                      </button>
                      <button onClick={handleDislike} title="Dislike"
                        className={`p-1.5 rounded-lg transition-all hover:scale-110 ${disliked ? "text-destructive bg-destructive/10" : "text-muted-foreground hover:text-foreground"}`}>
                        <ThumbsDown className="w-4 h-4" fill={disliked ? "currentColor" : "none"} />
                      </button>
                      <button onClick={toggleFavorite} disabled={favLoading} title={favorited ? "Remove from library" : "Save to library"}
                        className={`p-1.5 rounded-lg transition-all hover:scale-110 disabled:opacity-50 ${favorited ? "text-rose-500 bg-rose-500/10" : "text-muted-foreground hover:text-foreground"}`}>
                        {favLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Heart className={`w-4 h-4 ${favorited ? "fill-current" : ""}`} />}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-muted-foreground">No track loaded</div>
                )}
              </div>

              {/* CENTER: transport */}
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={skipPrev} disabled={currentIndex === 0} title="Previous"
                  className="p-2 hover:bg-muted rounded-lg disabled:opacity-40 text-muted-foreground hover:text-foreground">
                  <SkipBack className="w-5 h-5" />
                </button>
                <button onClick={() => seek(-10)} title="Rewind 10s"
                  className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground">
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button onClick={togglePlay} title={isPlaying ? "Pause" : "Play"}
                  className="p-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-full shadow-lg hover:scale-105 active:scale-95">
                  {isPlaying ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" />}
                </button>
                <button onClick={() => seek(10)} title="Forward 10s"
                  className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground">
                  <RotateCw className="w-4 h-4" />
                </button>
                <button onClick={skipNext} disabled={currentIndex >= queue.length - 1} title="Next"
                  className="p-2 hover:bg-muted rounded-lg disabled:opacity-40 text-muted-foreground hover:text-foreground">
                  <SkipForward className="w-5 h-5" />
                </button>
              </div>

              {/* RIGHT: time + autoplay + lyrics + volume */}
              <div className="flex items-center gap-2 flex-1 justify-end">
                <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap shrink-0 hidden sm:block">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>

                {/* AutoPlay toggle with custom tooltip */}
                <div className="relative group/ap hidden sm:flex">
                  <button onClick={toggleAutoPlay}
                    className={`p-1.5 rounded-lg transition-all ${autoPlay ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"}`}>
                    <Repeat className={`w-4 h-4 ${autoPlay ? "" : "opacity-40"}`} />
                  </button>
                  {/* Tooltip bubble */}
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 bg-card border border-border rounded-lg shadow-xl text-xs font-medium whitespace-nowrap pointer-events-none opacity-0 group-hover/ap:opacity-100 transition-opacity z-50">
                    {autoPlay ? "Auto-play next song · On" : "Auto-play next song · Off"}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-border" />
                  </div>
                </div>

                {/* Lyrics toggle */}
                {currentTrack && (
                  <button onClick={() => setShowLyrics((v) => !v)} title="Lyrics"
                    className={`p-1.5 rounded-lg transition-all hidden sm:flex ${showLyrics ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"}`}>
                    <MicVocal className="w-4 h-4" />
                  </button>
                )}

                {/* Volume */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={toggleMute} title={isMuted ? "Unmute (M)" : "Mute (M)"}
                    className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground">
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <input type="range" min="0" max="1" step="0.02" value={isMuted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="w-20 accent-primary hidden sm:block" aria-label="Volume" />
                  <span className="text-xs text-muted-foreground tabular-nums w-8 text-right shrink-0 hidden sm:block">{volPct}%</span>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
