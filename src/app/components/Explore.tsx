/**
 * Explore.tsx — Premium music discovery page
 *
 * Features:
 * - Animated hero banner (featured artist)
 * - Horizontal drag/swipe genre carousel with real imagery
 * - Debounced YouTube search (500ms)
 * - Hero card (first result) + "Recommended" grid
 * - Skeleton loaders — never blocks render
 * - Favorites button on every result card
 * - YouTube IFrame embed with spinner
 */

import {
  useState, useEffect, useCallback, useRef,
  MouseEvent as ReactMouseEvent,
} from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search, X, Play, Clock, Eye, ChevronLeft, ChevronRight,
  Heart, Star, Loader2, TrendingUp, Download,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import DownloadModal from "./DownloadModal";

// ─── Types ────────────────────────────────────────────────────────────────────
interface VideoResult {
  videoId: string;
  title: string;
  channel: string;
  duration: number | null;
  durationLabel: string;
  thumbnail: string;
  views: number | null;
  url: string;
}

// ─── Genre definitions with real Unsplash images ──────────────────────────────
const GENRES = [
  {
    id: "afrobeats",
    label: "Afrobeats",
    image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&q=80",
    color: "#F59E0B",
  },
  {
    id: "hip-hop",
    label: "Hip-Hop",
    image: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&q=80",
    color: "#8B5CF6",
  },
  {
    id: "pop",
    label: "Pop",
    image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=600&q=80",
    color: "#EC4899",
  },
  {
    id: "amapiano",
    label: "Amapiano",
    image: "https://images.unsplash.com/photo-1571330735066-03aaa9429d89?w=600&q=80",
    color: "#10B981",
  },
  {
    id: "rnb",
    label: "R&B / Soul",
    image: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=80",
    color: "#3B82F6",
  },
  {
    id: "reggae",
    label: "Reggae",
    image: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=600&q=80",
    color: "#22C55E",
  },
  {
    id: "podcasts",
    label: "Podcasts",
    image: "https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=600&q=80",
    color: "#6366F1",
  },
  {
    id: "gospel",
    label: "Gospel",
    image: "https://images.unsplash.com/photo-1438232992991-995b671e6e3f?w=600&q=80",
    color: "#F59E0B",
  },
  {
    id: "gengetone",
    label: "Gengetone",
    image: "https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=600&q=80",
    color: "#14B8A6",
  },
  {
    id: "bongo",
    label: "Bongo Flava",
    image: "https://images.unsplash.com/photo-1508700929628-666bc8bd84ea?w=600&q=80",
    color: "#F97316",
  },
  {
    id: "trending",
    label: "Trending",
    image: "https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?w=600&q=80",
    color: "#EF4444",
  },
  {
    id: "kpop",
    label: "K-Pop",
    image: "https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?w=600&q=80",
    color: "#EC4899",
  },
] as const;

// Featured hero artist — rotates on load
const FEATURED = [
  {
    name: "Burna Boy",
    label: "Afrobeats Legend",
    image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=1400&q=90",
    query: "Burna Boy",
  },
  {
    name: "Drake",
    label: "Trending Now",
    image: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=1400&q=90",
    query: "Drake",
  },
  {
    name: "Sauti Sol",
    label: "Afropop Icons",
    image: "https://images.unsplash.com/photo-1571330735066-03aaa9429d89?w=1400&q=90",
    query: "Sauti Sol",
  },
];

