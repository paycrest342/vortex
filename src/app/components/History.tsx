/**
 * History.tsx — Shows both play and download actions from Supabase `history` table.
 * Optimistic UI: new entries appear instantly when triggered from Player/DownloadModal.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Play, Download, Clock, RefreshCw, AlertCircle, History as HistoryIcon,
  Music, Trash2, Filter,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";

interface HistoryRow {
  id:            string;
  video_id:      string;
  title:         string;
  thumbnail:     string | null;
  channel:       string | null;
  duration_label: string | null;
  action:        "play" | "download";
  played_at:     string;
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-KE", {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    }).format(new Date(iso));
  } catch { return iso; }
}

/** Relative time label — "2m ago", "3h ago", "Yesterday" */
function relTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1)  return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "Yesterday";
  return `${d}d ago`;
}

function HistorySkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4 animate-pulse">
          <div className="w-16 h-11 bg-muted rounded-lg shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-muted rounded w-3/4" />
            <div className="h-3 bg-muted rounded w-1/2" />
          </div>
          <div className="w-16 h-5 bg-muted rounded shrink-0" />
        </div>
      ))}
    </div>
  );
}

type Filter = "all" | "play" | "download";

export default function History() {
  const { user } = useAuth();
  const [rows,    setRows]    = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [filter,  setFilter]  = useState<Filter>("all");
  const [page,    setPage]    = useState(1);
  const [total,   setTotal]   = useState(0);
  const PAGE_SIZE = 30;

  const load = useCallback(async (p = 1, f = filter) => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      let q = supabase
        .from("history")
        .select("*", { count: "exact" })
        .eq("user_id", user.id)
        .order("played_at", { ascending: false })
        .range((p - 1) * PAGE_SIZE, p * PAGE_SIZE - 1);

      if (f !== "all") q = q.eq("action", f);

      const { data, error: err, count } = await q;
      if (err) throw err;
      setRows(data ?? []);
      setTotal(count ?? 0);
      setPage(p);
    } catch (e: any) {
      setError(e.message ?? "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [user, filter]); // eslint-disable-line

  useEffect(() => { load(1, filter); }, [user, filter]); // eslint-disable-line

  const clearAll = async () => {
    if (!user) return;
    if (!confirm("Clear all history? This cannot be undone.")) return;
    const { error } = await supabase.from("history").delete().eq("user_id", user.id);
    if (error) { toast.error("Failed to clear history"); return; }
    setRows([]);
    setTotal(0);
    toast.success("History cleared");
  };

  const removeRow = async (id: string) => {
    // Optimistic removal
    setRows((prev) => prev.filter((r) => r.id !== id));
    setTotal((n) => n - 1);
    const { error } = await supabase.from("history").delete().eq("id", id);
    if (error) {
      toast.error("Could not remove entry");
      load(page); // revert
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  if (!user) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground p-8">
        <HistoryIcon className="w-14 h-14 opacity-20" />
        <p className="text-lg font-medium">Sign in to see your history</p>
        <p className="text-sm">Plays and downloads will appear here.</p>
      </div>
    );
  }

  const FILTERS: { id: Filter; label: string; icon: React.ReactNode }[] = [
    { id: "all",      label: "All",       icon: <HistoryIcon className="w-3.5 h-3.5" /> },
    { id: "play",     label: "Plays",     icon: <Play className="w-3.5 h-3.5" /> },
    { id: "download", label: "Downloads", icon: <Download className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10 px-6 py-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="font-[family-name:var(--font-display)]">History</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {loading ? "Loading…" : `${total} item${total !== 1 ? "s" : ""}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => load(page)} disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 bg-muted hover:bg-muted/80 rounded-xl text-sm disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            {rows.length > 0 && (
              <button onClick={clearAll}
                className="flex items-center gap-1.5 px-3 py-2 bg-destructive/10 hover:bg-destructive/20 text-destructive rounded-xl text-sm">
                <Trash2 className="w-4 h-4" /> Clear All
              </button>
            )}
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex items-center gap-1">
          <Filter className="w-4 h-4 text-muted-foreground mr-1" />
          {FILTERS.map((f) => (
            <button key={f.id} onClick={() => setFilter(f.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all ${
                filter === f.id ? "bg-primary text-primary-foreground font-medium" : "hover:bg-muted text-muted-foreground"
              }`}>
              {f.icon} {f.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-4">
        {loading ? (
          <HistorySkeleton />
        ) : error ? (
          <div className="flex items-center justify-center gap-3 py-16 text-muted-foreground">
            <AlertCircle className="w-5 h-5 text-destructive" />
            <span className="text-sm">{error}</span>
            <button onClick={() => load(page)} className="text-sm text-primary underline">Retry</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
            <HistoryIcon className="w-14 h-14 opacity-20 mb-4" />
            <p className="text-lg font-medium">No history yet</p>
            <p className="text-sm mt-1">
              {filter === "all" ? "Play a song or download something to get started." :
               filter === "play" ? "Play a song from Explore or the Dashboard." :
               "Download a song from the Dashboard."}
            </p>
          </div>
        ) : (
          <>
            <AnimatePresence mode="popLayout">
              <div className="space-y-2">
                {rows.map((row) => (
                  <motion.div key={row.id} layout
                    initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40 }}
                    className="group bg-card border border-border rounded-xl p-4 flex items-center gap-4 hover:border-primary/30 transition-all">

                    {/* Thumbnail */}
                    <div className="relative w-16 h-11 rounded-lg overflow-hidden shrink-0 bg-muted">
                      {row.thumbnail
                        ? <img src={row.thumbnail} alt={row.title}
                            className="w-full h-full object-cover"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                        : <Music className="w-5 h-5 text-muted-foreground absolute inset-0 m-auto" />}
                      {/* Action badge overlay */}
                      <div className={`absolute bottom-0 right-0 p-0.5 rounded-tl-md ${
                        row.action === "play" ? "bg-primary/80" : "bg-emerald-500/80"
                      }`}>
                        {row.action === "play"
                          ? <Play className="w-2.5 h-2.5 text-white" fill="currentColor" />
                          : <Download className="w-2.5 h-2.5 text-white" />}
                      </div>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{row.title}</p>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                        {row.channel && <span className="truncate">{row.channel}</span>}
                        {row.channel && <span>·</span>}
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                          row.action === "play"
                            ? "bg-primary/10 text-primary"
                            : "bg-emerald-500/10 text-emerald-500"
                        }`}>
                          {row.action === "play" ? "Played" : "Downloaded"}
                        </span>
                      </div>
                    </div>

                    {/* Right: time + delete */}
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        {relTime(row.played_at)}
                      </span>
                      <button onClick={() => removeRow(row.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10 hover:text-destructive text-muted-foreground">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </AnimatePresence>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-6 pb-4">
                <button onClick={() => load(page - 1)} disabled={page <= 1 || loading}
                  className="px-4 py-2 bg-muted hover:bg-muted/80 rounded-xl text-sm disabled:opacity-40">
                  Previous
                </button>
                <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
                <button onClick={() => load(page + 1)} disabled={page >= totalPages || loading}
                  className="px-4 py-2 bg-muted hover:bg-muted/80 rounded-xl text-sm disabled:opacity-40">
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
