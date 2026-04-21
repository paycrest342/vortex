/**
 * Events.tsx — /events page
 * Shows Kenya events from Supabase cache.
 * Features: source filter, countdown timer, favorite button.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  CalendarDays, MapPin, Ticket, ExternalLink,
  RefreshCw, Music, Filter, Clock, Heart, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

interface Event {
  id: string; title: string; date: string | null; location: string | null;
  price: string | null; source: string; url: string | null;
  image: string | null; description: string | null; created_at: string;
}

// ─── Countdown helper ──────────────────────────────────────────────────────────
function useCountdown(dateStr: string | null) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    if (!dateStr) return;
    const update = () => {
      const diff = new Date(dateStr).getTime() - Date.now();
      if (diff <= 0) { setLabel("Ongoing / Past"); return; }
      const d = Math.floor(diff / 86_400_000);
      const h = Math.floor((diff % 86_400_000) / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      if (d > 0)      setLabel(`In ${d}d ${h}h`);
      else if (h > 0) setLabel(`In ${h}h ${m}m`);
      else            setLabel(`In ${m + 1}m`);
    };
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [dateStr]);
  return label;
}

function formatDate(iso: string | null) {
  if (!iso) return "Date TBA";
  try {
    return new Date(iso).toLocaleDateString("en-KE", {
      weekday: "short", month: "short", day: "numeric", year: "numeric",
    });
  } catch { return iso; }
}

const SOURCE_META: Record<string, { label: string; cls: string }> = {
  ticketsasa: { label: "Ticketsasa", cls: "bg-orange-500/10 text-orange-500 border border-orange-500/20" },
  kenyabuzz:  { label: "Kenyabuzz",  cls: "bg-blue-500/10  text-blue-500  border border-blue-500/20" },
  mookh:      { label: "Mookh",      cls: "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" },
};

// ─── Favorite button (saves event to saved_songs using url as video_id) ─────
function EventFavorite({ event }: { event: Event }) {
  const { user } = useAuth();
  const [saved,   setSaved]   = useState(false);
  const [loading, setLoading] = useState(false);

  const toggle = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) { toast.error("Sign in to save events"); return; }
    setLoading(true);
    try {
      if (saved) {
          await supabase.from("saved_songs").delete()
            .match({ user_id: user.id, video_id: event.id });
          setSaved(false);
          toast.success("Removed from library");
        } else {
          const { error } = await supabase.from("saved_songs").upsert({
            user_id:        user.id,
            video_id:       event.id,
            title:          event.title,
            channel:        event.location ?? event.source ?? null,
            thumbnail:      event.image ?? null,
            duration_label: formatDate(event.date),
          }, { onConflict: "user_id,video_id" });
          if (error) {
            console.error("[EventFavorite] Supabase error:", error.message, error.details);
            toast.error("Save failed: " + error.message);
            return;
          }
          setSaved(true);
          toast.success("Event saved ♥");
        }
    } catch (err: any) {
      console.error("[EventFavorite] exception:", err);
      toast.error(err?.message ?? "Failed to save event — check your connection");
    }
    finally { setLoading(false); }
  }, [user, event, saved]);

  return (
    <button onClick={toggle} disabled={loading}
      title={saved ? "Remove from library" : "Save event"}
      className={`p-2 rounded-full transition-all hover:scale-110 disabled:opacity-50 shadow ${
        saved ? "bg-rose-500 text-white" : "bg-white/80 dark:bg-card/80 text-rose-500 hover:bg-rose-500 hover:text-white"
      }`}>
      {loading
        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
        : <Heart className={`w-3.5 h-3.5 ${saved ? "fill-current" : ""}`} />}
    </button>
  );
}

// ─── Event Card ───────────────────────────────────────────────────────────────
function EventCard({ event }: { event: Event }) {
  const meta      = SOURCE_META[event.source] ?? { label: event.source, cls: "bg-muted text-muted-foreground" };
  const countdown = useCountdown(event.date);

  return (
    <motion.article layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="bg-card border border-border rounded-2xl overflow-hidden hover:border-primary/50 hover:shadow-xl transition-all group">

      {/* Image */}
      <div className="relative h-44 bg-muted overflow-hidden">
        {event.image
          ? <img src={event.image} alt={event.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              loading="lazy" onError={(e) => { (e.target as HTMLImageElement).parentElement!.querySelector('.placeholder')?.classList.remove('hidden'); (e.target as HTMLImageElement).style.display = "none"; }} />
          : null}
        <div className={`w-full h-full flex items-center justify-center ${event.image ? "hidden placeholder" : ""}`}>
          <Music className="w-12 h-12 text-muted-foreground/30" />
        </div>

        {/* Source badge */}
        <span className={`absolute top-3 left-3 text-xs font-medium px-2 py-1 rounded-full backdrop-blur-sm ${meta.cls}`}>
          {meta.label}
        </span>

        {/* Favorite button */}
        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <EventFavorite event={event} />
        </div>

        {/* Countdown overlay */}
        {countdown && (
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2">
            <div className="flex items-center gap-1.5 text-white text-xs font-medium">
              <Clock className="w-3.5 h-3.5" />
              <span>{countdown}</span>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-5">
        <h3 className="font-semibold text-sm leading-snug line-clamp-2 mb-3">{event.title}</h3>
        <div className="space-y-1.5 text-xs text-muted-foreground mb-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span>{formatDate(event.date)}</span>
          </div>
          {event.location && (
            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{event.location}</span>
            </div>
          )}
          {event.price && event.price !== "Check site" && (
            <div className="flex items-center gap-2">
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              <span>{event.price}</span>
            </div>
          )}
        </div>
        {event.description && (
          <p className="text-xs text-muted-foreground line-clamp-2 mb-4">{event.description}</p>
        )}
        {event.url && (
          <a href={event.url} target="_blank" rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 w-full py-2 text-xs font-medium rounded-xl bg-primary/10 hover:bg-primary/20 text-primary transition-colors">
            Get Tickets <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </motion.article>
  );
}

function EventSkeleton() {
  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden animate-pulse">
      <div className="h-44 bg-muted" />
      <div className="p-5 space-y-3">
        <div className="h-4 bg-muted rounded w-3/4" />
        <div className="h-3 bg-muted rounded w-1/2" />
        <div className="h-3 bg-muted rounded w-2/3" />
        <div className="h-8 bg-muted rounded-xl mt-4" />
      </div>
    </div>
  );
}

type Src = "all" | "ticketsasa" | "kenyabuzz" | "mookh";

export default function Events() {
  const [events,  setEvents]  = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [total,   setTotal]   = useState(0);
  const [source,  setSource]  = useState<Src>("all");
  const [retries, setRetries] = useState(0);

  const load = useCallback((src: Src = source) => {
    setLoading(true);
    const params = new URLSearchParams({ limit: "60" });
    if (src !== "all") params.append("source", src);
    fetch(`/api/events?${params}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d) => { setEvents(d.events || []); setTotal(d.total ?? 0); })
      .catch((err) => {
        console.error("Events load error:", err);
        toast.error("Could not load events — is the server running?");
      })
      .finally(() => setLoading(false));
  }, [source]); // eslint-disable-line

  useEffect(() => { load(); }, [retries]); // eslint-disable-line

  const changeSource = (src: Src) => { setSource(src); load(src); };

  const SOURCES: { id: Src; label: string }[] = [
    { id: "all",        label: "All Sources" },
    { id: "ticketsasa", label: "Ticketsasa" },
    { id: "kenyabuzz",  label: "Kenyabuzz" },
    { id: "mookh",      label: "Mookh" },
  ];

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="font-[family-name:var(--font-display)] mb-0.5">Live Events</h1>
              <p className="text-sm text-muted-foreground">
                {loading ? "Loading events…" : `${total} upcoming events in Kenya`}
              </p>
            </div>
            <button onClick={() => setRetries((n) => n + 1)} disabled={loading}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-muted hover:bg-muted/80 rounded-xl disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
          {/* Source filters */}
          <div className="flex items-center gap-1 flex-wrap">
            <Filter className="w-4 h-4 text-muted-foreground mr-1" />
            {SOURCES.map((s) => (
              <button key={s.id} id={`event-filter-${s.id}`} onClick={() => changeSource(s.id)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
                  source === s.id ? "bg-primary text-primary-foreground font-medium" : "hover:bg-muted text-muted-foreground"
                }`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => <EventSkeleton key={i} />)}
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-20">
            <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <Music className="w-8 h-8 text-muted-foreground" />
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-xl mb-2">No events cached yet</h2>
            <p className="text-muted-foreground text-sm max-w-sm mb-6">
              The weekly scraper runs every Monday at 03:00 AM. No events found for this source.
            </p>
            <button onClick={() => setRetries((n) => n + 1)}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-sm font-medium">
              <RefreshCw className="w-4 h-4" /> Try Again
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            <AnimatePresence mode="popLayout">
              {events.map((e) => <EventCard key={e.id} event={e} />)}
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}