// ─── Utility ──────────────────────────────────────────────────────────────────
function fmtViews(n: number | null) {
  if (!n) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

// ─── YouTube embed modal ──────────────────────────────────────────────────────
function YoutubeModal({ video, onClose }: { video: VideoResult; onClose: () => void }) {
  const [ready, setReady] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="relative w-full max-w-4xl rounded-2xl overflow-hidden shadow-2xl bg-black"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose}
          className="absolute top-3 right-3 z-10 p-2 bg-black/60 hover:bg-black rounded-full text-white transition-colors">
          <X className="w-5 h-5" />
        </button>
        <div style={{ paddingTop: "56.25%" }} className="relative bg-black">
          {!ready && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
            </div>
          )}
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://www.youtube-nocookie.com/embed/${video.videoId}?autoplay=1&rel=0&modestbranding=1`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen loading="lazy"
            onLoad={() => setReady(true)}
            style={{ opacity: ready ? 1 : 0, transition: "opacity 0.4s" }}
          />
        </div>
        <div className="px-5 py-3 bg-card">
          <p className="font-semibold text-sm truncate">{video.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{video.channel}</p>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Favorite button ──────────────────────────────────────────────────────────
function FavBtn({ video }: { video: VideoResult }) {
  const { user } = useAuth();
  const [saved,   setSaved]   = useState(false);
  const [loading, setLoading] = useState(false);

  const toggle = useCallback(async (e: ReactMouseEvent) => {
    e.stopPropagation();
    if (!user) { toast.error("Sign in to save songs"); return; }
    setLoading(true);
    try {
      if (saved) {
        const { error } = await supabase.from("saved_songs").delete()
          .match({ user_id: user.id, video_id: video.videoId });
        if (error) throw error;
        setSaved(false);
        toast.success("Removed from library");
      } else {
        // Optimistic update first
        setSaved(true);
        const { error } = await supabase.from("saved_songs").upsert({
          user_id:        user.id,
          video_id:       video.videoId,
          title:          video.title,
          channel:        video.channel  ?? null,
          thumbnail:      video.thumbnail ?? null,
          duration_label: video.durationLabel ?? null,
        }, { onConflict: "user_id,video_id" });
        if (error) {
          setSaved(false); // revert optimistic
          console.error("[FavBtn] Supabase error:", error.message, error.details, error.hint);
          toast.error(`Save failed: ${error.message}`);
          return;
        }
        toast.success("Saved to library ♥");
      }
    } catch (err: any) {
      setSaved(false);
      console.error("[FavBtn] exception:", err);
      toast.error(err?.message ?? "Could not save — check your connection");
    } finally { setLoading(false); }
  }, [user, video, saved]);

  return (
    <button onClick={toggle} disabled={loading}
      className={`p-2 rounded-full shadow-lg transition-all hover:scale-110 disabled:opacity-50 ${
        saved ? "bg-rose-500 text-white" : "bg-black/60 text-white hover:bg-rose-500"
      }`}>
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Heart className={`w-3.5 h-3.5 ${saved ? "fill-current" : ""}`} />}
    </button>
  );
}

