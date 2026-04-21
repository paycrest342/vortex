import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CalendarDays, MapPin, Ticket, ExternalLink, RefreshCw, Loader2, Music, Filter } from "lucide-react";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Concert {
  id: string;
  title: string;
  date: string | null;
  location: string | null;
  price: string | null;
  source: string;
  url: string | null;
  image: string | null;
  description: string | null;
  created_at: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatDate(iso: string | null) {
  if (!iso) return "Date TBA";
  try {
    return new Date(iso).toLocaleDateString("en-KE", {
      weekday: "short", month: "short", day: "numeric", year: "numeric",
    });
  } catch {
    return iso;
  }
}

function sourceLabel(source: string) {
  const map: Record<string, string> = {
    ticketsasa: "Ticketsasa",
    kenyabuzz:  "Kenyabuzz",
    mookh:      "Mookh",
  };
  return map[source] ?? source;
}

function sourceBadgeClass(source: string) {
  const map: Record<string, string> = {
    ticketsasa: "bg-orange-500/10 text-orange-500 border border-orange-500/20",
    kenyabuzz:  "bg-blue-500/10 text-blue-500 border border-blue-500/20",
    mookh:      "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20",
  };
  return map[source] ?? "bg-muted text-muted-foreground";
}

// ─── Concert Card ─────────────────────────────────────────────────────────────
function ConcertCard({ concert }: { concert: Concert }) {
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="bg-card border border-border rounded-2xl overflow-hidden hover:border-primary/50 hover:shadow-lg transition-all group"
    >
      {/* Image */}
      <div className="relative h-44 bg-muted overflow-hidden">
        {concert.image ? (
          <img
            src={concert.image}
            alt={concert.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Music className="w-12 h-12 text-muted-foreground/30" />
          </div>
        )}
        {/* Source badge */}
        <span className={`absolute top-3 left-3 text-xs font-medium px-2 py-1 rounded-full backdrop-blur-sm ${sourceBadgeClass(concert.source)}`}>
          {sourceLabel(concert.source)}
        </span>
      </div>

      {/* Content */}
      <div className="p-5">
        <h3 className="font-semibold text-sm leading-snug line-clamp-2 mb-3">{concert.title}</h3>

        <div className="space-y-1.5 text-xs text-muted-foreground mb-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span>{formatDate(concert.date)}</span>
          </div>
          {concert.location && (
            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{concert.location}</span>
            </div>
          )}
          {concert.price && concert.price !== "Check site" && (
            <div className="flex items-center gap-2">
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              <span>{concert.price}</span>
            </div>
          )}
        </div>

        {concert.description && (
          <p className="text-xs text-muted-foreground line-clamp-2 mb-4">{concert.description}</p>
        )}

        {concert.url && (
          <a
            href={concert.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 w-full py-2 text-xs font-medium rounded-xl bg-primary/10 hover:bg-primary/20 text-primary transition-colors"
          >
            Get Tickets
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </motion.article>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function ConcertSkeleton() {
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

// ─── Main Page ────────────────────────────────────────────────────────────────
type Source = "all" | "ticketsasa" | "kenyabuzz" | "mookh";

export default function Concerts() {
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [loading, setLoading]   = useState(true);
  const [total, setTotal]       = useState(0);
  const [source, setSource]     = useState<Source>("all");

  const load = (src: Source = source) => {
    setLoading(true);
    const params = new URLSearchParams({ limit: "60" });
    if (src !== "all") params.append("source", src);

    fetch(`/api/concerts?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setConcerts(d.concerts || []);
        setTotal(d.total ?? 0);
      })
      .catch(() => toast.error("Failed to load concerts — check server connection"))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const changeSource = (src: Source) => {
    setSource(src);
    load(src);
  };

  const SOURCES: { id: Source; label: string }[] = [
    { id: "all",        label: "All Sources" },
    { id: "ticketsasa", label: "Ticketsasa" },
    { id: "kenyabuzz",  label: "Kenyabuzz" },
    { id: "mookh",      label: "Mookh" },
  ];

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      {/* ── Header ── */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="font-[family-name:var(--font-display)] mb-0.5">Live Concerts</h1>
              <p className="text-sm text-muted-foreground">
                {loading ? "Loading events…" : `${total} events in Kenya`}
              </p>
            </div>
            <button
              onClick={() => load(source)}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-muted hover:bg-muted/80 rounded-xl transition-colors disabled:opacity-50"
              title="Refresh concerts list"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {/* Source filter tabs */}
          <div className="flex items-center gap-1">
            <Filter className="w-4 h-4 text-muted-foreground mr-1" />
            {SOURCES.map((s) => (
              <button
                key={s.id}
                id={`concert-filter-${s.id}`}
                onClick={() => changeSource(s.id)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
                  source === s.id
                    ? "bg-primary text-primary-foreground font-medium"
                    : "hover:bg-muted text-muted-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ── Content ── */}
      <main className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => <ConcertSkeleton key={i} />)}
          </div>
        ) : concerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-20">
            <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <Music className="w-8 h-8 text-muted-foreground" />
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-xl mb-2">No concerts cached yet</h2>
            <p className="text-muted-foreground text-sm max-w-sm mb-6">
              The weekly scraper hasn't run yet, or no events were found. Click Refresh to trigger a fresh lookup.
            </p>
            <button
              onClick={() => load(source)}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-sm font-medium transition-all"
            >
              <Loader2 className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Try loading now
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            <AnimatePresence mode="popLayout">
              {concerts.map((c) => (
                <ConcertCard key={c.id} concert={c} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}