// ─── Video cards ──────────────────────────────────────────────────────────────
function HeroCard({ video, onPlay, onDownload }: { video: VideoResult; onPlay: (v: VideoResult) => void; onDownload: (url: string) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="group relative bg-card border border-border rounded-2xl overflow-hidden hover:border-primary/60 hover:shadow-2xl transition-all cursor-pointer"
      onClick={() => onPlay(video)}
    >
      <div className="flex flex-col sm:flex-row">
        {/* Large thumbnail */}
        <div className="relative sm:w-80 aspect-video sm:aspect-auto sm:h-52 overflow-hidden bg-muted shrink-0">
          <img src={video.thumbnail} alt={video.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
            onError={(e) => { (e.target as HTMLImageElement).src = `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`; }} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="w-16 h-16 rounded-full bg-primary/90 flex items-center justify-center shadow-2xl">
              <Play className="w-7 h-7 text-white ml-1" fill="currentColor" />
            </div>
          </div>
          {video.durationLabel && (
            <span className="absolute bottom-3 right-3 bg-black/80 text-white text-xs px-2 py-0.5 rounded-md font-mono">
              {video.durationLabel}
            </span>
          )}
          <div className="absolute top-3 left-3">
            <span className="flex items-center gap-1 bg-primary text-primary-foreground text-xs px-2.5 py-1 rounded-full font-semibold">
              <Star className="w-3 h-3" /> Top Result
            </span>
          </div>
          <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
            <FavBtn video={video} />
          </div>
        </div>
        {/* Info */}
        <div className="p-6 flex flex-col justify-center flex-1">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-primary" />
            <span className="text-xs font-medium text-primary uppercase tracking-wide">Best Match</span>
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-xl leading-snug line-clamp-2 mb-3">{video.title}</h3>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
            <span className="truncate font-medium">{video.channel}</span>
            {video.views !== null && (
              <span className="flex items-center gap-1 shrink-0"><Eye className="w-3.5 h-3.5" /> {fmtViews(video.views)} views</span>
            )}
            {video.durationLabel && (
              <span className="flex items-center gap-1 shrink-0"><Clock className="w-3.5 h-3.5" /> {video.durationLabel}</span>
            )}
          </div>
          {/* Download button */}
          <button
            onClick={(e) => { e.stopPropagation(); onDownload(video.url || `https://www.youtube.com/watch?v=${video.videoId}`); }}
            className="self-start flex items-center gap-2 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-sm font-medium transition-colors">
            <Download className="w-4 h-4" /> Download
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function VideoCard({ video, onPlay, onDownload }: { video: VideoResult; onPlay: (v: VideoResult) => void; onDownload: (url: string) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="group relative bg-card border border-border rounded-xl overflow-hidden hover:border-primary/60 hover:shadow-lg transition-all cursor-pointer"
      onClick={() => onPlay(video)}
    >
      <div className="relative aspect-video overflow-hidden bg-muted">
        <img src={video.thumbnail} alt={video.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          onError={(e) => { (e.target as HTMLImageElement).src = `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`; }} />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-white/90 flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all shadow-xl">
            <Play className="w-4 h-4 text-black ml-0.5" fill="currentColor" />
          </div>
        </div>
        {video.durationLabel && (
          <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded font-mono">
            {video.durationLabel}
          </span>
        )}
        {/* Hover action buttons */}
        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={(e) => { e.stopPropagation(); onDownload(video.url || `https://www.youtube.com/watch?v=${video.videoId}`); }}
            className="p-1.5 bg-black/70 hover:bg-primary rounded-full text-white transition-colors" title="Download">
            <Download className="w-3.5 h-3.5" />
          </button>
          <FavBtn video={video} />
        </div>
      </div>
      <div className="p-3">
        <p className="text-sm font-medium line-clamp-2 mb-1 leading-snug">{video.title}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate">{video.channel}</span>
          {video.views !== null && (
            <><span>·</span><span className="flex items-center gap-0.5 shrink-0"><Eye className="w-3 h-3" /> {fmtViews(video.views)}</span></>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function VideoSkeleton() {
  return (
    <div className="rounded-xl overflow-hidden bg-card border border-border animate-pulse">
      <div className="aspect-video bg-muted" />
      <div className="p-3 space-y-2">
        <div className="h-3.5 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-2/3" />
      </div>
    </div>
  );
}

// ─── Genre Carousel ───────────────────────────────────────────────────────────
function GenreCarousel({ onGenreClick }: { onGenreClick: (genre: typeof GENRES[number]) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const startX    = useRef(0);
  const scrollLeft = useRef(0);

  const scroll = (dir: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = el.clientWidth * 0.75;
    el.scrollBy({ left: dir === "left" ? -amount : amount, behavior: "smooth" });
  };

  const onMouseDown = (e: ReactMouseEvent) => {
    isDragging.current = true;
    startX.current = e.pageX - (scrollRef.current?.offsetLeft ?? 0);
    scrollLeft.current = scrollRef.current?.scrollLeft ?? 0;
    if (scrollRef.current) scrollRef.current.style.cursor = "grabbing";
  };
  const onMouseMove = (e: ReactMouseEvent) => {
    if (!isDragging.current || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    scrollRef.current.scrollLeft = scrollLeft.current - (x - startX.current);
  };
  const stopDrag = () => {
    isDragging.current = false;
    if (scrollRef.current) scrollRef.current.style.cursor = "grab";
  };

  return (
    <div className="relative group/carousel">
      {/* Left arrow */}
      <button
        onClick={() => scroll("left")}
        className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 z-10 w-10 h-10 bg-card border border-border shadow-lg rounded-full flex items-center justify-center opacity-0 group-hover/carousel:opacity-100 transition-opacity hover:bg-primary hover:text-primary-foreground hover:border-primary"
        aria-label="Scroll left"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      {/* Scrollable track */}
      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-4 scroll-smooth"
        style={{
          scrollSnapType: "x mandatory",
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
          cursor: "grab",
        }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={stopDrag}
        onMouseLeave={stopDrag}
      >
        {GENRES.map((g, i) => (
          <motion.button
            key={g.id}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            style={{ scrollSnapAlign: "start", flexShrink: 0 }}
            onClick={() => !isDragging.current && onGenreClick(g)}
            className="relative w-52 h-36 rounded-2xl overflow-hidden group/card hover:scale-[1.03] hover:shadow-2xl transition-all"
          >
            <img
              src={g.image}
              alt={g.label}
              className="absolute inset-0 w-full h-full object-cover group-hover/card:scale-110 transition-transform duration-500"
              loading="lazy"
              draggable={false}
            />
            {/* Gradient overlay */}
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, ${g.color}88 0%, #00000099 100%)`,
              }}
            />
            {/* Bottom gradient for text legibility */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            {/* Label */}
            <span className="absolute bottom-4 left-4 right-4 text-white font-bold text-lg leading-tight drop-shadow-lg">
              {g.label}
            </span>
          </motion.button>
        ))}
      </div>

      {/* Right arrow */}
      <button
        onClick={() => scroll("right")}
        className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 z-10 w-10 h-10 bg-card border border-border shadow-lg rounded-full flex items-center justify-center opacity-0 group-hover/carousel:opacity-100 transition-opacity hover:bg-primary hover:text-primary-foreground hover:border-primary"
        aria-label="Scroll right"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Hide scrollbar */}
      <style>{`.overflow-x-auto::-webkit-scrollbar { display: none; }`}</style>
    </div>
  );
}

// ─── Featured Hero Banner ─────────────────────────────────────────────────────
function FeaturedBanner({ onSearch }: { onSearch: (q: string) => void }) {
  const [idx] = useState(() => Math.floor(Math.random() * FEATURED.length));
  const feat   = FEATURED[idx];
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <div className="relative h-56 sm:h-72 rounded-2xl overflow-hidden mb-8 cursor-pointer group"
      onClick={() => onSearch(feat.query)}>
      {/* Blurred placeholder bg */}
      <div className="absolute inset-0" style={{ backgroundColor: "#1a1a2e" }} />
      <img
        src={feat.image}
        alt={feat.name}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 group-hover:scale-105 transition-transform ${imgLoaded ? "opacity-100" : "opacity-0"}`}
        loading="eager"
        onLoad={() => setImgLoaded(true)}
      />

      {/* Dark gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

      {/* Content */}
      <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-2">
          <span className="px-2.5 py-1 bg-primary text-primary-foreground text-xs font-bold rounded-full uppercase tracking-wider">
            {feat.label}
          </span>
        </div>
        <h2 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl text-white font-bold mb-3 drop-shadow-lg">
          {feat.name}
        </h2>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-white/90 hover:bg-white rounded-xl text-black font-semibold text-sm transition-all group-hover:scale-[1.02]">
            <Play className="w-4 h-4" fill="currentColor" />
            Play Now
          </div>
          <span className="text-white/70 text-sm">Click to explore</span>
        </div>
      </div>
    </div>
  );
}

// ─── Main Explore Page ────────────────────────────────────────────────────────
export default function Explore() {
  const [query,        setQuery]      = useState("");
  const [debouncedQ,   setDQ]         = useState("");
  const [results,      setResults]    = useState<VideoResult[]>([]);
  const [searching,    setSearching]  = useState(false);
  const [activeVideo,  setActiveVideo] = useState<VideoResult | null>(null);
  const [genreLabel,   setGenreLabel] = useState<string | null>(null);
  const [dlUrl,        setDlUrl]      = useState("");
  const [dlOpen,       setDlOpen]     = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const openDownload = useCallback((url: string) => {
    setDlUrl(url);
    setDlOpen(true);
  }, []);

  // In-memory search cache — avoids redundant API calls for repeated queries
  const cacheRef = useRef<Map<string, VideoResult[]>>(new Map());

  // YouTube URL pattern — detect when user pastes a link instead of a search term
  const YT_RE = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be|music\.youtube\.com)\//i;

  // ── Debounce ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => setDQ(query.trim()), 500);
    return () => clearTimeout(t);
  }, [query]);

  // ── Fetch: URL paste → single info call; text → search ───────────────────
  useEffect(() => {
    if (!debouncedQ) { setResults([]); setGenreLabel(null); return; }

    // Check cache first
    if (cacheRef.current.has(debouncedQ)) {
      setResults(cacheRef.current.get(debouncedQ)!);
      return;
    }

    setSearching(true);

    // If user pasted a YouTube URL, fetch exact video info instead of searching
    if (YT_RE.test(debouncedQ)) {
      fetch(`/api/info?url=${encodeURIComponent(debouncedQ)}`)
        .then((r) => r.json())
        .then((d) => {
          if (d.title) {
            // Convert info response to VideoResult shape
            const vid: VideoResult = {
              videoId:       debouncedQ.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)?.[1] ?? debouncedQ,
              title:         d.title,
              channel:       d.channel,
              duration:      d.duration,
              durationLabel: d.durationLabel,
              thumbnail:     d.thumbnail,
              views:         null,
              url:           debouncedQ,
            };
            const list = [vid];
            setResults(list);
            cacheRef.current.set(debouncedQ, list);
          }
        })
        .catch(() => toast.error("Could not fetch video info — check the link"))
        .finally(() => setSearching(false));
      return;
    }

    // Normal text search
    fetch(`/api/youtube/search?q=${encodeURIComponent(debouncedQ)}&n=18`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d) => {
        const list = d.results || [];
        setResults(list);
        cacheRef.current.set(debouncedQ, list);
      })
      .catch(() => toast.error("Search failed — server may be unavailable"))
      .finally(() => setSearching(false));
  }, [debouncedQ]); // eslint-disable-line

  // ── Genre click ───────────────────────────────────────────────────────────
  const handleGenreClick = useCallback((genre: typeof GENRES[number]) => {
    setQuery(genre.label);
    setGenreLabel(genre.label);
    inputRef.current?.focus();
  }, []);

  // ── Featured banner click ─────────────────────────────────────────────────
  const handleFeaturedSearch = useCallback((q: string) => {
    setQuery(q);
    inputRef.current?.focus();
  }, []);

  const firstResult = results[0] ?? null;
  const rest        = results.slice(1);
  const isSearching = searching && results.length === 0;

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">

      {/* ── Sticky header with search ── */}
      <header className="border-b border-border bg-card/60 backdrop-blur-xl sticky top-0 z-20">
        <div className="px-6 py-5">
          <div className="flex items-center gap-4">
            <h1 className="font-[family-name:var(--font-display)] text-xl shrink-0">Explore</h1>
            <div className="relative flex-1 max-w-2xl">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                ref={inputRef}
                id="explore-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any artist, song, podcast or album…"
                className="w-full pl-11 pr-10 py-3 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm transition-all"
                autoComplete="off"
                spellCheck={false}
              />
              {/* Right: spinner or clear */}
              {searching ? (
                <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
              ) : query ? (
                <button onClick={() => { setQuery(""); setResults([]); setGenreLabel(null); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-muted">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* ── Scrollable content ── */}
      <main className="flex-1 overflow-y-auto">

        {/* ── Search results view ── */}
        {query ? (
          <div className="px-6 py-6">
            {/* Search label */}
            {genreLabel && (
              <div className="flex items-center gap-2 mb-5">
                <div className="w-1 h-6 bg-primary rounded-full" />
                <p className="text-sm text-muted-foreground">Showing results for <span className="text-foreground font-medium">{genreLabel}</span></p>
              </div>
            )}

            {/* Skeleton while first load */}
            {isSearching && (
              <div className="space-y-6">
                <div className="rounded-2xl bg-card border border-border overflow-hidden animate-pulse h-52" />
                <div>
                  <div className="h-5 bg-muted rounded w-32 mb-4" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {Array.from({ length: 10 }).map((_, i) => <VideoSkeleton key={i} />)}
                  </div>
                </div>
              </div>
            )}

            {/* Hero card */}
            <AnimatePresence mode="wait">
              {firstResult && !isSearching && (
                <motion.div key={firstResult.videoId} className="mb-6"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <HeroCard video={firstResult} onPlay={setActiveVideo} onDownload={openDownload} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Recommended grid */}
            {rest.length > 0 && !isSearching && (
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-base text-muted-foreground mb-4 flex items-center gap-2">
                  <span className="w-1 h-5 bg-primary/40 rounded-full inline-block" />
                  Recommended
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  <AnimatePresence>
                    {rest.map((v, i) => (
                      <motion.div key={v.videoId} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04 }}>
                        <VideoCard video={v} onPlay={setActiveVideo} onDownload={openDownload} />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {!isSearching && debouncedQ && results.length === 0 && (
              <div className="text-center py-20 text-muted-foreground">
                <Search className="w-12 h-12 mx-auto mb-4 opacity-20" />
                <p className="font-medium">No results for "{debouncedQ}"</p>
                <p className="text-sm mt-1">Try a different search term</p>
              </div>
            )}
          </div>
        ) : (
          /* ── Browse view (no search active) ── */
          <div className="px-6 py-6">

            {/* Featured hero banner */}
            <FeaturedBanner onSearch={handleFeaturedSearch} />

            {/* Genre carousel */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-[family-name:var(--font-display)] text-xl">Browse by Genre</h2>
                <span className="text-xs text-muted-foreground">Drag to scroll</span>
              </div>
              <GenreCarousel onGenreClick={handleGenreClick} />
            </div>

            {/* Prompt */}
            <div className="rounded-2xl border border-border bg-card/40 p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <Search className="w-7 h-7 text-primary" />
              </div>
              <h3 className="font-[family-name:var(--font-display)] text-lg mb-2">Discover music</h3>
              <p className="text-muted-foreground text-sm max-w-xs mx-auto">
                Search above or click any genre card to explore curated content from YouTube.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* YouTube player modal */}
      <AnimatePresence>
        {activeVideo && (
          <YoutubeModal key={activeVideo.videoId} video={activeVideo} onClose={() => setActiveVideo(null)} />
        )}
      </AnimatePresence>

      {/* Download format modal */}
      <DownloadModal url={dlUrl} isOpen={dlOpen} onClose={() => setDlOpen(false)} />
    </div>
  );
}
